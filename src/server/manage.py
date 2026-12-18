import ipaddress

HOST = r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}"
UPSTREAM = r"[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?|\[[0-9A-Fa-f:.]{2,45}\]"
SEGMENTS = r"(?:/[A-Za-z0-9._~-]+)+"
FILE = r"/[A-Za-z0-9._/-]{0,254}"
ORIGIN = r"https?://(?:" + HOST + r"|[0-9.]{7,15})(?::[0-9]{1,5})?"
URL = ORIGIN + r"(?:/[A-Za-z0-9._~/?&=%:+,;@-]{0,400})?"
# Values are written inside double quotes, so quotes, backslashes, braces and controls cannot end or extend them.
TEXT = r"[^\x00-\x1f\x7f\"\\{}]{0,512}"
HEADER = r"[A-Za-z0-9-]{1,64}"
USER = r"[A-Za-z0-9._@-]{1,64}"
EMAIL = r"[A-Za-z0-9._%+-]{1,64}@" + HOST
BCRYPT = re.compile(r"\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}")
POLICIES = ("round_robin", "least_conn", "ip_hash", "first", "random")
# Serving these directories would publish credentials, keys or system state.
PRIVATE_ROOTS = ("/etc", "/root", "/proc", "/sys", "/dev", "/boot", "/run", "/var/lib/caddy")
# Directives that shape a response or the server but never answer a request, so the form's guards still cover a site
# that keeps them.
INERT = {"log", "log_skip", "skip_log", "log_append", "log_name", "bind", "tls", "encode", "header", "request_header",
         "request_body", "vars", "map"}
TOKEN = re.compile(r'"(?:[^"\\]|\\.)*"|\S+')
SECURITY = ['X-Content-Type-Options "nosniff"', 'X-Frame-Options "SAMEORIGIN"',
            'Referrer-Policy "strict-origin-when-cross-origin"']


def checked(value, pattern=TEXT, limit=512):
    require(isinstance(value, str) and len(value) <= limit and re.fullmatch(pattern, value), "invalid")
    return value


def ranged(value, low, high):
    require(type(value) is int and low <= value <= high, "invalid")
    return value


def boolean(value):
    require(type(value) is bool, "invalid")
    return value


def bounded(value, limit):
    require(isinstance(value, list) and len(value) <= limit, "invalid")
    return value


def route_path(value):
    checked(value, SEGMENTS, 200)
    require(not any(part in (".", "..") for part in value.split("/")), "invalid")
    return value


def header_list(value):
    result = [dict(name=checked(h["name"], HEADER), value=checked(h["value"])) for h in bounded(value, 16)]
    require(not any(h["name"].lower() == "host" for h in result), "invalid")
    return result


def handler_spec(value, raw=False):
    kind = value["type"]
    if kind == "raw" and raw:
        return dict(type=kind)
    if kind == "proxy":
        upstreams = [dict(scheme=u["scheme"], host=checked(u["host"], UPSTREAM, 255), port=ranged(u["port"], 1, 65535))
                     for u in bounded(value["upstreams"], 10)]
        # Caddy requires one transport for all upstreams of a proxy.
        require(upstreams and len({u["scheme"] for u in upstreams}) == 1
                and upstreams[0]["scheme"] in ("http", "https", "h2c"), "invalid")
        require(value["policy"] in POLICIES, "invalid")
        health = checked(value["health"], r"|/[A-Za-z0-9._~/?&=%-]{0,255}")
        return dict(type=kind, upstreams=upstreams, policy=value["policy"], health=health,
                    interval=ranged(value["interval"], 1, 3600), upstreamHost=boolean(value["upstreamHost"]),
                    insecure=boolean(value["insecure"]) and upstreams[0]["scheme"] == "https",
                    headers=header_list(value["headers"]))
    if kind == "static":
        root = checked(value["root"], FILE).rstrip("/")
        require(root and not any(root == p or root.startswith(p + "/") for p in PRIVATE_ROOTS)
                and ".." not in root.split("/"), "invalid")
        return dict(type=kind, root=root, browse=boolean(value["browse"]), spa=boolean(value["spa"]))
    if kind == "redirect":
        keep = boolean(value["keepPath"])
        to = checked(value["to"], ORIGIN if keep else URL, 512)
        require(value["code"] in (301, 302, 307, 308) and type(value["code"]) is int, "invalid")
        return dict(type=kind, to=to, code=value["code"], keepPath=keep)
    require(kind == "respond", "invalid")
    return dict(type=kind, status=ranged(value["status"], 200, 599), body=checked(value["body"]))


