from contextlib import contextmanager, suppress
import stat


MAX_SOURCE = 64 * 1024
ONECLICK_LOCK = Path("/run/dsh-oneclick.lock")
ONECLICK_IMPORT = "import /etc/caddy/dsh-oneclick.conf"


def digest(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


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


@contextmanager
def configuration_lock():
    # Serialize both editing paths, and coordinate with dshctl while it owns the site.
    locks = []
    try:
        paths = [(CADDY.parent, os.O_RDONLY)]
        # /run is cleared on reboot, so the first writer may need to recreate the lock.
        if sys.platform == "linux" and os.geteuid() == 0 and (CADDY.parent / "dsh-oneclick.conf").is_file():
            paths.append((ONECLICK_LOCK, os.O_RDWR | os.O_CREAT))
        elif ONECLICK_LOCK.exists():
            paths.append((ONECLICK_LOCK, os.O_RDONLY))
        for path, flags in paths:
            fd = os.open(path, flags | os.O_NOFOLLOW | os.O_NONBLOCK, 0o644)
            locks.append(fd)
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Error("busy")
        yield
    finally:
        for fd in locks:
            os.close(fd)


def comparable(config):
    # file_server also hides the file the config was loaded from, unless a pattern already covers it.
    # The candidate comes from a staged file, so that entry differs from the service's and is left out.
    def strip(value):
        if isinstance(value, list):
            return [strip(item) for item in value]
        if isinstance(value, dict):
            result = {key: strip(item) for key, item in value.items()}
            if result.get("handler") == "file_server" and isinstance(result.get("hide"), list):
                result["hide"] = [item for item in result["hide"] if item != str(CADDY)
                                  and not os.path.basename(str(item)).startswith(".dsh-stage-")]
            return result
        return value
    return strip(config)


def reload_caddy(path, expected):
    if sys.platform == "linux":
        result = command("systemctl", "reload", "caddy", timeout=10)
    else:
        result = command("caddy", "reload", "--config", path, "--adapter", "caddyfile", "--force", timeout=10)
    return result is not None and comparable(runtime()) == comparable(expected)


def service_blocker():
    if sys.platform == "linux":
        if command("systemctl", "is-active", "caddy") != "active":
            return "stopped"
        if command("systemctl", "show", "caddy", "-p", "User", "--value") != "caddy":
            return "service"


def start_status():
    if sys.platform != "linux":
        return {"blocker": "startUnsupported"}
    # An unreachable admin API alone does not mean the service is stopped.
    output = command("systemctl", "show", "caddy", "-p", "LoadState", "-p", "ActiveState", "-p", "User")
    if not output:
        return {"blocker": "startUnsupported"}
    unit = dict(line.split("=", 1) for line in output.splitlines() if "=" in line)
    if unit.get("ActiveState") not in ("inactive", "failed"):
        return None
    if unit.get("LoadState") != "loaded":
        return {"blocker": "startService"}
    if unit.get("User") != "caddy":
        return {"blocker": "service"}
    if os.geteuid() != 0:
        return {"blocker": "startPermission"}
    if CADDY.parent.is_symlink() or CADDY.is_symlink() or not CADDY.is_file():
        return {"blocker": "fileUnavailable"}
    return {"blocker": None}


def start_caddy():
    require(command("caddy", "version"), "unavailable")
    status = start_status()
    require(status is not None, "busy")
    require(not status["blocker"], status["blocker"])
    with configuration_lock():
        require(runtime() is None, "busy")
        validate_file(CADDY, as_service=True)
        require(command("systemctl", "--no-ask-password", "start", "caddy", timeout=45) is not None
                and command("systemctl", "is-active", "caddy") == "active", "startFailed")
    return {"ok": True}


def write_blocker(live):
    if CADDY.is_symlink() or not CADDY.is_file() or CADDY.parent.is_symlink():
        return "fileUnavailable"
    if not os.access(CADDY, os.R_OK | os.W_OK) or not os.access(CADDY.parent, os.W_OK | os.X_OK):
        return "permission"
    st = CADDY.stat()
    if st.st_size > MAX_SOURCE:
        return "limit"
    if os.geteuid() and (st.st_uid != os.geteuid() or st.st_gid not in [os.getegid(), *os.getgroups()]):
        return "permission"
    reason = service_blocker()
    if reason:
        return reason
    if live is None:
        return "endpoint"
    if comparable(adapt(CADDY)) != comparable(live):
        return "drift"


def read_source(path):
    require(not path.is_symlink() and path.is_file(), "unavailable")
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as f:
        require(stat.S_ISREG(os.fstat(f.fileno()).st_mode), "unavailable")
        raw = f.read(MAX_SOURCE + 1)
    require(len(raw) <= MAX_SOURCE, "limit")
    return raw.decode("utf-8")


def backup_dir():
    folder = CADDY.parent / ".dsh-caddy-history"
    if folder.exists() or folder.is_symlink():
        st = folder.lstat()
        require(stat.S_ISDIR(st.st_mode) and st.st_uid == os.geteuid()
                and st.st_mode & 0o077 == 0, "permission")
    return folder


def backups():
    entries = []
    for file in backup_dir().glob("*.bak"):
        if re.fullmatch("[0-9a-f]{32}", file.stem) and not file.is_symlink() and file.is_file():
            entries.append(dict(id=file.stem, time=file.stat().st_mtime))
    return sorted(entries, key=lambda item: item["time"], reverse=True)


def current_file():
    source = read_source(CADDY)
    st = CADDY.stat()
    live = runtime()
    revision = digest([source, st.st_uid, st.st_gid, st.st_mode, live])
    return source, st, live, revision


def open_caddyfile():
    source, _, live, revision = current_file()
    reason = write_blocker(live)
    return dict(source=source, revision=revision, reason=reason, backups=[] if reason else backups()[:20])


@contextmanager
def stage_source(source, original):
    fd, filename = tempfile.mkstemp(dir=CADDY.parent, prefix=".dsh-stage-")
    path = Path(filename)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(source.encode("utf-8"))
            f.flush()
            os.fsync(f.fileno())
        # Validation reads the staged file as the service account, so it needs the final owner and mode.
        if os.geteuid() == 0:
            os.chown(path, original.st_uid, original.st_gid)
        else:
            require(original.st_uid == os.geteuid(), "permission")
            os.chown(path, -1, original.st_gid)
        os.chmod(path, original.st_mode & 0o777)
        yield path
    finally:
        path.unlink(missing_ok=True)


def validate_file(path, as_service=False):
    prefix = ["runuser", "-u", "caddy", "--"] if as_service else []
    result = subprocess.run([*prefix, "caddy", "validate", "--config", path, "--adapter", "caddyfile"],
                            text=True, capture_output=True, timeout=8, errors="replace")
    if result.returncode:
        # Caddy errors can quote secrets from the configuration.
        line = re.search(re.escape(str(path)) + r":(\d+)\b", result.stderr)
        raise Error("validation" + (":" + line[1] if line else ""))


def oneclick_imports(text):
    # dshctl accepts trailing blanks after its import line.
    return sum(line.rstrip(" \t") == ONECLICK_IMPORT for line in text.splitlines())


def validate_source(path, source, draft, live):
    # dshctl owns the separate login fragment. Keep it and its import unchanged.
    imports = oneclick_imports(source)
    require(imports <= 1 and imports == oneclick_imports(draft), "oneclick")
    # The service reloads as caddy; only root can switch to that account.
    validate_file(path, as_service=sys.platform == "linux" and os.geteuid() == 0)
    candidate = adapt(path)
    require(candidate and "apps" in candidate, "validation")
    admin = candidate.get("admin") or {}
    require(not admin.get("disabled") and admin.get("listen", "localhost:2019")
            in (f"localhost:{ADMIN[1]}", f"{ADMIN[0]}:{ADMIN[1]}"), "admin")
    if imports:
        protected = [site for site in sites_of(live) if site["kind"] == "dsh"]
        sites = sites_of(candidate)
        require(protected and all(site in sites for site in protected), "oneclick")
    return candidate


def change_config(request):
    with configuration_lock():
        source, st, live, revision = current_file()
        intent = request["intent"]
        if intent["kind"] in ("config", "restore"):
            require(intent["revision"] == revision, "stale")
        reason = write_blocker(live)
        require(not reason, reason)
        change = None
        if intent["kind"] == "config":
            draft = intent["source"]
        elif intent["kind"] == "restore":
            require(isinstance(intent["id"], str) and re.fullmatch("[0-9a-f]{32}", intent["id"]), "invalid")
            draft = read_source(backup_dir() / (intent["id"] + ".bak"))
        else:
            draft, change = plan_site(source, live, intent)
        require(isinstance(draft, str) and draft.strip() and "\0" not in draft, "invalid")
        require(len(draft.encode("utf-8")) <= MAX_SOURCE, "limit")
        with stage_source(draft, st) as staged:
            candidate = validate_source(staged, source, draft, live)
            if change:
                sites = sites_of(candidate)
                if change["after"]:
                    require(served(sites, change["after"]), "validation")
                else:
                    gone = addresses(change["before"])
                    require(not any(site["host"] in gone for site in sites), "validation")
            # Preview and apply each validate their own staged copy, whose name the adapted config may carry.
            plan = digest([revision, draft, comparable(candidate), change])
            if request["action"] == "preview":
                if change:
                    public_change = dict(change, before=public(change["before"]), after=public(change["after"]),
                                         blocks=blocks(change))
                    # Apply replays this intent: password hashes are salted, so it must carry them, not the passwords.
                    # Entries the form cannot read stay on the target; the form's spec never carries them.
                    resolved = (dict(intent, spec={k: v for k, v in change["after"].items() if k != "extra"})
                                if intent["kind"] in ("add", "edit") else intent)
                    return {"change": public_change, "revision": plan, "intent": resolved}
                return {"change": {"source": draft, "changed": draft != source}, "revision": plan}
            require(request["action"] == "apply" and plan == request["revision"], "stale")
            if draft == source:
                require(reload_caddy(CADDY, candidate), "reloadOnly")
                return {"ok": True}
            folder = backup_dir()
            folder.mkdir(mode=0o700, exist_ok=True)
            backup = folder / (uuid.uuid4().hex + ".bak")
            write(backup, source, 0o600)
            require(os.path.samestat(st, CADDY.lstat()) and read_source(CADDY) == source, "stale")
            os.replace(staged, CADDY)
            try:
                require(reload_caddy(CADDY, candidate), "reload")
                if change:
                    record = dict(change, hash=digest([source, draft, comparable(candidate)]))
                    write(backup.with_suffix(".json"), json.dumps(record), 0o600)
            except Exception:
                try:
                    require(read_source(CADDY) == draft, "recovery")
                    with stage_source(source, st) as old:
                        os.replace(old, CADDY)
                    require(reload_caddy(CADDY, live) or runtime() == live, "recovery")
                except Exception as exc:
                    raise Error("recovery") from exc
                with suppress(OSError):
                    backup.unlink()
                raise
            # A housekeeping failure must not report a successful reload as failed.
            with suppress(OSError):
                for expired in backups()[20:]:
                    for suffix in (".bak", ".json"):
                        (folder / (expired["id"] + suffix)).unlink(missing_ok=True)
            return {"ok": True}
