import urllib.request

# Pin the file itself so unrelated changes to the oneclick branch cannot change the installer.
ONECLICK_BLOB = "5e4248dd956ae6077704386355dae88b912d1f17"
ONECLICK_SHA256 = "1a9a26f31006c6d3408ea252920740e13fc518b1aaa97564dfd53dab7fe25bc0"
ONECLICK_URL = f"https://api.github.com/repos/dsh-awesome/dsh-oneclick/git/blobs/{ONECLICK_BLOB}"


def fetch_oneclick():
    request = urllib.request.Request(ONECLICK_URL, headers={"Accept": "application/vnd.github.raw+json"})
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            require(response.status == 200 and response.geturl() == ONECLICK_URL, "oneclickDownload")
            script = response.read(256 * 1024)
    except (OSError, http.client.HTTPException):
        raise Error("oneclickDownload")
    require(hashlib.sha256(script).hexdigest() == ONECLICK_SHA256, "oneclickIntegrity")
    return script


def install_caddy():
    reason = install_blocker()
    require(not reason, reason)
    require(runtime() is None, "installConflict")
    result = subprocess.run(("/bin/bash", "-s", "--", "--silent", "--caddy-only"), input=fetch_oneclick(),
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=540)
    require(result.returncode == 0, "installFailed")
    require(command("caddy", "version") and command("systemctl", "is-active", "caddy") == "active"
            and runtime() is not None, "installCheck")
    return {"ok": True}