def hash_password(password):
    checked(password, r"[^\x00-\x1f\x7f]{1,128}", 128)
    # The password goes to stdin so it never appears in the process list.
    output = command("caddy", "hash-password", "--algorithm", "bcrypt", data=password + "\n", timeout=20)
    result = (output or "").split("\n")[-1].strip()
    require(BCRYPT.fullmatch(result), "unavailable")
    return result


def normalize(value, before=None, hashing=False, extra=None):
    """Returns the canonical spec. Users carry a hash; a new password is hashed only when `hashing`.

    `extra` holds the entries read from the Caddyfile that the form cannot edit. A spec from the form has none of its
    own and keeps those of `before`, together with a handler the form could not read.
    """
    require(isinstance(value, dict), "invalid")
    handler = handler_spec(value["handler"], raw=True)
    if extra is None:
        extra = before["extra"] if before else []
        require((handler["type"] == "raw") == (before is not None and before["handler"]["type"] == "raw"), "invalid")
    hosts = [checked(h, HOST, 253) for h in bounded(value["hosts"], 10)]
    require(hosts, "invalid")
    http = boolean(value["http"])
    www = boolean(value["www"]) and not hosts[0].startswith("www.")
    routes = [dict(path=route_path(r["path"]), strip=boolean(r["strip"]), handler=handler_spec(r["handler"]))
              for r in bounded(value["routes"], 10)]
    require(len({r["path"] for r in routes}) == len(routes), "invalid")
    # Longer prefixes first, so a nested path wins over its parent.
    routes.sort(key=lambda r: (-len(r["path"]), r["path"]))
    tls = value["tls"]
    mode = tls["mode"]
    require(mode in ("auto", "internal", "email", "files"), "invalid")
    tls = dict(mode=mode, email=checked(tls["email"], EMAIL, 200) if mode == "email" else "",
               cert=checked(tls["cert"], FILE) if mode == "files" else "",
               key=checked(tls["key"], FILE) if mode == "files" else "")
    saved = {u["user"]: u["hash"] for u in (before["auth"]["users"] if before else [])}
    users = []
    for entry in bounded(value["auth"]["users"], 10):
        user = checked(entry["user"], USER)
        if entry.get("password"):
            require(hashing, "invalid")
            secret = hash_password(entry["password"])
        elif "hash" in entry:
            secret = checked(entry["hash"], BCRYPT.pattern, 60)
        else:
            require(user in saved, "password")
            secret = saved[user]
        users.append(dict(user=user, hash=secret))
    require(len({u["user"] for u in users}) == len(users), "invalid")
    auth = dict(users=users, paths=[route_path(p) for p in bounded(value["auth"]["paths"], 10)] if users else [])
    ip = value["ip"]
    require(ip["mode"] in ("off", "allow", "deny"), "invalid")
    ranges = []
    if ip["mode"] != "off":
        for entry in bounded(ip["ranges"], 32):
            try:
                ranges.append(str(ipaddress.ip_network(checked(entry, r"[0-9A-Fa-f.:/]{1,49}"), strict=False)))
            except ValueError:
                raise Error("invalid")
        require(ranges, "invalid")
    head = value["headers"]
    return dict(
        hosts=hosts, port=ranged(value["port"], 1, 65535), http=http, www=www,
        handler=handler, routes=routes, tls=tls, auth=auth, extra=extra,
        ip=dict(mode=ip["mode"], ranges=ranges),
        headers=dict(hsts=boolean(head["hsts"]), subdomains=boolean(head["subdomains"]) and head["hsts"],
                     hideServer=boolean(head["hideServer"]), security=boolean(head["security"]),
                     custom=header_list(head["custom"])),
        encode=boolean(value["encode"]), maxBody=ranged(value["maxBody"], 0, 10240))


