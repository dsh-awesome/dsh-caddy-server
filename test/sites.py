from unittest import TestCase
from unittest.mock import patch

case = TestCase()
sys.platform = "linux"
host = "app.example.com"
rule = dict(host=host, port=3000, https=443)
other = dict(rule, host="other.example.com", port=3100)
updated = dict(rule, port=3001, https=8443)
original = "# private\n" + ONECLICK_IMPORT + "\n\n" + render(other).split("\n", 1)[1]


def adapt(path):
    source = path.read_text()
    servers = {}
    for name, https, backend in re.findall(
            r"^([a-z.]+)(?::(\d+))? \{\n\treverse_proxy 127\.0\.0\.1:(\d+)", source, re.M
    ) + [("login.example.com", "443", "3080")]:
        proxy = dict(handler="reverse_proxy", upstreams=[dict(dial="127.0.0.1:" + backend)])
        route = dict(match=[dict(host=[name])], handle=[proxy])
        servers[name] = dict(listen=[":" + (https or "443")], routes=[route])
    return dict(apps=dict(http=dict(servers=servers)))


def runtime():
    return running


def command(*args, **kwargs):
    global running
    if args == ("caddy", "version"):
        return "v2.11.9"
    if args == ("systemctl", "is-active", "caddy"):
        return "active"
    if args == ("systemctl", "show", "caddy", "-p", "User", "--value"):
        return "caddy"
    assert args == ("systemctl", "reload", "caddy")
    running = adapt(CADDY)
    return None if fail and "127.0.0.1:3001" in CADDY.read_text() else ""


def preview(kind, **fields):
    return change_config(dict(action="preview", intent=dict(kind=kind, **fields)))


def confirm(kind, **fields):
    result = preview(kind, **fields)
    if kind != "config":
        assert "private" not in str(result) and "diff" not in result["change"]
        change = result["change"]
        assert change["blocks"] == {key: change[key] and render(change[key]) for key in ("before", "after")}
    return dict(action="apply", intent=dict(kind=kind, **fields), revision=result["revision"])


with tempfile.TemporaryDirectory() as tmp, patch.object(subprocess, "run") as run:
    run.return_value = subprocess.CompletedProcess([], 0)
    CADDY = Path(tmp) / "Caddyfile"
    ONECLICK_LOCK = Path(tmp) / "lock"
    CADDY.write_text(original)
    CADDY.chmod(0o640)
    running = adapt(CADDY)
    fail = False

    assert snapshot("sites")["writable"]
    for duplicate in [other, dict(rule, host="login.example.com")]:
        with case.assertRaisesRegex(Error, "duplicate"):
            preview("add", rule=duplicate)
    with case.assertRaisesRegex(Error, "readonly"):
        preview("remove", host=other["host"])
    with case.assertRaisesRegex(Error, "invalid"):
        preview("add", rule=dict(rule, host="bad.test\n}"))
    for port in (80, 2019, 3080, 443):
        with case.assertRaisesRegex(Error, "reserved"):
            preview("add", rule=dict(rule, port=port))
    with patch.object(os, "access", return_value=False):
        assert not snapshot("sites")["writable"]
        with case.assertRaisesRegex(Error, "permission"):
            preview("add", rule=rule)
    pending = confirm("add", rule=rule)
    assert CADDY.read_text() == original and not backups()
    CADDY.write_text(original + "# concurrent edit")
    with case.assertRaisesRegex(Error, "stale"):
        change_config(pending)
    CADDY.write_text(original)
    assert change_config(pending)["ok"]
    saved = CADDY.read_text()
    assert saved.startswith(original) and saved.endswith(render(rule))
    assert stat.S_IMODE(CADDY.stat().st_mode) == 0o640
    managed = [s for s in snapshot("sites")["sites"] if "managed" in s]
    assert [(s["managed"], s["config"]) for s in managed] == [(rule, render(rule))]
    history = snapshot("changes")["changes"]
    assert len(history) == 1 and history[0]["after"] == rule and history[0]["undoable"]
    assert history[0]["blocks"] == {"before": None, "after": render(rule)}
    assert "private" not in str(history)
    fail = True
    with case.assertRaisesRegex(Error, "reload"):
        change_config(confirm("edit", rule=updated))
    assert CADDY.read_text() == saved and running == adapt(CADDY)
    assert snapshot("changes")["changes"] == history and len(backups()) == 1
    fail = False
    assert change_config(confirm("edit", rule=updated))["ok"]
    assert CADDY.read_text().endswith(render(updated))
    with case.assertRaisesRegex(Error, "stale"):
        preview("undo", id=history[0]["id"])
    assert change_config(confirm("undo", id=backups()[0]["id"]))["ok"]
    assert CADDY.read_text() == saved
    assert change_config(confirm("remove", host=host))["ok"]
    assert CADDY.read_text().rstrip() == original.rstrip()
    assert change_config(confirm("undo", id=backups()[0]["id"]))["ok"]
    assert CADDY.read_text() == saved
    CADDY.write_text(saved.replace(MARKER, "# hand edited"))
    assert not any("managed" in s for s in snapshot("sites")["sites"])
    assert not any(change["undoable"] for change in snapshot("changes")["changes"])
    with case.assertRaisesRegex(Error, "readonly"):
        preview("remove", host=host)
    with case.assertRaisesRegex(Error, "stale"):
        preview("undo", id=backups()[0]["id"])
    CADDY.write_text(saved)
    assert change_config(confirm("config", source=saved + "# manual save\n",
                                 revision=open_caddyfile()["revision"]))["ok"]
    assert not any(change["undoable"] for change in snapshot("changes")["changes"])
    (backup_dir() / (backups()[0]["id"] + ".json")).write_text("corrupt")
    assert snapshot("changes")["writable"]
