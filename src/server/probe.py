import concurrent.futures
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import socket
import ssl
import subprocess
import tempfile
import time
import uuid


class Error(Exception):
    pass


def require(ok, code):
    if not ok:
        raise Error(code)


def command(*args, data=None, timeout=5):
    try:
        result = subprocess.run(args, input=data, text=True, capture_output=True,
                                timeout=timeout, errors="replace")
        return result.stdout.strip() if result.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        return None


class PrivateAdmin(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX)
        self.sock.settimeout(self.timeout)
        self.sock.connect("/run/dsh-caddy/admin.sock")


def runtime(legacy=False):
    client = (PrivateAdmin("localhost", timeout=2) if legacy else
              http.client.HTTPConnection("127.0.0.1", 2019, timeout=2))
    try:
        client.request("GET", "/config/")
        response = client.getresponse()
        if response.status == 200:
            data = json.loads(response.read(8 * 1024 * 1024))
            if isinstance(data, dict) and "apps" in data:
                return data
    except (ValueError, OSError, http.client.HTTPException):
        pass
    finally:
        client.close()


def location():
    paths = [Path("/etc/caddy/Caddyfile"), Path("/opt/homebrew/etc/Caddyfile"),
             Path("/usr/local/etc/Caddyfile")]
    return next((p for p in paths if p.is_file()), paths[0])


def adapt(path, binary="caddy"):
    source = command(binary, "adapt", "--config", path, "--adapter", "caddyfile")
    if source:
        return json.loads(source)


def handlers(value):
    if isinstance(value, list):
        for item in value:
            yield from handlers(item)
    if isinstance(value, dict):
        if "handler" in value:
            yield value
        for key in ("handle", "routes", "errors"):
            yield from handlers(value.get(key))


def host_routes(routes):
    for route in routes:
        names = [name for condition in route.get("match", []) for name in condition.get("host", [])]
        if names:
            for name in names:
                yield name.lower(), list(handlers(route))
        else:
            for handler in route.get("handle", []):
                yield from host_routes(handler.get("routes", []))


def sites_of(config):
    result = {}
    for server in config.get("apps", {}).get("http", {}).get("servers", {}).values():
        for listen in server.get("listen", []):
            port = listen.rsplit(":", 1)[-1]
            if not port.isdigit() or int(port) > 65535:
                continue
            for host, items in host_routes(server.get("routes", [])):
                upstreams = [u.get("dial", "") for item in items if item["handler"] == "reverse_proxy"
                             for u in item.get("upstreams", [])]
                targets = [v for v in upstreams if re.fullmatch(r"[\w.\-:\[\]]{1,255}", v)]
                kind, target = "custom", ""
                backend = next((u for u in targets if u in ("127.0.0.1:3080", "127.0.0.1:3081")), "")
                if backend or "unix//run/dsh-web/entry.sock" in upstreams:
                    kind, target = "dsh", backend
                elif targets:
                    kind, target = "proxy", targets[0]
                elif any(h["handler"] == "file_server" for h in items):
                    kind = "file"
                    target = next((i["root"] for i in items if isinstance(i.get("root"), str)
                                   and i["root"].startswith("/")), "")
                elif any(h["handler"] == "static_response" and "Location" in h.get("headers", {}) for h in items):
                    kind = "redirect"
                result[(host, int(port))] = dict(host=host, https=int(port), kind=kind, target=target)
    return list(result.values())


def certificate(site):
    if site["https"] == 80 or "*" in site["host"]:
        return
    try:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        with socket.create_connection(("127.0.0.1", site["https"]), timeout=1.5) as conn:
            with context.wrap_socket(conn, server_hostname=site["host"]) as tls:
                pem = ssl.DER_cert_to_PEM_cert(tls.getpeercert(True))
        info = command("openssl", "x509", "-noout", "-enddate", "-issuer", data=pem, timeout=2)
        if info:
            expires = ssl.cert_time_to_seconds(re.search(r"notAfter=(.+)", info)[1])
            issuer = re.search(r"\bO\s*=\s*([^,/\n]+)", info) or re.search(r"\bCN\s*=\s*([^,/\n]+)", info)
            site["certificate"] = {"expires": int(expires), "issuer": issuer[1].strip() if issuer else ""}
    except (OSError, ValueError, TypeError):
        pass


def recent(unit):
    data = command("journalctl", "-u", unit, "-o", "cat", "--no-pager", "-n", "100", timeout=3)
    logs = []
    for line in reversed((data or "").splitlines()):
        try:
            event = json.loads(line)
            if not isinstance(event, dict):
                continue
            req = event.get("request") or {}
            host = req.get("host") or event.get("identifier") or ""
            if not isinstance(host, str) or not re.fullmatch(r"[\w.*:\-]{0,260}", host):
                host = ""
            level = event.get("level")
            status = event.get("status")
            code = "tls" if str(event.get("logger", "")).startswith("tls") else "event"
            if level in ("error", "warn"):
                code = level
            item = {"time": int(float(event["ts"])), "host": host, "code": code}
            if isinstance(status, int) and 100 <= status <= 599:
                item["status"] = status
            logs.append(item)
            if len(logs) == 25:
                break
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError):
            continue
    return logs


def snapshot(section):
    legacy = command("systemctl", "is-active", "dsh-caddy") == "active"
    unit = "dsh-caddy" if legacy else "caddy"
    binary = "caddy"
    if legacy:
        path = Path("/opt/dsh-web/caddy/Caddyfile")
        pid = command("systemctl", "show", unit, "-p", "MainPID", "--value")
        if pid and pid.isdigit():
            exe = os.path.realpath("/proc/" + pid + "/exe")
            if re.fullmatch(r"/opt/dsh-web/caddy/caddy-[0-9.]+", exe):
                binary = exe
    else:
        path = location()
    version = (command(binary, "version") or "").split()
    config = runtime(legacy)
    live = config is not None
    if not live and version and path.is_file():
        config = adapt(path, binary)
    state = ("legacy" if legacy else "running" if live else "file" if config else
             "stopped" if version else "absent")
    sites = sites_of(config or {})
    changes, writable = [], False
    if live and not legacy and version:
        try:
            store = Store(path)
            store.load(config)
            writable = True
            for site in sites:
                rule = store.rules.get(site["host"])
                if (rule and site["https"] == rule["https"] and site["kind"] == "proxy"
                        and site["target"] == f"127.0.0.1:{rule['port']}"):
                    site["managed"] = rule
            if section == "changes":
                changes = store.history[:20]
        except (Error, OSError, ValueError, KeyError, TypeError):
            pass
    if section == "certificates" and (live or legacy):
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(certificate, sites[:48]))
    return dict(version=version[0][:48] if version else "", state=state, writable=writable,
                sites=sites, logs=recent(unit) if section == "logs" else [], changes=changes)


def main(request):
    try:
        if request["action"] == "read":
            result = snapshot(request["section"])
        else:
            result = change_site(request)
    except Error as exc:
        result = {"error": str(exc)}
    except PermissionError:
        result = {"error": "permission"}
    except (OSError, ValueError, TypeError, KeyError, IndexError):
        result = {"error": "unavailable"}
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