def code(line):
    """The tokens of a line before its comment; None when a token could continue on the next line."""
    if "`" in line or "<<" in line or line.rstrip().endswith("\\") or len(re.findall(r'(?<!\\)"', line)) % 2:
        return None
    tokens = []
    for token in TOKEN.findall(line):
        if token.startswith("#"):
            break
        tokens.append(token)
    return tokens


def scan(lines):
    """Splits lines into top-level entries [start, end); a blank or comment line is an entry of its own."""
    entries, depth, start = [], 0, 0
    for index, line in enumerate(lines):
        tokens = code(line)
        if tokens is None:
            return None
        if depth == 0:
            start = index
        if tokens == ["}"]:
            depth -= 1
            if depth < 0:
                return None
        elif "{" in tokens or "}" in tokens:
            # Caddy opens a block only with a trailing brace and closes it on a line of its own.
            if tokens.count("{") != 1 or tokens[-1] != "{" or "}" in tokens:
                return None
            depth += 1
        if depth == 0:
            entries.append((start, index + 1))
    return entries if depth == 0 else None


def entry(lines, start=0, end=None):
    end = len(lines) if end is None else end
    tokens = [code(line) for line in lines[start:end]]
    return dict(lines=lines[start:end], head=tokens[0], norm=[" ".join(t) for t in tokens if t])


def body(item):
    inner = item["lines"][1:-1]
    return [entry(inner, a, b) for a, b in scan(inner)]


def meaning(item):
    """What an entry means: whitespace aside, and in any order inside a header or proxy block."""
    norm = item["norm"]
    if len(norm) > 2 and item["head"][0] in ("header", "reverse_proxy"):
        return (norm[0], *sorted(norm[1:-1]), norm[-1])
    return tuple(norm)


def quoted(token):
    return token[1:-1] if len(token) > 1 and token[0] == token[-1] == '"' else None


def address_of(tokens):
    hosts, kinds = [], set()
    for name in [part for token in tokens for part in token.split(",") if part]:
        found = re.fullmatch(r"(?:(https?)://)?(" + HOST + r")(?::([0-9]{1,5}))?", name)
        if not found:
            return None
        port = int(found[3]) if found[3] else 80 if found[1] == "http" else 443
        hosts.append(found[2])
        kinds.add((found[1] == "http" or port == 80 and not found[1], port))
    return (hosts, *kinds.pop()) if hosts and len(kinds) == 1 else None


def handler_of(items):
    items = [item for item in items if item["lines"][0].strip()]
    if not items or not all(item["head"] for item in items):
        return None
    parts = {item["head"][0]: item for item in items}
    if len(parts) != len(items):
        return None
    if set(parts) == {"reverse_proxy"}:
        item = parts["reverse_proxy"]
        found = [re.fullmatch(r"(?:(https?|h2c)://)?(" + UPSTREAM + r"):([0-9]{1,5})", t)
                 for t in item["head"][1:] if t != "{"]
        if not found or not all(found):
            return None
        value = dict(type="proxy", upstreams=[dict(scheme=m[1] or "http", host=m[2], port=int(m[3])) for m in found],
                     policy="round_robin", health="", interval=10, upstreamHost=False, insecure=False, headers=[])
        for tokens in filter(None, map(code, item["lines"][1:-1])):
            if tokens[0] in ("lb_policy", "health_uri") and len(tokens) == 2:
                value["policy" if tokens[0] == "lb_policy" else "health"] = tokens[1]
            elif tokens[0] == "health_interval" and len(tokens) == 2 and re.fullmatch(r"[0-9]{1,4}s", tokens[1]):
                value["interval"] = int(tokens[1][:-1])
            elif tokens == ["header_up", "Host", "{upstream_hostport}"]:
                value["upstreamHost"] = True
            elif tokens[0] == "header_up" and len(tokens) == 3 and quoted(tokens[2]) is not None:
                value["headers"].append(dict(name=tokens[1], value=quoted(tokens[2])))
            elif tokens == ["tls_insecure_skip_verify"]:
                value["insecure"] = True
            elif tokens not in (["transport", "http", "{"], ["}"]):
                return None
        return value
    if set(parts) in ({"root", "file_server"}, {"root", "file_server", "try_files"}):
        root = parts["root"]["head"]
        return len(root) == 3 and root[1] == "*" and dict(
            type="static", root=root[2], browse="browse" in parts["file_server"]["norm"], spa="try_files" in parts)
    head = items[0]["head"] if len(items) == 1 else [""]
    if head[0] == "redir" and len(head) == 3 and head[2].isdigit():
        keep = head[1].endswith("{uri}")
        return dict(type="redirect", to=head[1][:-5] if keep else head[1], code=int(head[2]), keepPath=keep)
    if head[0] == "respond" and head[-1].isdigit() and len(head) in (2, 3):
        body_ = quoted(head[1]) if len(head) == 3 else ""
        return body_ is not None and dict(type="respond", status=int(head[-1]), body=body_)
    return None


