from unittest import TestCase
from unittest.mock import patch
import secrets

case = TestCase()
sys.platform = "linux"
host = "app.example.com"
# Written by hand: two-space indents, a comment, and directives the form cannot edit, one of them with a credential.
hand_written = ("other.example.com {\n  # front door\n  log\n  request_header X-Token \"topsecret\"\n"
                "  reverse_proxy 127.0.0.1:3100\n}\n")
original = "# private\n" + ONECLICK_IMPORT + "\n\n" + hand_written


def proxy(*ports, scheme="http", upstream="127.0.0.1"):
    return dict(type="proxy", upstreams=[dict(scheme=scheme, host=upstream, port=p) for p in ports], policy="round_robin",
                health="", interval=10, upstreamHost=False, insecure=False, headers=[])


def site(**fields):
    spec = dict(hosts=[host], port=443, http=False, www=False, handler=proxy(3000), routes=[],
                tls=dict(mode="auto", email="", cert="", key=""), auth=dict(users=[], paths=[]),
                ip=dict(mode="off", ranges=[]),
                headers=dict(hsts=False, subdomains=False, hideServer=False, security=False, custom=[]),
                encode=True, maxBody=0)
    spec.update(fields)
    return spec


def adapt(path):
    # Enough of Caddy's adapter for what the form reads; the real one runs in integration.py.
    servers = {}

    def serve(name, port, handle):
        server = servers.setdefault(str(port), dict(listen=[":%d" % port], routes=[]))
        server["routes"].append(dict(match=[dict(host=[name])], handle=handle))

    redirect = [dict(handler="static_response", headers={"Location": ["https://elsewhere"]})]
    for record in sites_in(path.read_text())[1]:
        spec = record["spec"]
        value = spec["handler"]
        handle = {
            "proxy": lambda: [dict(handler="reverse_proxy", upstreams=[
                dict(dial="%s:%d" % (u["host"], u["port"])) for u in value["upstreams"]])],
            # Like Caddy, file_server hides the file the config was loaded from, here a staged copy.
            "static": lambda: [dict(handler="file_server", root=value["root"], hide=[str(path)])],
            "redirect": lambda: redirect,
            "respond": lambda: [dict(handler="static_response", status_code=value["status"])],
            "raw": lambda: [dict(handler="static_response", status_code=200)],
        }[value["type"]]()
        for name in spec["hosts"]:
            serve(name, spec["port"], handle)
        if spec["www"]:
            serve("www." + spec["hosts"][0], spec["port"], redirect)
    serve("login.example.com", 443, [dict(handler="reverse_proxy", upstreams=[dict(dial="127.0.0.1:3080")])])
    # Any file_server in the config makes the adapted config name the staged copy it was loaded from.
    serve("files.example.com", 443, [dict(handler="file_server", root="/srv/files", hide=[str(path)])])
    return dict(apps=dict(http=dict(servers=servers)))


def runtime():
    return running


hashed = []


def command(*args, **kwargs):
    global running
    if args == ("caddy", "version"):
        return "v2.11.9"
    if args == ("systemctl", "is-active", "caddy"):
        return "active"
    if args == ("systemctl", "show", "caddy", "-p", "User", "--value"):
        return "caddy"
    if args[:2] == ("caddy", "hash-password"):
        # The password arrives on stdin, never as an argument; every hash has its own salt.
        assert "secret" not in str(args) and kwargs["data"] == "secret\n"
        hashed.append("$2a$14$" + "".join(secrets.choice("./ab") for _ in range(53)))
        return hashed[-1]
    assert args == ("systemctl", "reload", "caddy")
    running = adapt(CADDY)
    return None if fail and "127.0.0.1:3001" in CADDY.read_text() else ""


def preview(kind, **fields):
    return change_config(dict(action="preview", intent=dict(kind=kind, **fields)))


def confirm(kind, **fields):
    result = preview(kind, **fields)
    change = result["change"]
    if kind != "config":
        assert "private" not in str(result) and "topsecret" not in str(result) and "diff" not in change
        assert "$2a$" not in str(change) and "secret" not in str(result)
        for key in ("before", "after"):
            assert change[key] is None or all(set(u) == {"user"} for u in change[key]["auth"]["users"])
    # Apply replays the target's own intent, as the server does: a new password is already hashed there.
    return dict(action="apply", intent=result.get("intent", dict(kind=kind, **fields)), revision=result["revision"])


