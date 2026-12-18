from unittest import TestCase
from unittest.mock import patch

case = TestCase()
sys.platform = "linux"


def proxy(address):
    return {"handler": "reverse_proxy", "upstreams": [{"dial": address}]}


def adapt(path):
    draft = path.read_text()
    backend = "127.0.0.1:8888" if "wrong" in draft else DSH_BACKEND
    route = {"match": [{"host": ["login.example.com"]}], "handle": [proxy(backend)]}
    server = {"listen": [":443"], "routes": [route]}
    result = {"apps": {"http": {"servers": {"srv0": server}}}, "hash": digest(draft)}
    if "disabled" in draft:
        result["admin"] = {"disabled": True}
    return result


def runtime():
    return running


def command(*args, **kwargs):
    global running
    if args == ("caddy", "version"):
        return "v2.11.4"
    if args == ("systemctl", "is-active", "caddy"):
        return service_state
    if args == ("systemctl", "show", "caddy", "-p", "User", "--value"):
        return service_user
    if args == ("systemctl", "show", "caddy", "-p", "LoadState", "-p", "ActiveState", "-p", "User"):
        return f"LoadState=loaded\nActiveState={service_state or 'inactive'}\nUser={service_user}"
    assert args == ("systemctl", "reload", "caddy")
    reloads.append(CADDY.read_text())
    if "fail-reload" in reloads[-1]:
        return None
    if "mismatch" not in reloads[-1]:
        running = adapt(CADDY)
    return ""


def validate(args, **kwargs):
    service = args[:4] == ["runuser", "-u", "caddy", "--"]
    args = args[4:] if service else args
    validations.append((service, stat.S_IMODE(args[3].stat().st_mode)))
    assert args[:3] == ["caddy", "validate", "--config"] and args[3].parent == CADDY.parent
    assert args[3] != CADDY and args[4:] == ["--adapter", "caddyfile"]
    invalid = "syntax" in args[3].read_text()
    return subprocess.CompletedProcess(args, int(invalid), stderr=f"{args[3]}:2: private value")


def change(draft, **fields):
    intent = dict(kind="config", source=draft, revision=open_caddyfile()["revision"])
    return dict(action="preview", intent=dict(intent, **fields))


def confirm(request):
    preview = change_config(request)
    return dict(request, action="apply", revision=preview["revision"])


with tempfile.TemporaryDirectory() as tmp, patch.object(subprocess, "run", validate):
    CADDY = Path(tmp) / "Caddyfile"
    ONECLICK_LOCK = Path(tmp) / "lock"
    ONECLICK_LOCK.touch()
    original = "# private\n" + ONECLICK_IMPORT + "\n"
    CADDY.write_text(original)
    CADDY.chmod(0o640)
    running = adapt(CADDY)
    reloads = []
    validations = []
    service_state = "active"
    service_user = "nobody"
    assert open_caddyfile()["reason"] == "service"
    assert snapshot("sites")["fileReason"] == "service"
    with case.assertRaisesRegex(Error, "service"):
        change_config(change(original))
    service_user = "caddy"
    running = None
    for service_state, expected in ((None, "stopped"), ("active", "endpoint")):
        info = snapshot("sites")
        assert info["state"] == "file" and not info["writable"]
        assert (info["start"] is not None) == (expected == "stopped")
        assert info["fileReason"] == open_caddyfile()["reason"] == expected
        assert "source" not in info and "private" not in str(info)
    running = adapt(CADDY)
    info = snapshot("sites")
    assert info["writable"] and info["fileReason"] is None and "private" not in str(info)
    with patch.object(os, "access", return_value=False):
        assert snapshot("sites")["fileReason"] == open_caddyfile()["reason"] == "permission"
        with case.assertRaisesRegex(Error, "permission"):
            change_config(change(original))
    with ONECLICK_LOCK.open() as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        with case.assertRaisesRegex(Error, "busy"):
            change_config(change(original))
    for draft, reason in (("# missing", "oneclick"), (original * 2, "oneclick"),
                        (original + "wrong", "oneclick"), (original + "disabled", "admin"),
                        (original + "syntax", "^validation:2$"), ("a" * 65537, "limit")):
        with case.assertRaisesRegex(Error, reason):
            change_config(change(draft))
    for bad in (dict(kind="restore", id="../Caddyfile"), dict(source="bad\0data"), dict(source=None)):
        with case.assertRaisesRegex(Error, "invalid"):
            change_config(change("", **bad))
    assert change_config(change(original.replace(ONECLICK_IMPORT, ONECLICK_IMPORT + " \t")))["change"]["changed"]
    pending = confirm(change(original + "# change"))
    CADDY.write_text(original + "# external")
    assert snapshot("sites")["fileReason"] == open_caddyfile()["reason"] == "drift"
    assert not snapshot("sites")["writable"]
    with case.assertRaisesRegex(Error, "stale"):
        change_config(pending)
    CADDY.write_text(original)
    assert not reloads and not backups()
    assert change_config(change(original[:-1]))["change"] == {"source": original[:-1], "changed": True}
    assert change_config(confirm(change(original))) == {"ok": True}
    assert reloads == [original] and not backups()
    for failure in ("fail-reload", "mismatch"):
        with case.assertRaisesRegex(Error, "reload"):
            change_config(confirm(change(original + failure)))
        assert reloads[-2:] == [original + failure, original]
        assert CADDY.read_text() == original and runtime() == adapt(CADDY)
        assert stat.S_IMODE(CADDY.stat().st_mode) == 0o640
    for i in range(21):
        assert change_config(confirm(change(original + f"# {i}"))) == {"ok": True}
    assert len(backups()) == 20
    assert stat.S_IMODE(backup_dir().stat().st_mode) == 0o700
    for path in backup_dir().glob("*.bak"):
        assert stat.S_IMODE(path.stat().st_mode) == 0o600
    key = backups()[0]["id"]
    path = backup_dir() / (key + ".bak")
    pending = confirm(change("", kind="restore", id=key))
    path.write_text(original + "# replaced")
    with case.assertRaisesRegex(Error, "stale"):
        change_config(pending)
    path.unlink()
    path.symlink_to(CADDY)
    with case.assertRaisesRegex(Error, "unavailable"):
        change_config(pending)
    request = change(original + "# root")
    validations.clear()
    with patch.object(os, "geteuid", return_value=0):
        change_config(request)
    assert validations == [(True, 0o640)]
    validations.clear()
    change_config(change(original + "# user"))
    assert validations == [(False, 0o640)]
    assert not list(CADDY.parent.glob(".dsh-stage-*"))
