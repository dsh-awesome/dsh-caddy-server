import base64
import concurrent.futures
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import uuid
import zlib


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


CADDY = Path("/etc/caddy/Caddyfile")
CADDY_UNIT = Path("/etc/systemd/system/caddy.service")
CADDY_RUNTIME_UNIT = Path("/run/systemd/system/caddy.service")
CADDY_MASK = Path("/var/lib/systemd/deb-systemd-helper-masked/caddy.service")
ADMIN = ("127.0.0.1", 2019)
DSH_BACKEND = "127.0.0.1:3080"


def runtime():
    client = http.client.HTTPConnection(*ADMIN, timeout=2)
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


def adapt(path):
    source = command("caddy", "adapt", "--config", path, "--adapter", "caddyfile")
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
                if upstreams == [DSH_BACKEND]:
                    kind, target = "dsh", DSH_BACKEND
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


def recent(domain=None, strict=False):
    data = command("journalctl", "-u", "caddy", "-o", "cat", "--no-pager", "-n", "100", timeout=3)
    if strict:
        require(data is not None, "unavailable")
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
            if domain and re.sub(r":\d+$", "", host).lower() != domain:
                continue
            level = event.get("level")
            status = event.get("status")
            code = "tls" if str(event.get("logger", "")).startswith("tls") else "event"
            if level in ("error", "warn"):
                code = level
            item = {"time": int(float(event["ts"])), "host": host, "code": code}
            if isinstance(status, int) and 100 <= status <= 599:
                item["status"] = status
            # A journal message may contain a URL, credentials or a request body.
            detail = str(event.get("error") or event.get("msg") or "").lower()
            for reason in ("connection refused", "connection reset", "no such host", "timeout",
                           "certificate has expired", "tls handshake", "permission denied"):
                if reason in detail:
                    item["reason"] = reason
                    break
            logs.append(item)
            if len(logs) == 25:
                break
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError):
            continue
    return logs


# service_conflict() and install_blocker() follow caddy_service_conflict() and ensure_caddy()
# in dsh-oneclick's dsh.sh, which performs the installation. Keep them in sync.
def service_conflict():
    # Debian masks a removed service until its package is installed again.
    if os.path.lexists(CADDY_RUNTIME_UNIT):
        return True
    fragment = command("systemctl", "show", "caddy", "-p", "FragmentPath", "--value")
    if CADDY_UNIT.is_symlink() and os.readlink(CADDY_UNIT) == "/dev/null" and CADDY_MASK.is_file():
        return bool(fragment and fragment not in (str(CADDY_UNIT), "/dev/null"))
    return bool(fragment or os.path.lexists(CADDY_UNIT))


def install_blocker():
    if (sys.platform != "linux" or not Path("/run/systemd/system").is_dir()
            or not Path("/etc/debian_version").is_file() or os.uname().machine not in ("x86_64", "aarch64")):
        return "installUnsupported"
    if os.geteuid() != 0:
        return "installPermission"
    if (shutil.which("caddy") or CADDY.parent.is_symlink() or CADDY.is_symlink()
            or (CADDY.parent.exists() and not CADDY.parent.is_dir())
            or (CADDY.exists() and not CADDY.is_file()) or service_conflict()):
        return "installConflict"


def snapshot(section, domain=None, summary=False):
    if summary and section == "logs":
        return dict(logs=recent(domain, strict=True))
    version = (command("caddy", "version") or "").split()
    config = runtime()
    live = config is not None
    if not live and version and CADDY.is_file() and not CADDY.is_symlink():
        config = adapt(CADDY)
    state = "running" if live else "file" if config else "stopped" if version else "absent"
    sites = sites_of(config or {})
    if domain:
        sites = [site for site in sites if site["host"].lower() == domain]
    changes = []
    file_reason = "unavailable"
    if version:
        try:
            # A file-only snapshot cannot verify a reload against the running service.
            file_reason = write_blocker(config if live else None)
        except (OSError, ValueError):
            pass
    if file_reason is None and not summary:
        try:
            source = read_source(CADDY)
            rules = site_rules(source, sites)
            for site in sites:
                rule = rules.get(site["host"])
                if rule:
                    site["managed"] = public(rule["spec"])
                    site["config"] = shown(rule["spec"], rule)
            if section == "changes":
                changes = [dict(change, before=public(change["before"]), after=public(change["after"]))
                           for change, _ in site_changes(source, config)]
        except (Error, OSError, ValueError):
            file_reason = "unavailable"
    if section == "certificates" and live:
        if summary:
            sites = [site for site in sites if site["https"] != 80 and "*" not in site["host"]][:48]
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(certificate, sites[:48]))
    if summary:
        if section == "certificates":
            require(live, "endpoint")
            return dict(sites=[dict(host=s["host"], https=s["https"], certificate=s.get("certificate")) for s in sites])
        return dict(version=version[0][:48] if version else "", state=state, fileReason=file_reason,
                    writable=file_reason is None)
    return dict(version=version[0][:48] if version else "", state=state,
                installBlocker=install_blocker() if state == "absent" else None,
                start=start_status() if version and not live else None,
                fileReason=file_reason, writable=file_reason is None,
                sites=sites, logs=recent() if section == "logs" else [], changes=changes)


def main(request):
    try:
        if request["action"] == "read":
            result = snapshot(request["section"], request.get("host"), request.get("summary", False))
        elif request["action"] == "install":
            result = install_caddy()
        elif request["action"] == "start":
            result = start_caddy()
        elif request["action"] == "file":
            result = open_caddyfile()
        else:
            result = change_config(request)
    except Error as exc:
        result = {"error": str(exc)}
    except PermissionError:
        result = {"error": "permission"}
    except subprocess.TimeoutExpired:
        result = {"error": "timeout"}
    except (OSError, ValueError, TypeError, KeyError, IndexError):
        result = {"error": "unavailable"}
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
