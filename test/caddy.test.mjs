import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = ['probe', 'manage', 'caddyfile', 'install']
  .map((file) => readFileSync(new URL('../src/server/' + file + '.py', import.meta.url), 'utf8'))
  .join('\n');

function check(script) {
  execFileSync('python3', ['-I', '-B', '-'], { input: source + '\n' + script });
}

test('the target checks eligibility and verifies oneclick before installing only Caddy', () =>
  check(readFileSync(new URL('install.py', import.meta.url), 'utf8')));

test('only a stopped service can start, with the original configuration validated and locked', () =>
  check(readFileSync(new URL('start.py', import.meta.url), 'utf8')));

test('system Caddy exposes the oneclick backend and logs omit request details', () =>
  check(String.raw`
host = "dsh.example.com"

def proxy(destination):
    return {"handler": "reverse_proxy", "upstreams": [{"dial": destination}]}

backend = [proxy("127.0.0.1:3080")]
subroute = {"handler": "subroute", "routes": [{"handle": backend}]}
route = {"match": [{"host": [host]}], "handle": [subroute]}
server = {"listen": [":443"], "routes": [route]}
assert sites_of({"apps": {"http": {"servers": {"a": server}}}}) == [
    dict(host=host, https=443, kind="dsh", target="127.0.0.1:3080")]

request = dict(host=host, uri="/?private", headers={"Cookie": "private"})
def command(*args, **kwargs):
    assert args[:3] == ("journalctl", "-u", "caddy")
    return json.dumps(dict(ts=42, level="error", msg="private", request=request, status=502))
assert recent() == [dict(host=host, time=42, code="error", status=502)]
`));

test('domain filters apply before log and certificate limits and diagnostics omit private data', () =>
  check(String.raw`
domain = "app.example.org"
rows = [dict(ts=1, level="error", request=dict(host=domain.upper()+":443", uri="/?private"),
             error="dial backend: connection refused: private", status=502)]
rows.extend(dict(ts=ts, request=dict(host="other.test")) for ts in range(2, 56))
def command(*args, **kwargs):
    if args[0] == "journalctl":
        return "\n".join(map(json.dumps, rows))
    if args[0] == "caddy":
        return "v2.10.0"
assert len(recent()) == 25
assert snapshot("logs", domain, True) == {"logs": [dict(time=1, host=domain.upper()+":443", code="error",
                                                        status=502, reason="connection refused")]}
runtime = lambda: {"apps": {}}
sites_of = lambda _: [dict(host=f"host{i}.test", https=443) for i in range(49)] + [
    dict(host=domain, https=443, target="private"), dict(host=domain, https=80)]
write_blocker = lambda _: None
def certificate(site):
    assert site["host"] == domain
    site["certificate"] = dict(issuer="CA", expires=9876)
assert snapshot("certificates", domain, True) == {"sites": [dict(host=domain, https=443,
                                                             certificate=dict(issuer="CA", expires=9876))]}
assert snapshot("status", None, True) == dict(state="running", version="v2.10.0", writable=True, fileReason=None)
`));

test('one parser reads every site block, keeping what the form cannot edit as written', () =>
  check(readFileSync(new URL('parser.py', import.meta.url), 'utf8')));

test('site forms edit the main Caddyfile with its validation, backup and rollback', () =>
  check(readFileSync(new URL('sites.py', import.meta.url), 'utf8')));

test('Caddyfile checks revisions, protects the login route and restores a failed reload', () =>
  check(readFileSync(new URL('caddyfile.py', import.meta.url), 'utf8')));

if (process.env.DSH_TEST_CADDY === '1') {
  test('isolated Caddy serves the saved response, then the previous one after rollback', () =>
    check(readFileSync(new URL('integration.py', import.meta.url), 'utf8')));
}