def handling_of(items, paths):
    """The handler and path rules of the entries that answer requests."""
    if not any(item["head"][:1] == ["handle"] for item in items):
        return handler_of(items), []
    fallback, routes = None, []
    for item in items:
        head = item["head"]
        inner = body(item) if head and head[-1] == "{" else []
        if head == ["handle", "{"] and fallback is None:
            fallback = handler_of(inner)
        elif len(head) == 3 and head[0] == "handle" and head[1] in paths:
            path = paths[head[1]]
            strip = bool(inner) and inner[0]["norm"] == ["uri strip_prefix " + path]
            routes.append(dict(path=path, strip=strip, handler=handler_of(inner[1:] if strip else inner)))
        else:
            return None, []
    return (fallback, routes) if fallback and all(r["handler"] for r in routes) else (None, [])


def simple(item):
    """The fields a single entry sets outside request handling."""
    head, norm = item["head"], item["norm"]
    if norm == ["encode zstd gzip"]:
        return dict(encode=True)
    found = len(norm) == 3 and norm[0] == "request_body {" and re.fullmatch(r"max_size ([0-9]{1,5})MB", norm[1])
    if found and norm[2] == "}":
        return dict(maxBody=int(found[1]))
    if head[:1] == ["tls"] and len(head) in (2, 3) and "{" not in head:
        mode = "files" if len(head) == 3 else "internal" if head[1] == "internal" else "email"
        return dict(tls=dict(mode=mode, email=head[1] if mode == "email" else "",
                             cert=head[1] if mode == "files" else "", key=head[2] if mode == "files" else ""))
    if head != ["header", "{"]:
        return None
    lines = norm[1:-1]
    value = dict(hsts=False, subdomains=False, hideServer=False, security=all(f in lines for f in SECURITY), custom=[])
    for tokens in filter(None, map(code, item["lines"][1:-1])):
        text = " ".join(tokens)
        if tokens == ["-Server"]:
            value["hideServer"] = True
        elif text in ('Strict-Transport-Security "max-age=31536000"',
                      'Strict-Transport-Security "max-age=31536000; includeSubDomains"'):
            value.update(hsts=True, subdomains="includeSubDomains" in text)
        elif not (value["security"] and text in SECURITY):
            if len(tokens) != 2 or quoted(tokens[1]) is None:
                return None
            value["custom"].append(dict(name=tokens[0], value=quoted(tokens[1])))
    return dict(headers=value)


def dedent(lines):
    margin = lines[0][:len(lines[0]) - len(lines[0].lstrip())]
    return [line[len(margin):] if line.startswith(margin) else line.lstrip() for line in lines]


