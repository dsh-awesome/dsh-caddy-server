def digest(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


def render(rule):
    address = rule["host"]
    if rule["https"] != 443:
        address += ":" + str(rule["https"])
    return address + " {\n\treverse_proxy 127.0.0.1:" + str(rule["port"]) + "\n}\n"


def write(path, text, mode):
    fd, name = tempfile.mkstemp(dir=path.parent, prefix=".stage-")
    try:
        with os.fdopen(fd, "w") as file:
            file.write(text)
            os.fchmod(fd, mode)
            file.flush()
            os.fsync(fd)
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)


class Store:
    def __init__(self, config):
        self.config = config
        self.directory = config.parent / "dsh-caddy-server"
        self.policy = self.directory / "access.json"
        self.journal = self.directory / ".history.json"
        require(self.policy.is_file() and not self.policy.is_symlink()
                and not self.directory.is_symlink(), "readonly")

    def load(self, live):
        require(self.config.is_file() and not self.config.is_symlink()
                and not self.journal.is_symlink() and os.access(self.directory, os.W_OK), "readonly")
        self.source = self.config.read_text()
        require(self.source.splitlines().count(f"import {self.directory}/*.caddy") == 1, "readonly")
        self.access = json.loads(self.policy.read_text())
        require(isinstance(self.access, dict), "readonly")
        for key in ("domains", "ports", "https"):
            require(isinstance(self.access.get(key), list), "readonly")
        self.history = json.loads(self.journal.read_text()) if self.journal.exists() else []
        require(isinstance(self.history, list), "readonly")
        self.rules = {}
        for path in self.directory.glob("*.caddy"):
            require(not path.is_symlink() and path.is_file(), "readonly")
            text = path.read_text()
            match = re.fullmatch(r"([a-z0-9.-]+)(?::(\d+))? \{\n\treverse_proxy 127\.0\.0\.1:(\d+)\n\}\n", text)
            require(match, "readonly")
            rule = dict(host=match[1], port=int(match[3]), https=int(match[2] or 443))
            require(path == self.path(rule["host"]) and text == render(rule), "readonly")
            self.rules[rule["host"]] = rule
        require(live is not None and adapt(self.config) == live, "drift")
        self.live = live

    def path(self, host):
        return self.directory / (digest(host) + ".caddy")

    def prepare(self):
        require(command("systemctl", "is-active", "dsh-caddy") != "active", "readonly")
        self.load(runtime())
        self.sites = sites_of(self.live)
        return digest([self.source, self.access, self.rules, self.history, self.live])

    def validate_rule(self, rule):
        name, port, https = rule["host"], rule["port"], rule["https"]
        require(name in self.access["domains"] and re.fullmatch(
            r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", name), "policy")
        require(all(type(v) is int and 1 <= v <= 65535 for v in (port, https)), "invalid")
        require(port in self.access["ports"] and https in self.access["https"], "policy")
        blocked = {80, 2019, 3080, 3081, 4180}
        require(port not in blocked | {443, https} and https not in blocked, "reserved")
        for site in self.sites:
            require(site["https"] != port and site["target"] != "127.0.0.1:" + str(https), "reserved")
            if site["host"].startswith("*.") and name.endswith(site["host"][1:]):
                raise Error("duplicate")

    def plan(self, intent):
        kind = intent["kind"]
        if kind == "undo":
            require(self.history and self.history[0]["id"] == intent["id"], "stale")
            last = self.history[0]
            host, after = last["host"], last["before"]
            require(self.rules.get(host) == last["after"] and digest(self.live) == last["hash"], "stale")
        elif kind == "remove":
            host, after = intent["host"], None
        else:
            after = intent["rule"]
            host = after["host"]
        before = self.rules.get(host)
        if kind == "add":
            require(not before, "duplicate")
        if kind in ("edit", "remove"):
            require(before, "readonly")
        matches = [s for s in self.sites if s["host"] == host]
        if before:
            require(len(matches) == 1 and matches[0]["kind"] == "proxy"
                    and matches[0]["target"] == "127.0.0.1:" + str(before["port"])
                    and matches[0]["https"] == before["https"], "readonly")
        else:
            require(not matches, "duplicate")
        if after:
            self.validate_rule(after)
        require(before != after, "invalid")
        return dict(id=uuid.uuid4().hex, time=int(time.time()), kind=kind, host=host, before=before, after=after)

    def commit(self, change):
        before, after = change["before"], change["after"]
        path = self.path(change["host"])
        write(self.directory / ".previous.json", json.dumps(change), 0o600)

        def replace(rule):
            if rule:
                write(path, render(rule), 0o644)
            elif path.exists():
                path.unlink()

        def reload():
            return command("caddy", "reload", "--config", self.config,
                           "--adapter", "caddyfile", timeout=10) is not None

        attempted = False
        try:
            replace(after)
            require(command("caddy", "validate", "--config", self.config,
                            "--adapter", "caddyfile") is not None, "validation")
            candidate = adapt(self.config)
            require(candidate and runtime() == self.live and self.config.read_text() == self.source, "stale")
            attempted = True
            require(reload() and runtime() == candidate, "reload")
            change["hash"] = digest(candidate)
            write(self.journal, json.dumps([change] + self.history[:49]), 0o600)
        except Exception:
            replace(before)
            if attempted:
                require(reload() and runtime() == self.live, "recovery")
            raise


def change_site(request):
    store = Store(location())
    if request["action"] == "preview":
        revision = store.prepare()
        return {"change": store.plan(request["intent"]), "revision": revision}
    with store.policy.open() as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise Error("busy")
        require(os.path.samestat(os.fstat(lock.fileno()), store.policy.lstat()), "stale")
        require(store.prepare() == request["revision"], "stale")
        store.commit(store.plan(request["intent"]))
        return {"ok": True}
