import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';

import { apply } from '../dist/index.js';

const device = { id: 'ssh-test', address: 'demo@server:22' };
const headers = { 'content-type': 'application/json', 'x-dsh-caddy': '1' };

function preview(task) {
  const change = ['config', 'restore'].includes(task.intent.kind)
    ? { changed: true, source: 'after' }
    : { kind: task.intent.kind };
  return { revision: 'version', change };
}

// A host with a fake Multi Server that records the task and the script of every run.
function host(reply = (task) => (task.action === 'preview' ? preview(task) : { ok: true })) {
  let route, connect, dispose;
  const tasks = [];
  const scripts = [];
  const devices = [device];
  const multiServer = {
    list: () => devices,
    async exec(id, command, signal, input) {
      // Multi Server rejects devices it does not know.
      if (!devices.some((d) => d.id === id)) throw Object.assign(new Error('missing'), { code: 'missing' });
      assert.equal(command, 'python3 -I -B -');
      signal.throwIfAborted();
      const task = JSON.parse(inflateSync(Buffer.from(/b64decode\('([^']+)'\)/.exec(input)[1], 'base64')));
      tasks.push(task);
      scripts.push(input);
      const result = await reply(task);
      return 'stdout' in result ? result : { stdout: JSON.stringify(result), exitCode: 0, truncated: false };
    },
  };
  apply({
    connection: { fetch: { register: (value) => (route = value) } },
    inject(keys, register) {
      assert.deepEqual(keys, ['dshMultiServer']);
      connect = () => register({ dshMultiServer: multiServer, effect: (fn) => (dispose = fn()) });
    },
  });
  async function call(body, requestHeaders = headers) {
    const response = await route.fetch(
      new Request('http://localhost' + route.path, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(body),
      }),
    );
    if (response.status === 415) return 415;
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return response.json();
  }
  return { route, call, tasks, scripts, devices, connect: () => connect(), disconnect: () => dispose() };
}

test('the route only accepts JSON posts that carry the plugin header', async () => {
  const h = host();
  h.connect();
  assert.equal(h.route.path, '/api/dsh-caddy-server');
  assert.deepEqual(h.route.methods, ['POST']);
  const read = { action: 'read', id: device.id, section: 'sites' };
  assert.equal(await h.call(read, {}), 415);
  assert.equal(await h.call(read, { 'x-dsh-caddy': '1', 'content-type': 'text/plain' }), 415);
  assert.deepEqual(h.tasks, []);
  assert.equal((await h.call({ ...read, action: 'exec' })).error, 'invalid');
});

test('device list follows the provider', async () => {
  const h = host();
  const list = () => h.call({ action: 'devices' });
  const read = { action: 'read', section: 'sites', id: device.id };
  assert.deepEqual(await list(), { devices: [] });
  assert.equal((await h.call(read)).error, 'missing');
  h.connect();
  assert.deepEqual(await list(), { devices: [device] });
  assert.deepEqual(await h.call({ ...read, command: 'ignored' }), { ok: true });
  assert.deepEqual(h.tasks, [{ action: 'read', section: 'sites' }]);
  h.devices.pop();
  assert.equal((await h.call(read)).error, 'missing');
  h.devices.push(device);
  h.disconnect();
  assert.deepEqual(await list(), { devices: [] });
});

test('start passes only the action to the selected server and requires the plugin header', async () => {
  const h = host();
  const start = { id: device.id, action: 'start', command: 'untrusted', unit: 'other.service' };
  assert.equal((await h.call(start)).error, 'missing');
  h.connect();
  assert.equal(await h.call(start, {}), 415);
  assert.equal((await h.call({ ...start, id: 'unknown' })).error, 'missing');
  assert.deepEqual(await h.call(start), { ok: true });
  assert.deepEqual(h.tasks, [{ action: 'start' }]);
  assert.match(h.scripts[0], /def change_config\(/);
  assert.doesNotMatch(h.scripts[0], /def install_caddy\(/);
});

test('installation runs once on the chosen SSH server and reports its result on refresh', async () => {
  const { promise, resolve } = Promise.withResolvers();
  const h = host((task) => (task.action === 'install' ? promise : { ok: true }));
  const install = { action: 'install', id: device.id, url: 'untrusted', args: ['--local'], script: 'untrusted' };
  const read = { action: 'read', id: device.id, section: 'sites' };
  assert.equal((await h.call(install)).error, 'missing');
  h.connect();
  assert.equal(await h.call(install, {}), 415);
  assert.equal((await h.call({ ...install, id: 'local' })).error, 'missing');
  assert.deepEqual(await h.call(install), { state: 'running' });
  assert.equal((await h.call(install)).error, 'busy');
  assert.equal((await h.call({ action: 'start', id: device.id })).error, 'busy');
  assert.deepEqual(h.tasks, [{ action: 'install' }]);
  assert.match(h.scripts[0], /def fetch_oneclick\(/);
  assert.doesNotMatch(h.scripts[0], /def change_config\(/);
  assert.deepEqual((await h.call(read)).installation, { state: 'running' });
  resolve({ ok: true });
  await new Promise(setImmediate);
  assert.deepEqual((await h.call(read)).installation, { state: 'done' });
  h.disconnect();
  h.connect();
  assert.equal((await h.call(read)).installation, undefined);
});

test('an installation error is reported without forwarding command output and allows retry', async () => {
  const h = host((task) =>
    task.action === 'install'
      ? { stdout: '{"error":"oneclickIntegrity","detail":"private"}', exitCode: 0, truncated: false }
      : { ok: true },
  );
  h.connect();
  const command = { action: 'install', id: device.id };
  await h.call(command);
  await new Promise(setImmediate);
  const snapshot = await h.call({ action: 'read', id: device.id, section: 'sites' });
  assert.deepEqual(snapshot.installation, { state: 'failed', error: 'oneclickIntegrity' });
  assert.deepEqual(await h.call(command), { state: 'running' });
});

test('target failures map to error codes without their output', async () => {
  const replies = [
    { stdout: 'Traceback: secret', exitCode: 1, truncated: false },
    { stdout: '', exitCode: 127, truncated: false },
    { stdout: '{}', exitCode: 0, truncated: true },
    { stdout: 'not json', exitCode: 0, truncated: false },
  ];
  const h = host(() => replies.shift());
  h.connect();
  const read = { action: 'read', id: device.id, section: 'sites' };
  for (const code of ['unavailable', 'python', 'limit', 'unavailable']) {
    assert.deepEqual(await h.call(read), { error: code });
  }
});

test('Caddyfile previews and restores use a single-use draft on the chosen device', async () => {
  const h = host();
  h.connect();
  const { id } = device;
  const revision = 'a'.repeat(64);
  const config = { kind: 'config', revision, source: '# 你好\n'.repeat(6000) };
  const restore = { kind: 'restore', revision, id: 'b'.repeat(32) };
  await h.call({ action: 'file', id, path: '/ignored' });
  assert.deepEqual(h.tasks, [{ action: 'file' }]);
  for (const intent of [config, restore]) {
    const { token, changed, source } = await h.call({ action: 'preview', id, intent: { ...intent, path: '/ignored' } });
    assert.ok(token && changed && source);
    const confirm = { action: 'apply', id, token };
    assert.equal((await h.call({ ...confirm, id: 'local' })).error, 'stale');
    assert.deepEqual(await h.call({ ...confirm, intent: { source: 'replaced' } }), { ok: true });
    assert.deepEqual(h.tasks.at(-1), { action: 'apply', revision: 'version', intent });
    assert.equal((await h.call(confirm)).error, 'stale');
  }
});

const spec = {
  hosts: ['app.example.com'],
  port: 8443,
  http: false,
  www: false,
  handler: {
    type: 'proxy',
    upstreams: [{ scheme: 'http', host: '127.0.0.1', port: 3000 }],
    policy: 'round_robin',
    health: '',
    interval: 10,
    upstreamHost: false,
    insecure: false,
    headers: [],
  },
  routes: [{ path: '/docs', strip: true, handler: { type: 'static', root: '/srv/docs', browse: false, spa: true } }],
  tls: { mode: 'auto', email: '', cert: '', key: '' },
  auth: { users: [{ user: 'admin', password: 'secret' }, { user: 'ops' }], paths: [] },
  ip: { mode: 'off', ranges: [] },
  headers: { hsts: false, subdomains: false, hideServer: false, security: false, custom: [] },
  encode: true,
  maxBody: 0,
};

test('preview binds the device and exact changes to a single confirmation', async () => {
  const h = host();
  h.connect();
  const { id } = device;
  const intent = { kind: 'add', spec };
  const extra = {
    ...spec,
    extra: true,
    handler: { ...spec.handler, extra: true },
    auth: { ...spec.auth, users: [{ user: 'admin', password: 'secret', hash: 'forged' }, { user: 'ops' }] },
  };
  const { token, kind } = await h.call({ action: 'preview', id, intent: { ...intent, spec: extra } });
  assert.equal(kind, 'add');
  assert.deepEqual(h.tasks.at(-1).intent, intent);
  const confirm = { id, action: 'apply', token };
  assert.equal((await h.call({ ...confirm, id: 'local' })).error, 'stale');
  assert.deepEqual(await h.call({ ...confirm, intent: { kind: 'remove' } }), { ok: true });
  assert.equal((await h.call(confirm)).error, 'stale');
  assert.deepEqual(h.tasks.at(-1), { action: 'apply', revision: 'version', intent });
});

test('apply replays the hashed intent from the target, so the password is not kept for confirmation', async () => {
  const hashed = { ...spec, auth: { users: [{ user: 'admin', hash: '$2a$14$' + 'x'.repeat(53) }], paths: [] } };
  const h = host((task) =>
    task.action === 'preview'
      ? {
          revision: 'version',
          change: { kind: 'edit' },
          intent: { kind: 'edit', host: 'app.example.com', spec: hashed },
        }
      : { ok: true },
  );
  h.connect();
  const intent = { kind: 'edit', host: 'app.example.com', spec };
  const preview = await h.call({ action: 'preview', id: device.id, intent });
  assert.equal(preview.intent, undefined);
  assert.ok(!JSON.stringify(preview).includes('$2a$'));
  await h.call({ action: 'apply', id: device.id, token: preview.token });
  assert.deepEqual(h.tasks.at(-1).intent.spec, hashed);
  assert.ok(!JSON.stringify(h.tasks.at(-1)).includes('secret'));
});

test('a site handled by kept directives passes on only its type, and read-only fields are dropped', async () => {
  const h = host();
  h.connect();
  const sent = { ...spec, handler: { type: 'raw', lines: ['php_fastcgi x'] }, kept: ['php_fastcgi'], fixed: false };
  await h.call({ action: 'preview', id: device.id, intent: { kind: 'edit', host: 'app.example.com', spec: sent } });
  assert.deepEqual(h.tasks.at(-1).intent.spec, { ...spec, handler: { type: 'raw' } });
});