def read_site(items, address, level):
    """The spec a site block's entries describe, and the field each entry belongs to.

    Level 0 reads everything the form writes; level 1 keeps request handling as written; level 2 only the address.
    Whatever is not read stays in `extra`. A reading counts only if the form would write the same entries back.
    """
    hosts, http, port = address
    spec = dict(hosts=hosts, port=port, http=http, www=False, handler=dict(type="raw"), routes=[],
                tls=dict(mode="auto", email="", cert="", key=""), auth=dict(users=[], paths=[]),
                ip=dict(mode="off", ranges=[]),
                headers=dict(hsts=False, subdomains=False, hideServer=False, security=False, custom=[]),
                encode=False, maxBody=0)
    slots, handling, paths = {}, [], {}
    for index, item in enumerate(items):
        head = item["head"]
        name = head[0] if head else "#"
        patch = level < 2 and name in ("encode", "request_body", "header", "tls") and simple(item)
        if patch and name not in slots.values():
            spec.update(patch)
            slots[index] = name
        elif level == 0 and name == "@dsh_blocked" and head[1:2] in (["not"], ["remote_ip"]):
            spec["ip"] = dict(mode="allow" if head[1] == "not" else "deny", ranges=head[3:] if head[1] == "not" else head[2:])
            slots[index] = "ip"
        elif level == 0 and name == "@dsh_auth" and head[1:2] == ["path"] and len(head) % 2 == 0:
            spec["auth"]["paths"] = head[2::2]
            slots[index] = "auth"
        elif level == 0 and re.fullmatch(r"@dsh_route_[0-9]{1,2}", name) and len(head) == 4 and head[1] == "path":
            paths[name] = head[2]
            slots[index] = "routes"
        elif level == 0 and name not in INERT and not name.startswith(("@", "#")):
            handling.append(index)
            slots[index] = "handling"
    if level == 0:
        answer = [items[i] for i in handling]
        if len(answer) == 1 and answer[0]["head"] == ["route", "{"]:
            inner = body(answer[0])
            if inner[:1] and inner[0]["norm"] == ["abort @dsh_blocked"]:
                inner = inner[1:]
            if inner[:1] and inner[0]["head"] in (["basic_auth", "{"], ["basic_auth", "@dsh_auth", "{"]):
                users = [t for t in map(code, inner[0]["lines"][1:-1]) if t]
                if not all(len(t) == 2 for t in users):
                    return None
                spec["auth"]["users"] = [dict(user=t[0], hash=t[1]) for t in users]
                inner = inner[1:]
            answer = inner
        handler, routes = handling_of(answer, paths)
        if not handler:
            return None
        spec.update(handler=handler, routes=routes)
    extra = [dedent(item["lines"]) for index, item in enumerate(items)
             if index not in slots and item["lines"][0].strip()]
    try:
        spec = normalize(spec, extra=extra)
    except (Error, KeyError, TypeError, ValueError):
        return None
    written = sorted(meaning(entry(unit)) for _, unit in units_for(spec))
    if written != sorted(meaning(items[index]) for index in slots):
        return None
    return spec, slots


def sites_in(source):
    """The main Caddyfile's lines and the site blocks in it that the form can read."""
    lines = source.split("\n")
    records = []
    for start, end in scan(lines) or []:
        head = code(lines[start])
        if len(head) < 2 or head[-1] != "{" or head[0].startswith(("(", "&(")):
            continue
        address = address_of(head[:-1])
        if not address:
            continue
        items = body(entry(lines, start, end))
        found = next(filter(None, (read_site(items, address, level) for level in range(3))), None)
        if found:
            records.append(dict(spec=found[0], slots=found[1], items=items, span=(start, end), www=None))
    # A www redirect the form writes is a block of its own, which belongs to the site it points to.
    for record in records:
        spec = record["spec"]
        if spec["hosts"][0].startswith("www."):
            continue
        expected = entry(www_lines(spec))["norm"]
        for other in records:
            if other["www"] is None and entry(lines, *other["span"])["norm"] == expected and not spec["www"]:
                spec["www"] = True
                record["www"] = other["span"]
                other["www"] = "owned"
    return lines, [record for record in records if record["www"] != "owned"]


def fixed(spec):
    """Whether entries the form cannot read answer requests, so its guards and path rules could not cover them."""
    return spec["handler"]["type"] == "raw" or any(directive(unit) not in INERT and not directive(unit).startswith(("@", "#"))
                                                   for unit in spec["extra"])


def directive(unit):
    return (code(unit[0]) or ["#"])[0]


def public(spec):
    if not spec:
        return spec
    return dict({k: v for k, v in spec.items() if k != "extra"},
                auth=dict(spec["auth"], users=[dict(user=u["user"]) for u in spec["auth"]["users"]]),
                kept=[directive(unit) for unit in spec["extra"] if directive(unit) != "#"], fixed=fixed(spec))


def addresses(spec):
    if not spec:
        return []
    return spec["hosts"] + (["www." + spec["hosts"][0]] if spec["www"] else [])


