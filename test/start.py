from unittest import TestCase
from unittest.mock import patch

case = TestCase()
sys.platform = "linux"
original = "site.example.org {\n    respond private\n}\n"
unit = {"User": "caddy", "LoadState": "loaded", "ActiveState": "inactive"}
running = None
calls = []


def runtime():
    return running


def command(*args, **kwargs):
    if args == ("caddy", "version"):
        return "v2.11.9"
    if args[:2] == ("caddy", "adapt"):
        return json.dumps({"apps": {}}) if CADDY.read_text() == original else None
    if args == ("systemctl", "show", "caddy", "-p", "LoadState", "-p", "ActiveState", "-p", "User"):
        return "\n".join(f"{key}={value}" for key, value in unit.items())
    if args == ("systemctl", "is-active", "caddy"):
        return "active" if unit["ActiveState"] == "active" else None
    if args == ("systemctl", "show", "caddy", "-p", "User", "--value"):
        return unit["User"]
    assert args[0] == "systemctl" and args[-2:] == ("start", "caddy")
    # The service starts only right after its configuration passed validation.
    assert calls[-1] == "validate"
    calls.append("start")
    unit["ActiveState"] = outcome
    return ""


def validate(args, **kwargs):
    # Validation runs as the service account, which must be able to read every imported file.
    assert args[:4] == ["runuser", "-u", "caddy", "--"]
    calls.append("validate")
    invalid = CADDY.read_text() != original
    return subprocess.CompletedProcess(args, int(invalid), stderr=f"{CADDY}:2: private")


with tempfile.TemporaryDirectory() as tmp, patch.object(os, "geteuid", return_value=0), \
        patch.object(subprocess, "run", validate):
    CADDY = Path(tmp) / "Caddyfile"
    ONECLICK_LOCK = Path(tmp) / "lock"
    ONECLICK_LOCK.touch()
    assert snapshot("sites")["start"]["blocker"] == "fileUnavailable"
    CADDY.write_text(original)
    info = snapshot("sites")
    assert info["state"] == "file" and info["start"] == {"blocker": None} and "private" not in str(info)
    with patch.object(sys, "platform", "darwin"), case.assertRaisesRegex(Error, "startUnsupported"):
        start_caddy()
    with patch.object(os, "geteuid", return_value=1000), case.assertRaisesRegex(Error, "startPermission"):
        assert snapshot("sites")["start"]["blocker"] == "startPermission"
        start_caddy()
    with patch.dict(unit, User="root"), case.assertRaisesRegex(Error, "service"):
        start_caddy()
    with patch.dict(unit, LoadState="masked"), case.assertRaisesRegex(Error, "startService"):
        start_caddy()
    for state in ("active", "activating", "deactivating"):
        with patch.dict(unit, ActiveState=state), case.assertRaisesRegex(Error, "busy"):
            assert snapshot("sites")["start"] is None
            start_caddy()
    with ONECLICK_LOCK.open() as lock, case.assertRaisesRegex(Error, "busy"):
        fcntl.flock(lock, fcntl.LOCK_EX)
        start_caddy()
    running = {"apps": {}}
    assert snapshot("sites")["start"] is None
    with case.assertRaisesRegex(Error, "busy"):
        start_caddy()
    assert not calls
    running = None
    CADDY.write_text("invalid")
    assert snapshot("sites")["state"] == "stopped" and start_status() == {"blocker": None}
    with case.assertRaisesRegex(Error, "^validation:2$"):
        start_caddy()
    assert calls == ["validate"] and CADDY.read_text() == "invalid"
    CADDY.write_text(original)
    outcome = "failed"
    with case.assertRaisesRegex(Error, "startFailed"):
        start_caddy()
    outcome = "active"
    assert start_caddy() == {"ok": True}
    assert CADDY.read_text() == original and snapshot("sites")["start"] is None
    running = {"apps": {}}
    assert snapshot("sites")["state"] == "running"
