import http.server
import threading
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


def fetch(path, host="app.example.org", auth=None):
    conn = http.client.HTTPConnection("127.0.0.1", http_port, timeout=2)
    try:
        headers = {"Host": host}
        if auth:
            headers["Authorization"] = "Basic " + base64.b64encode(auth.encode()).decode()
        conn.request("GET", path, headers=headers)
        reply = conn.getresponse()
        return reply.status, reply.read().decode(), reply.headers
    finally:
        conn.close()


class Echo(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        body = (self.path + " " + self.headers["Host"] + " " + str(self.headers["X-Test"])).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def submit(**intent):
    editing = intent["kind"] in ("config", "restore")
    if editing:
        info = open_caddyfile()
        assert not info["reason"], info["reason"]
        intent["revision"] = info["revision"]
    preview = change_config(dict(action="preview", intent=intent))
    if editing:
        assert preview["change"]["changed"] and preview["change"]["source"]
    else:
        assert preview["change"]["kind"] == intent["kind"]
    # The target hashes new passwords at preview; apply must replay that intent.
    return change_config(dict(action="apply", intent=preview.get("intent", intent), revision=preview["revision"]))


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
        echo = http.server.ThreadingHTTPServer(("127.0.0.1", port()), Echo)
        threading.Thread(target=echo.serve_forever, daemon=True).start()
        www = Path(tmp) / "www"
        www.mkdir()
        (www / "index.html").write_text("app")
        (www / ".env").write_text("private")
        upstream = dict(type="proxy", upstreams=[dict(scheme="http", host="127.0.0.1", port=echo.server_port)],
                        policy="round_robin", health="", interval=10, upstreamHost=False, insecure=False,
                        headers=[dict(name="X-Test", value="sent")])
        spec = dict(hosts=["app.example.org"], port=http_port, http=True, www=True,
                    handler=dict(type="static", root=str(www), browse=False, spa=True),
                    routes=[dict(path="/api", strip=True, handler=upstream),
                            dict(path="/api/v2", strip=False, handler=dict(type="respond", status=503, body="v2"))],
                    tls=dict(mode="auto", email="", cert="", key=""),
                    auth=dict(users=[dict(user="admin", password="secret")], paths=["/admin"]),
                    ip=dict(mode="allow", ranges=["127.0.0.1"]),
                    headers=dict(hsts=False, subdomains=False, hideServer=True, security=True,
                                 custom=[dict(name="X-Site", value="ok")]),
                    encode=True, maxBody=1)
        assert submit(kind="add", spec=spec)["ok"]
        assert response() == "initial"
        status, text, reply = fetch("/missing")
        assert (status, text) == (200, "app") and reply["X-Site"] == "ok" and "Server" not in reply
        assert reply["X-Content-Type-Options"] == "nosniff"
        assert fetch("/.env")[0] == 404
        assert fetch("/api/users?q=1")[:2] == (200, "/users?q=1 app.example.org sent")
        assert fetch("/api/v2/x")[:2] == (503, "v2")
        assert fetch("/admin")[0] == 401 and fetch("/admin", auth="admin:wrong")[0] == 401
        assert fetch("/admin/x", auth="admin:secret")[:2] == (200, "app")
        status, _, reply = fetch("/x?y", host="www.app.example.org")
        assert status == 308 and reply["Location"] == "http://app.example.org:%d/x?y" % http_port
        managed = [s["managed"] for s in snapshot("sites")["sites"] if s.get("managed")]
        assert len(managed) == 2 and managed[0]["auth"]["users"] == [dict(user="admin")]
        # The saved user keeps its password; the visitor's address is now refused before any handler runs.
        denied = dict(managed[0], ip=dict(mode="deny", ranges=["127.0.0.1/32"]))
        assert submit(kind="edit", host="app.example.org", spec=denied)["ok"]
        with case.assertRaises((http.client.RemoteDisconnected, ConnectionError)):
            fetch("/api/v2/x")
        allowed = dict(denied, ip=dict(mode="off", ranges=[]))
        assert submit(kind="edit", host="app.example.org", spec=allowed)["ok"]
        assert fetch("/admin", auth="admin:secret")[:2] == (200, "app")
        # Undo reverts only the latest change, here back to the blocked address.
        assert submit(kind="undo", id=snapshot("changes")["changes"][0]["id"])["ok"]
        with case.assertRaises((http.client.RemoteDisconnected, ConnectionError)):
            fetch("/api/v2/x")
        assert submit(kind="remove", host="www.app.example.org")["ok"]
        assert CADDY.read_text().rstrip() == original.rstrip() and response() == "initial"
        if CADDY.read_text() != original:
            assert submit(kind="config", source=original)["ok"]
        # A block written by hand is edited in place: the form's change lands, the rest keeps applying.
        hand = (f"http://hand.example.org:{http_port} {{\n\t# by hand\n\trequest_header X-Test kept\n"
                f"\treverse_proxy 127.0.0.1:{echo.server_port}\n}}\n"
                f"http://fixed.example.org:{http_port} {{\n\trespond /health 204\n"
                f"\treverse_proxy 127.0.0.1:{echo.server_port}\n}}\n")
        assert submit(kind="config", source=original + hand)["ok"]
        sites = {s["host"]: s["managed"] for s in snapshot("sites")["sites"] if s.get("managed")}
        assert sites["hand.example.org"]["kept"] == ["request_header"] and not sites["hand.example.org"]["fixed"]
        assert sites["fixed.example.org"]["fixed"] and sites["fixed.example.org"]["handler"] == dict(type="raw")
        edited = dict(sites["hand.example.org"],
                      routes=[dict(path="/v2", strip=False, handler=dict(type="respond", status=503, body="v2"))],
                      headers=dict(sites["hand.example.org"]["headers"], custom=[dict(name="X-Site", value="hand")]))
        assert submit(kind="edit", host="hand.example.org", spec=edited)["ok"]
        status, text, reply = fetch("/x", host="hand.example.org")
        assert (status, text, reply["X-Site"]) == (200, "/x hand.example.org kept", "hand")
        assert fetch("/v2/x", host="hand.example.org")[:2] == (503, "v2")
        locked = dict(sites["fixed.example.org"], encode=True)
        with case.assertRaisesRegex(Error, "invalid"):
            submit(kind="edit", host="fixed.example.org", spec=dict(locked, ip=dict(mode="deny", ranges=["127.0.0.1"])))
        assert submit(kind="edit", host="fixed.example.org", spec=locked)["ok"]
        assert fetch("/health", host="fixed.example.org")[0] == 204
        assert fetch("/x", host="fixed.example.org")[:2] == (200, "/x fixed.example.org None")
        saved = CADDY.read_text()
        assert "\t# by hand\n\trequest_header X-Test kept\n" in saved and "\trespond /health 204\n" in saved
        assert submit(kind="config", source=original)["ok"]
        echo.shutdown()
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