def handler_lines(value):
    kind = value["type"]
    if kind == "raw":
        return []
    if kind == "proxy":
        prefix = "" if value["upstreams"][0]["scheme"] == "http" else value["upstreams"][0]["scheme"] + "://"
        line = "reverse_proxy " + " ".join(prefix + u["host"] + ":" + str(u["port"]) for u in value["upstreams"])
        options = []
        if len(value["upstreams"]) > 1:
            options.append("lb_policy " + value["policy"])
        if value["health"]:
            options += ["health_uri " + value["health"], "health_interval " + str(value["interval"]) + "s"]
        if value["upstreamHost"]:
            options.append("header_up Host {upstream_hostport}")
        options += ['header_up %s "%s"' % (h["name"], h["value"]) for h in value["headers"]]
        if value["insecure"]:
            options += ["transport http {", "\ttls_insecure_skip_verify", "}"]
        return [line + " {"] + ["\t" + o for o in options] + ["}"] if options else [line]
    if kind == "static":
        lines = ["root * " + value["root"]]
        if value["spa"]:
            lines.append("try_files {path} /index.html")
        # Dotfiles such as .git and .env stay private.
        return lines + ["file_server {", "\thide .*"] + (["\tbrowse"] if value["browse"] else []) + ["}"]
    if kind == "redirect":
        return ["redir %s%s %d" % (value["to"], "{uri}" if value["keepPath"] else "", value["code"])]
    return ['respond "%s" %d' % (value["body"], value["status"]) if value["body"] else "respond %d" % value["status"]]


def units_for(spec):
    """The entries the form writes into a site block, each with the field it belongs to."""
    units = []
    if spec["encode"]:
        units.append(("encode", ["encode zstd gzip"]))
    if spec["maxBody"]:
        units.append(("request_body", ["request_body {", "\tmax_size %dMB" % spec["maxBody"], "}"]))
    head = spec["headers"]
    fields = []
    if head["hsts"] and not spec["http"]:
        fields.append('Strict-Transport-Security "max-age=31536000%s"'
                      % ("; includeSubDomains" if head["subdomains"] else ""))
    if head["security"]:
        fields += SECURITY
    if head["hideServer"]:
        fields.append("-Server")
    fields += ['%s "%s"' % (h["name"], h["value"]) for h in head["custom"]]
    if fields:
        units.append(("header", ["header {"] + ["\t" + f for f in fields] + ["}"]))
    tls = spec["tls"]
    if not spec["http"] and tls["mode"] != "auto":
        units.append(("tls", ["tls " + ("internal" if tls["mode"] == "internal" else tls["email"]
                                        if tls["mode"] == "email" else tls["cert"] + " " + tls["key"])]))
    guards = []
    if spec["ip"]["mode"] != "off":
        units.append(("ip", ["@dsh_blocked " + ("not " if spec["ip"]["mode"] == "allow" else "")
                             + "remote_ip " + " ".join(spec["ip"]["ranges"])]))
        guards.append("abort @dsh_blocked")
    users = spec["auth"]["users"]
    if users:
        matcher = ""
        if spec["auth"]["paths"]:
            units.append(("auth", ["@dsh_auth path " + " ".join(p + " " + p + "/*" for p in spec["auth"]["paths"])]))
            matcher = "@dsh_auth "
        guards += ["basic_auth " + matcher + "{"] + ["\t" + u["user"] + " " + u["hash"] for u in users] + ["}"]
    handling = []
    for index, route in enumerate(spec["routes"]):
        label = "@dsh_route_%d" % index
        units.append(("routes", ["%s path %s %s/*" % (label, route["path"], route["path"])]))
        inner = (["uri strip_prefix " + route["path"]] if route["strip"] else []) + handler_lines(route["handler"])
        handling += ["handle " + label + " {"] + ["\t" + line for line in inner] + ["}"]
    if spec["routes"]:
        handling += ["handle {"] + ["\t" + line for line in handler_lines(spec["handler"])] + ["}"]
    else:
        handling += handler_lines(spec["handler"])
    # Caddy sorts top-level directives by its own order, which runs redir and handle before abort and basic_auth.
    # A route block keeps the written order, so the checks run first.
    if guards:
        handling = ["route {"] + ["\t" + line for line in guards + handling] + ["}"]
    return units + [("handling", handling[a:b]) for a, b in scan(handling)]


def head_of(spec):
    scheme = "http://" if spec["http"] else ""
    suffix = "" if spec["port"] == (80 if spec["http"] else 443) else ":" + str(spec["port"])
    return ", ".join(scheme + h + suffix for h in spec["hosts"]) + " {"


