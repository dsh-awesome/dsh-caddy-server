import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = ['probe', 'manage']
  .map((file) => readFileSync(new URL('../src/server/' + file + '.py', import.meta.url), 'utf8'))
  .join('\n');

function check(script) {
  execFileSync('python3', ['-I', '-B', '-'], { input: source + '\n' + script });
}

test('DSH proxy chains show the actual backend and logs omit request details', () =>
  check(String.raw`
host = "dsh.example.com"

def proxy(destination):
    return {"handler": "reverse_proxy", "upstreams": [{"dial": destination}]}

backend = [proxy("unix//run/dsh-web/entry.sock"), proxy("127.0.0.1:3081")]
subroute = {"handler": "subroute", "routes": [{"handle": backend}]}
route = {"match": [{"host": [host]}], "handle": [proxy("127.0.0.1:4180"), subroute]}
server = {"listen": [":3080"], "routes": [route]}
assert sites_of({"apps": {"http": {"servers": {"a": server}}}}) == [
    dict(host=host, https=3080, kind="dsh", target="127.0.0.1:3081")]

request = dict(host=host, uri="/?private", headers={"Cookie": "private"})
command = lambda *a, **k: json.dumps(dict(ts=42, level="error", msg="private", request=request, status=502))
assert recent("caddy") == [dict(host=host, time=42, code="error", status=502)]
`));

test('unauthorized changes are blocked and failed updates restore the original files', () =>
  check(String.raw`
from unittest import TestCase
testcase = TestCase()

with tempfile.TemporaryDirectory() as tmp:
    base = Path(tmp)
    path = base / "Caddyfile"
    folder = base / "dsh-caddy-server"
    folder.mkdir()
    path.write_text("import " + str(folder / "*.caddy") + "\n")
    policy = dict(domains=["app.example.com"], ports=[3000, 3001, 2019], https=[443])
    (folder / "access.json").write_text(json.dumps(policy))
    before = dict(host="app.example.com", port=3000, https=443)
    after = dict(before, port=3001)
    target = Store(path).path(before["host"])
    target.write_text(render(before))
    old = {"apps": {}}

    def runtime():
        return old

    def adapt(path):
        return old if target.read_text() == render(before) else {"apps": {"http": {}}}

    def command(binary, action, *args, **kwargs):
        if binary == "caddy" and action == fail and target.read_text() != render(before):
            return None
        return ""

    store = Store(path)
    store.prepare()
    store.sites = [dict(host=before["host"], kind="proxy", target="127.0.0.1:3000", https=443)]
    with testcase.assertRaisesRegex(Error, "reserved"):
        store.validate_rule(dict(after, port=2019))
    with testcase.assertRaisesRegex(Error, "policy"):
        store.validate_rule(dict(after, host="other.example.com"))
    change = store.plan({"kind": "edit", "rule": after})
    for fail, code in (("validate", "validation"), ("reload", "reload")):
        with testcase.assertRaisesRegex(Error, code):
            store.commit(change)
        assert target.read_text() == render(before)
        assert not store.journal.exists()
    assert path.read_text() == store.source
`));
