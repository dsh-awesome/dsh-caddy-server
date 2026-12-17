MARKER = "# Managed by dsh-caddy-server"
HOST = r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}"
BLOCK = re.compile(r"^" + re.escape(MARKER) + r"\n(" + HOST + r")(?::([0-9]{1,5}))? \{\n"
                   r"\treverse_proxy 127\.0\.0\.1:([0-9]{1,5})\n\}\n", re.M)


def render(rule):
    address = rule["host"]
    if rule["https"] != 443:
        address += ":" + str(rule["https"])
    return MARKER + "\n" + address + " {\n\treverse_proxy 127.0.0.1:" + str(rule["port"]) + "\n}\n"


def matches_proxy(sites, rule):
    matches = [site for site in sites if site["host"] == rule["host"]]
    return (len(matches) == 1 and matches[0]["kind"] == "proxy"
            and matches[0]["https"] == rule["https"]
            and matches[0]["target"] == "127.0.0.1:" + str(rule["port"]))


def managed_rules(source, sites):
    # Never infer ownership from the runtime proxy alone. An import or a hand-written
    # site may have the same upstream but additional directives we must preserve.
    rules = {}
    for match in BLOCK.finditer(source):
        host, https, port = match.groups()
        rule = dict(host=host, https=int(https or 443), port=int(port))
        if host in rules or match[0] != render(rule) or not matches_proxy(sites, rule):
            rules[host] = None
        else:
            rules[host] = rule
    return rules


def validate_rule(rule, sites):
    name, port, https = rule["host"], rule["port"], rule["https"]
    require(len(name) <= 253 and re.fullmatch(HOST, name), "invalid")
    require(all(type(v) is int and 1 <= v <= 65535 for v in (port, https)), "invalid")
    blocked = {80, 2019, 3080}
    require(port not in blocked | {443, https} and https not in blocked, "reserved")
    for site in sites:
        require(site["https"] != port and site["target"] != "127.0.0.1:" + str(https), "reserved")
        if site["host"].startswith("*.") and name.endswith(site["host"][1:]):
            raise Error("duplicate")


def blocks(change):
    return {key: render(change[key]) if change[key] else None for key in ("before", "after")}


def site_changes(source, live):
    # A form change belongs to its ordinary Caddyfile backup and expires with it.
    folder = backup_dir()
    for index, entry in enumerate(backups()[:20]):
        path = folder / (entry["id"] + ".bak")
        # Manual saves have no form record. A missing or corrupt record must not
        # disable other changes or make the Caddyfile read-only.
        with suppress(Error, OSError, ValueError, KeyError, TypeError):
            item = json.loads(read_source(path.with_suffix(".json")))
            change = {key: item[key] for key in ("kind", "host", "before", "after")}
            draft = None
            if index == 0:
                previous = read_source(path)
                if item["hash"] == digest([previous, source, live]):
                    draft = previous
            yield dict(entry, **change, blocks=blocks(change), undoable=draft is not None), draft


def plan_site(source, live, intent):
    kind = intent["kind"]
    if kind == "undo":
        last, draft = next(site_changes(source, live), (None, None))
        require(draft is not None and last["id"] == intent["id"], "stale")
        return draft, dict(kind=kind, host=last["host"], before=last["after"], after=last["before"])

    require(kind in ("add", "edit", "remove"), "invalid")
    after = None if kind == "remove" else intent["rule"]
    host = intent["host"] if after is None else after["host"]
    require(isinstance(host, str), "invalid")
    sites = sites_of(live)
    before = managed_rules(source, sites).get(host)
    if kind == "add":
        require(not any(site["host"] == host for site in sites), "duplicate")
    else:
        require(before, "readonly")
    if after:
        validate_rule(after, sites)
    require(before != after, "invalid")
    if before:
        block = render(before)
        require(source.count(block) == 1, "readonly")
        draft = source.replace(block, render(after) if after else "", 1)
    else:
        separator = "" if source.endswith("\n\n") else "\n" if source.endswith("\n") else "\n\n"
        draft = source + separator + render(after)
    return draft, dict(kind=kind, host=host, before=before, after=after)