def www_lines(spec):
    scheme = "http://" if spec["http"] else ""
    suffix = "" if spec["port"] == (80 if spec["http"] else 443) else ":" + str(spec["port"])
    return [scheme + "www." + spec["hosts"][0] + suffix + " {",
            "\tredir %s://%s%s{uri} 308" % ("http" if spec["http"] else "https", spec["hosts"][0], suffix), "}"]


def render(spec, kept=None):
    """A new site block; `kept` draws each entry the form cannot read, which by default stays as written."""
    lines = [head_of(spec)]
    for _, unit in units_for(spec):
        lines += ["\t" + line for line in unit]
    for unit in spec["extra"]:
        lines += ["\t" + line for line in (kept(unit) if kept else unit)]
    lines.append("}")
    return "\n".join(lines + (www_lines(spec) if spec["www"] else [])) + "\n"


def shown(spec, record=None):
    """The site's block with password hashes hidden, and only the name of each entry the form cannot read, since
    those may hold credentials. With the record it read from, the block keeps its layout as written."""
    if not record:
        return BCRYPT.sub("••••••", render(spec, lambda unit: [directive(unit) + " …"]))
    lines = record["lines"]
    start, end = record["span"]
    out = [lines[start]]
    for index, item in enumerate(record["items"]):
        first = item["lines"][0]
        if index in record["slots"] or not first.strip():
            out += item["lines"]
        else:
            out.append(first[:len(first) - len(first.lstrip())] + directive(item["lines"]) + " …")
    out.append(lines[end - 1])
    if record["www"]:
        out += lines[record["www"][0]:record["www"][1]]
    return BCRYPT.sub("••••••", "\n".join(out) + "\n")


def rewrite(record, spec):
    """The site's block with the entries of changed fields written anew; everything else stays as written."""
    before = record["spec"]
    items = record["items"]
    indent = next((i["lines"][0][:len(i["lines"][0]) - len(i["lines"][0].lstrip())]
                   for i in items if i["lines"][0].strip()), "\t") or "\t"

    def put(unit):
        return [indent * (len(line) - len(line.lstrip("\t")) + 1) + line.lstrip("\t") for line in unit]

    lines = record["lines"]
    start, end = record["span"]
    same = all(spec[k] == before[k] for k in ("hosts", "port", "http"))
    out = [lines[start] if same else head_of(spec)]
    fresh = units_for(spec)
    done = set()
    for index, item in enumerate(items):
        slot = record["slots"].get(index)
        if slot is None:
            out += item["lines"]
        elif slot not in done:
            done.add(slot)
            old = [items[i] for i in sorted(record["slots"]) if record["slots"][i] == slot]
            new = [unit for s, unit in fresh if s == slot]
            if sorted(map(meaning, old)) == sorted(meaning(entry(unit)) for unit in new):
                out += [line for i in old for line in i["lines"]]
            else:
                out += [line for unit in new for line in put(unit)]
    out += [line for s, unit in fresh if s not in done for line in put(unit)]
    return out + [lines[end - 1]]


def replace(record, spec):
    """The Caddyfile with the site's blocks rewritten for `spec`, or removed without one."""
    lines = list(record["lines"])
    start, end = record["span"]
    same = spec and all(spec[k] == record["spec"][k] for k in ("hosts", "port", "http"))
    main = rewrite(record, spec) if spec else []
    www = www_lines(spec) if spec and spec["www"] else []
    if record["www"]:
        kept = record["www"]
        edits = [(start, end, main), (kept[0], kept[1], lines[kept[0]:kept[1]] if www and same else www)]
    else:
        edits = [(start, end, main + www)]
    for a, b, new in sorted(edits, reverse=True):
        # A removed block takes the blank line that set it apart.
        if not new and a > 0 and lines[a - 1] == "" and (b == len(lines) or lines[b] == ""):
            a -= 1
        lines[a:b] = new
    return "\n".join(lines)


def expected_kind(value):
    return {"proxy": "proxy", "static": "file", "redirect": "redirect", "respond": "custom"}[value["type"]]