def stored(text_, name=host):
    return next(r["spec"] for r in sites_in(text_)[1] if name in r["spec"]["hosts"])


with tempfile.TemporaryDirectory() as tmp, patch.object(subprocess, "run") as run:
    run.return_value = subprocess.CompletedProcess([], 0)
    CADDY = Path(tmp) / "Caddyfile"
    ONECLICK_LOCK = Path(tmp) / "lock"
    CADDY.write_text(original)
    CADDY.chmod(0o640)
    running = adapt(CADDY)
    fail = False

    assert snapshot("sites")["writable"]
    for hosts in (["other.example.com"], ["login.example.com"], [host, host]):
        with case.assertRaisesRegex(Error, "duplicate"):
            preview("add", spec=site(hosts=hosts))
    # The DSH login site lives in the one-click import, not in the main Caddyfile.
    with case.assertRaisesRegex(Error, "readonly"):
        preview("remove", host="login.example.com")
    # Every value lands in the Caddyfile, so anything that could end a token or open a block is refused.
    for bad in [site(hosts=["bad.test\n}"]), site(handler=dict(proxy(3000), upstreams=[dict(scheme="https", host="10.0.0.2", port=443),
                                                   dict(scheme="http", host="10.0.0.3", port=80)])),
                site(handler=dict(type="static", root="/etc/caddy", browse=False, spa=False)),
                site(handler=dict(type="redirect", to="https://x.example.com/{path}", code=301, keepPath=False)),
                site(handler=dict(type="redirect", to="https://x.example.com/a", code=301, keepPath=True)),
                site(handler=dict(type="respond", status=200, body='a" }\nimport /x')),
                site(headers=dict(site()["headers"], custom=[dict(name="X-A", value="b\"\n}")])),
                site(routes=[dict(path="/../x", strip=False, handler=proxy(3001))]),
                site(ip=dict(mode="allow", ranges=["10.0.0.0/8 }"])),
                site(auth=dict(users=[dict(user="bad user", password="secret")], paths=[]))]:
        with case.assertRaisesRegex(Error, "invalid"):
            preview("add", spec=bad)
    with case.assertRaisesRegex(Error, "root"):
        preview("add", spec=site(handler=dict(type="static", root=tmp + "/missing", browse=False, spa=False)))
    for bad in [site(handler=proxy(port)) for port in (80, 2019, 3080, 443)] + [
            site(handler=proxy(2019, upstream="localhost")), site(port=2019), site(port=80), site(port=3100)]:
        with case.assertRaisesRegex(Error, "reserved"):
            preview("add", spec=bad)
    with patch.object(os, "access", return_value=False):
        assert not snapshot("sites")["writable"]
        with case.assertRaisesRegex(Error, "permission"):
            preview("add", spec=site())

    users = dict(users=[dict(user="admin", password="secret")], paths=["/admin"])
    spec = site(hosts=[host, "app2.example.com"], www=True, auth=users,
                routes=[dict(path="/docs", strip=True, handler=dict(type="static", root=tmp, browse=False, spa=True))])
    pending = confirm("add", spec=spec)
    assert CADDY.read_text() == original and not backups() and len(hashed) == 1
    assert pending["intent"]["spec"]["auth"]["users"] == [dict(user="admin", hash=hashed[0])]
    CADDY.write_text(original + "# concurrent edit")
    with case.assertRaisesRegex(Error, "stale"):
        change_config(pending)
    CADDY.write_text(original)
    assert change_config(pending)["ok"] and len(hashed) == 1
    saved = CADDY.read_text()
    added = stored(saved)
    assert saved.startswith(original) and saved.endswith(render(added))
    assert "secret" not in saved.replace("topsecret", "") and hashed[0] in saved
    assert stat.S_IMODE(CADDY.stat().st_mode) == 0o640
    managed = {s["host"]: s for s in snapshot("sites")["sites"] if s.get("managed", {}).get("hosts", [""])[0] == host}
    assert sorted(managed) == [host, "app2.example.com", "www." + host]
    assert all(s["managed"] == public(added) and s["config"] == shown(added) for s in managed.values())
    assert hashed[0] not in str(managed) and "••••••" in managed[host]["config"]
    history = snapshot("changes")["changes"]
    assert len(history) == 1 and history[0]["after"] == public(added) and history[0]["undoable"]
    assert history[0]["blocks"] == {"before": None, "after": shown(added)}
    assert "private" not in str(history) and hashed[0] not in str(history)

    # The form sends no password for a saved user, so the target keeps the hash it has.
    kept = dict(site(handler=proxy(3001), auth=dict(users=[dict(user="admin")], paths=[])))
    with case.assertRaisesRegex(Error, "password"):
        preview("edit", host="www." + host, spec=dict(kept, auth=dict(users=[dict(user="ops")], paths=[])))
    with case.assertRaisesRegex(Error, "invalid"):
        preview("edit", host=host, spec=dict(kept, hosts=["renamed.example.com"]))
    fail = True
    with case.assertRaisesRegex(Error, "reload"):
        change_config(confirm("edit", host="app2.example.com", spec=kept))
    assert CADDY.read_text() == saved and running == adapt(CADDY)
    assert snapshot("changes")["changes"] == history and len(backups()) == 1
    fail = False
    assert change_config(confirm("edit", host=host, spec=kept))["ok"]
    edited = stored(CADDY.read_text())
    assert edited["auth"]["users"] == [dict(user="admin", hash=hashed[0])] and len(hashed) == 1
    assert CADDY.read_text().endswith(render(edited))
    with case.assertRaisesRegex(Error, "stale"):
        preview("undo", id=history[0]["id"])
    assert change_config(confirm("undo", id=backups()[0]["id"]))["ok"]
    assert CADDY.read_text() == saved
    assert change_config(confirm("remove", host="app2.example.com"))["ok"]
    assert CADDY.read_text().rstrip() == original.rstrip()
    assert change_config(confirm("undo", id=backups()[0]["id"]))["ok"]
    assert CADDY.read_text() == saved
    # A directive changed by hand is kept as written; the site stays editable.
    CADDY.write_text(saved.replace("encode zstd gzip", "encode gzip"))
    managed = {s["host"]: s["managed"] for s in snapshot("sites")["sites"] if "managed" in s}
    assert managed[host]["kept"] == ["encode"] and not managed[host]["encode"] and not managed[host]["fixed"]
    assert not any(change["undoable"] for change in snapshot("changes")["changes"])
    with case.assertRaisesRegex(Error, "stale"):
        preview("undo", id=backups()[0]["id"])
    CADDY.write_text(saved)
    assert change_config(confirm("config", source=saved + "# manual save\n",
                                 revision=open_caddyfile()["revision"]))["ok"]
    assert not any(change["undoable"] for change in snapshot("changes")["changes"])
    (backup_dir() / (backups()[0]["id"] + ".json")).write_text("corrupt")
    assert snapshot("changes")["writable"]

    # A site written by hand is read by the same parser; an edit writes only the field that changed.
    other = "other.example.com"
    read = {s["host"]: s for s in snapshot("sites")["sites"]}[other]
    assert read["managed"]["kept"] == ["log", "request_header"] and not read["managed"]["fixed"]
    assert "topsecret" not in str(read) and "request_header …" in read["config"]
    written = CADDY.read_text()
    assert change_config(confirm("edit", host=other, spec=dict(read["managed"], handler=proxy(3101))))["ok"]
    assert CADDY.read_text() == written.replace("reverse_proxy 127.0.0.1:3100", "reverse_proxy 127.0.0.1:3101")
    # A kept directive that answers requests would bypass the form's guards, so they stay as written.
    CADDY.write_text(CADDY.read_text().replace("  log\n", "  log\n  php_fastcgi unix//run/php.sock\n"))
    running = adapt(CADDY)
    read = {s["host"]: s for s in snapshot("sites")["sites"]}[other]["managed"]
    assert read["fixed"] and read["handler"] == dict(type="raw")
    assert read["kept"] == ["log", "php_fastcgi", "request_header", "reverse_proxy"]
    with case.assertRaisesRegex(Error, "invalid"):
        preview("edit", host=other, spec=dict(read, auth=dict(users=[dict(user="ops", password="secret")], paths=[])))
    with case.assertRaisesRegex(Error, "invalid"):
        preview("edit", host=other, spec=dict(read, handler=proxy(3102)))
    written = CADDY.read_text()
    assert change_config(confirm("edit", host=other, spec=dict(read, encode=True)))["ok"]
    assert CADDY.read_text() == written.replace("3101\n}", "3101\n  encode zstd gzip\n}")
