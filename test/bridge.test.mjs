import assert from 'node:assert/strict';
import test from 'node:test';

import { apply } from '../dist/index.js';

const device = { id: 'ssh-test', address: 'demo@server:22' };
const headers = { 'content-type': 'application/json', 'x-dsh-caddy': '1' };

function host() {
  let route, connect, dispose;
  const calls = [];
  const devices = [device];
  const bridge = {
    list: () => devices,
    async exec(id, command, signal, input) {
      assert.equal(id, device.id);
      assert.equal(command, 'python3 -I -B -');
      signal.throwIfAborted();
      const payload = JSON.parse(Buffer.from(input.match(/fromhex\('([a-f0-9]+)'\)/)[1], 'hex'));
      calls.push(payload);
      const reply = payload.action === 'preview' ? { revision: 'version', change: { kind: 'add' } } : { ok: true };
      return { stdout: JSON.stringify(reply), exitCode: 0, truncated: false };
    },
  };
  apply({
    connection: { fetch: { register: (value) => (route = value) } },
    inject(keys, register) {
      assert.deepEqual(keys, ['dshMultiServer']);
      connect = () => register({ dshMultiServer: bridge, effect: (fn) => (dispose = fn()) });
    },
  });

  async function call(body, requestHeaders = headers) {
    const request = new Request('http://localhost' + route.path, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(body),
    });
    const response = await route.fetch(request);
    return response.status === 415 ? 415 : response.json();
  }

  return { calls, call, devices, connect, disconnect: () => dispose() };
}

test('device list follows the provider and never falls back to the local device', async () => {
  const h = host();
  const list = () => h.call({ action: 'devices' });
  assert.deepEqual(await list(), { devices: [] });
  h.connect();
  assert.deepEqual(await list(), { devices: [device] });
  const read = { action: 'read', section: 'sites', id: device.id };
  assert.equal(await h.call(read, {}), 415);
  assert.equal((await h.call({ ...read, action: 'exec' })).error, 'invalid');
  assert.deepEqual(await h.call({ ...read, command: 'ignored' }), { ok: true });
  assert.deepEqual(h.calls, [{ action: 'read', section: 'sites' }]);
  h.devices.pop();
  assert.equal((await h.call(read)).error, 'missing');
  h.devices.push(device);
  h.disconnect();
  assert.deepEqual(await list(), { devices: [] });
});

test('preview binds the device and exact changes to a single confirmation', async () => {
  const h = host();
  h.connect();
  const { id } = device;
  const rule = { host: 'app.example.com', https: 8443, port: 3000 };
  const intent = { kind: 'add', rule };
  const preview = { action: 'preview', id, intent };
  for (const bad of [{ host: 'bad.\nexample.com' }, { port: 65536 }, { https: 3000 }]) {
    assert.equal((await h.call({ ...preview, intent: { ...intent, rule: { ...rule, ...bad } } })).error, 'invalid');
  }
  assert.equal(h.calls.length, 0);
  const { token } = await h.call(preview);
  const confirm = { id, action: 'apply', token };
  assert.equal((await h.call({ ...confirm, id: 'local' })).error, 'stale');
  assert.deepEqual(await h.call({ ...confirm, intent: { kind: 'remove' } }), { ok: true });
  assert.equal((await h.call(confirm)).error, 'stale');
  assert.deepEqual(h.calls.at(-1), { action: 'apply', revision: 'version', intent });
});