def served(sites, spec):
    for host in addresses(spec):
        matches = [site for site in sites if site["host"] == host]
        if len(matches) != 1 or matches[0]["https"] != spec["port"]:
            return False
        kind = ("redirect" if host not in spec["hosts"] else
                None if spec["routes"] or fixed(spec) else expected_kind(spec["handler"]))
        if kind and matches[0]["kind"] != kind:
            return False
    return True


def site_rules(source, sites):
    """The readable site of each address, when exactly one block in the main Caddyfile serves it as read."""
    lines, records = sites_in(source)
    found = {}
    for record in records:
        record["lines"] = lines
        for host in addresses(record["spec"]):
            found[host] = None if host in found else record
    return {host: record for host, record in found.items() if record and served(sites, record["spec"])}


def upstreams_of(spec):
    for value in [spec["handler"]] + [route["handler"] for route in spec["routes"]]:
        if value["type"] == "proxy":
            yield from value["upstreams"]


def loopback(host):
    return host in ("localhost", "0.0.0.0", "[::1]", "[::]") or host.startswith("127.")


def validate_spec(spec, before, sites):
    mine = set(addresses(before))
    names = addresses(spec)
    port = spec["port"]
    require(len(set(names)) == len(names), "duplicate")
    require(port not in (2019, 3080) and (spec["http"] or port != 80), "reserved")
    others = [site for site in sites if site["host"] not in mine]
    for site in others:
        require(site["host"] not in names, "duplicate")
        if site["host"].startswith("*.") and any(name.endswith(site["host"][1:]) for name in names):
            raise Error("duplicate")
        require(site["target"] != "127.0.0.1:" + str(port), "reserved")
    for upstream in upstreams_of(spec):
        if loopback(upstream["host"]):
            require(upstream["port"] not in (80, 443, 2019, 3080, port), "reserved")
            require(all(site["https"] != upstream["port"] for site in sites), "reserved")
    for value in [spec["handler"]] + [route["handler"] for route in spec["routes"]]:
        if value["type"] == "static":
            require(Path(value["root"]).is_dir(), "root")


def blocks(change):
    return {side: shown(change[side]) if change[side] else None for side in ("before", "after")}


def site_changes(source, live):
    # A form change belongs to its ordinary Caddyfile backup and expires with it.
    folder = backup_dir()
    for index, entry in enumerate(backups()[:20]):
        path = folder / (entry["id"] + ".bak")
        # Manual saves have no form record. A missing or corrupt record must not
        # disable other changes or make the Caddyfile read-only.
        with suppress(Error, OSError, ValueError, KeyError, TypeError):
            item = json.loads(read_source(path.with_suffix(".json")))
            change = {k: item[k] for k in ("kind", "host")}
            change.update({k: item[k] and normalize(item[k], extra=item[k]["extra"]) for k in ("before", "after")})
            draft = None
            if index == 0:
                previous = read_source(path)
                if item["hash"] == digest([previous, source, comparable(live)]):
                    draft = previous
            yield dict(entry, **change, blocks=blocks(change), undoable=draft is not None), draft


def plan_site(source, live, intent):
    kind = intent["kind"]
    if kind == "undo":
        last, draft = next(site_changes(source, live), (None, None))
        require(draft is not None and last["id"] == intent["id"], "stale")
        return draft, dict(kind=kind, host=last["host"], before=last["after"], after=last["before"])

    require(kind in ("add", "edit", "remove"), "invalid")
    sites = sites_of(live)
    record = before = None
    if kind != "add":
        require(isinstance(intent["host"], str), "invalid")
        record = site_rules(source, sites).get(intent["host"])
        require(record, "readonly")
        before = record["spec"]
    after = None if kind == "remove" else normalize(intent["spec"], before, hashing=True)
    if after:
        require(not before or after["hosts"][0] == before["hosts"][0], "invalid")
        # Guards and path rules wrap only the handling the form writes, so entries it cannot read would bypass them.
        require(not before or not fixed(before) or all(after[k] == before[k] for k in ("routes", "auth", "ip")),
                "invalid")
        validate_spec(after, before, sites)
    require(before != after, "invalid")
    if record:
        draft = replace(record, after)
    else:
        separator = "" if source.endswith("\n\n") else "\n" if source.endswith("\n") else "\n\n"
        draft = source + separator + render(after)
    return draft, dict(kind=kind, host=(after or before)["hosts"][0], before=before, after=after)
