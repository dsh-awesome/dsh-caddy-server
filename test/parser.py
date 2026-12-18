H = "$2a$14$" + "a" * 53


def proxy(*ports, **fields):
    value = dict(type="proxy", upstreams=[dict(scheme="http", host="127.0.0.1", port=p) for p in ports],
                 policy="round_robin", health="", interval=10, upstreamHost=False, insecure=False, headers=[])
    value.update(fields)
    return value


def site(**fields):
    spec = dict(hosts=["app.example.com"], port=443, http=False, www=False, handler=proxy(3000), routes=[],
                tls=dict(mode="auto", email="", cert="", key=""), auth=dict(users=[], paths=[]),
                ip=dict(mode="off", ranges=[]),
                headers=dict(hsts=False, subdomains=False, hideServer=False, security=False, custom=[]),
                encode=True, maxBody=0)
    spec.update(fields)
    return normalize(spec, extra=[])


def read(text):
    lines, records = sites_in(text)
    return [dict(record, lines=lines) for record in records]


# Whatever the form writes reads back as the same spec, and writing it again changes nothing.
for spec in [
    site(),
    site(hosts=["a.example.com", "b.example.com"], port=8443, www=True),
    site(handler=proxy(3001, 3002, policy="least_conn", health="/up", interval=5, upstreamHost=True,
                       headers=[dict(name="X-Site", value="a b")]),
         routes=[dict(path="/api", strip=True, handler=proxy(9000)),
                 dict(path="/blog", strip=False,
                      handler=dict(type="redirect", to="https://blog.example.com", code=301, keepPath=True))],
         auth=dict(users=[dict(user="admin", hash=H)], paths=["/admin"]), ip=dict(mode="deny", ranges=["10.0.0.0/8"]),
         headers=dict(hsts=True, subdomains=True, hideServer=True, security=True,
                      custom=[dict(name="X-Robots-Tag", value="noindex")]),
         encode=False, maxBody=20),
    site(http=True, port=80, www=True, handler=dict(type="static", root="/srv/docs", browse=True, spa=True)),
    site(handler=dict(type="respond", status=200, body="OK"), tls=dict(mode="internal", email="", cert="", key=""),
         auth=dict(users=[dict(user="ops", hash=H)], paths=[]), ip=dict(mode="allow", ranges=["10.0.0.1/32"])),
    site(handler=dict(type="redirect", to="https://new.example.com/a", code=308, keepPath=False),
         tls=dict(mode="files", email="", cert="/certs/a.pem", key="/certs/a.key")),
    site(handler=proxy(443, upstreams=[dict(scheme="https", host="10.0.0.2", port=443)], insecure=True),
         tls=dict(mode="email", email="ops@example.com", cert="", key="")),
]:
    text = "{\n\temail ops@example.com\n}\n\n" + render(spec)
    [record] = read(text)
    assert record["spec"] == spec, (text, record["spec"])
    assert replace(record, spec) == text

# A hand-written block keeps its layout, comments and the directives the form cannot edit, in place.
hand = """example.com {
    # front door
    log

    reverse_proxy localhost:8080
    header X-Hand "kept"
}
"""
[record] = read(hand)
spec = record["spec"]
assert spec["handler"]["upstreams"] == [dict(scheme="http", host="localhost", port=8080)] and not spec["encode"]
assert public(spec)["kept"] == ["log", "header"] and not fixed(spec)
edited = normalize(dict(public(spec), handler=proxy(9000), encode=True), spec, hashing=True)
assert replace(record, edited) == hand.replace("localhost:8080", "127.0.0.1:9000").replace(
    '"kept"\n}', '"kept"\n    encode zstd gzip\n}')
assert replace(record, None) == ""
assert "kept" not in shown(spec) and "header …" in shown(spec)
assert shown(spec, record) == """example.com {
    # …
    log …

    reverse_proxy localhost:8080
    header …
}
"""

# Handling the form cannot read stays as written, and with it the guards and path rules that would wrap it.
[record] = read("example.com {\n\treverse_proxy localhost:8080 {\n\t\tflush_interval -1\n\t}\n\tencode zstd gzip\n}\n")
assert record["spec"]["handler"] == dict(type="raw") and record["spec"]["encode"] and fixed(record["spec"])
assert public(record["spec"])["kept"] == ["reverse_proxy"]

# Only the www redirect the form writes belongs to a site; any other is a site of its own.
own, other, alone = read("a.example.com {\n\trespond 200\n}\nwww.a.example.com {\n\tredir https://a.example.com{uri} 308\n}\n"
                         "b.example.com {\n\trespond 200\n}\nwww.b.example.com {\n\tredir https://b.example.com{uri} 301\n}\n")
assert own["spec"]["www"] and not other["spec"]["www"] and alone["spec"]["hosts"] == ["www.b.example.com"]

# Blocks the parser cannot be sure about are left alone.
for text in ["*.example.com {\n\trespond 200\n}\n", "127.0.0.1 {\n\trespond 200\n}\n",
             "a.example.com, http://b.example.com {\n\trespond 200\n}\n", "(snippet) {\n\trespond 200\n}\n",
             'a.example.com {\n\trespond "a\nb" 200\n}\n', "a.example.com {\n\trespond <<EOF\n\tx\n\tEOF 200\n}\n",
             "a.example.com {\n\trespond 200 }\n}\n", "a.example.com {\n\trespond 200\n"]:
    assert read(text) == [], text
