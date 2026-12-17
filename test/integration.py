import time
from unittest import TestCase

case = TestCase()


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def response():
    conn = http.client.HTTPConnection("127.0.0.1", http_port, timeout=2)
    try:
        conn.request("GET", "/")
        return conn.getresponse().read().decode()
    finally:
        conn.close()


def submit(**intent):
    editing = intent["kind"] in ("config", "restore")
    if editing:
        info = open_caddyfile()
        assert not info["reason"], info["reason"]
        intent["revision"] = info["revision"]
    preview = change_config(dict(action="preview", intent=intent))
    if editing:
        assert preview["change"]["changed"] and preview["change"]["diff"]
    else:
        assert preview["change"]["kind"] == intent["kind"]
    return change_config(dict(action="apply", intent=intent, revision=preview["revision"]))


with tempfile.TemporaryDirectory() as tmp:
    os.chdir(tmp)
    os.environ.update(HOME=tmp, XDG_CONFIG_HOME=tmp, XDG_DATA_HOME=tmp)
    CADDY = Path(tmp) / "Caddyfile"
    ONECLICK_LOCK = Path(tmp) / "lock"
    ADMIN = ("127.0.0.1", port())
    http_port = port()
    assert http_port != ADMIN[1]
    admin = f"{ADMIN[0]}:{ADMIN[1]}"
    original = ("{\n admin " + admin + "\n auto_https off\n default_bind 127.0.0.1\n}\n"
                f"http://127.0.0.1:{http_port} {{\n respond initial\n}}\n")
    CADDY.write_text(original)
    config = ["--config", CADDY, "--adapter", "caddyfile"]
    run = command

    # Exercise the Linux path without ever calling the system service.
    def command(*args, **kwargs):
        if args[0] != "systemctl":
            assert args[:2] != ("caddy", "reload")
            return run(*args, **kwargs)
        if args[1] == "is-active": return "active"
        if args[1] == "show": return "caddy"
        assert args == ("systemctl", "reload", "caddy")
        assert child.poll() is None
        return run("caddy", "reload", "--address", admin, *config, **kwargs)

    sys.platform = "linux"
    child = subprocess.Popen(["caddy", "run", *config], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for i in range(100):
            if runtime() is not None:
                break
            assert child.poll() is None
            time.sleep(0.05)
        assert child.poll() is None and response() == "initial"
        with case.assertRaisesRegex(Error, "validation:7"):
            submit(kind="config", source=original.replace("respond", "no_such_directive"))
        assert not backups() and CADDY.read_text() == original
        changed = original.replace("initial", "updated")
        assert submit(kind="config", source=changed)["ok"]
        assert response() == "updated" and CADDY.read_text() == changed
        assert submit(kind="restore", id=backups()[0]["id"])["ok"]
        assert response() == "initial" and CADDY.read_text() == original
        rule = dict(host="app.example.org", port=port(), https=port())
        assert submit(kind="add", rule=rule)["ok"]
        assert [s.get("managed") for s in snapshot("sites")["sites"] if s["host"] == rule["host"]] == [rule]
        assert response() == "initial"
        assert submit(kind="undo", id=snapshot("changes")["changes"][0]["id"])["ok"]
        assert CADDY.read_text() == original and response() == "initial"
        verified_reload = reload_caddy
        seen = []

        def reload_caddy(path, expected):
            assert verified_reload(path, expected)
            seen.append(response())
            return len(seen) > 1

        with case.assertRaisesRegex(Error, "reload"):
            submit(kind="config", source=changed)
        assert seen == ["updated", "initial"] and CADDY.read_text() == original
    finally:
        child.terminate()
        child.wait(timeout=10)
