import assert from 'node:assert/strict';
import test from 'node:test';

import { device, host } from './host.mjs';

const revision = 'a'.repeat(64);
const source = 'app.test {\n  reverse_proxy localhost:8080\n  # private\n}\n';
const edit = { action: 'edit', revision, oldText: 'localhost:8080', newText: 'localhost:9000' };

function fixture() {
  const file = { source, revision, reason: null, backups: [{ id: 'private' }] };
  const draft = { revision: 'validated', error: undefined };
  const snapshot = {
    state: 'running',
    version: 'v2.10.0',
    writable: true,
    fileReason: null,
    sites: [{ host: 'app.test', https: 443, certificate: { issuer: 'CA', expires: 2000000000 }, config: 'private' }],
    logs: [{ time: 123, host: 'app.test', code: 'error', status: 502, reason: 'connection refused', uri: 'private' }],
  };
  const h = host((task) => {
    if (task.action === 'file') return file;
    if (task.action === 'preview') return { ...draft, change: { changed: true, source: task.intent.source } };
    if (task.action === 'apply') return { ok: true };
    return snapshot;
  });
  h.connect();
  async function prepare(args, { user = 'Alice', prior = 'allow' } = {}) {
    const input = Object.freeze({ server: device.id, ...args });
    const exec = { name: 'caddy', arguments: input, signal: AbortSignal.timeout(4000), agent: { id: user } };
    const decision = await h.guard(exec, async () => ({ kind: prior }));
    const execute = async () => JSON.parse(await h.tool.execute(input, exec));
    return { decision, execute };
  }
  async function read() {
    const { decision, execute } = await prepare({ action: 'read' });
    assert.equal(decision.kind, 'ask');
    assert.ok(decision.displayReason.zh.includes(device.address));
    return execute();
  }
  return { ...h, prepare, read, file, draft };
}

test('Caddy diagnostics return only the requested public fields', async () => {
  const h = fixture();
  for (const [query, expected] of [
    [{ action: 'status' }, { state: 'running', version: 'v2.10.0', writable: true, fileReason: null }],
    [
      { action: 'certificates', host: 'app.test' },
      [{ host: 'app.test', port: 443, issuer: 'CA', expires: 2000000000 }],
    ],
    [
      { action: 'logs', host: 'app.test' },
      [{ time: 123, host: 'app.test', code: 'error', status: 502, reason: 'connection refused' }],
    ],
  ]) {
    const call = await h.prepare(query);
    assert.equal(call.decision.kind, 'allow');
    assert.deepEqual(await call.execute(), expected);
    assert.equal(h.tasks.at(-1).host, query.host);
  }
  assert.ok(h.tasks.every((task) => task.action === 'read'));
});

test('reading a Caddyfile requires approval and scopes editing to the conversation', async () => {
  const h = fixture();
  for (const prior of ['deny', 'cancel']) {
    const call = await h.prepare({ action: 'read' }, { prior });
    assert.equal(call.decision.kind, prior);
    assert.ok((await call.execute()).error);
  }
  assert.equal((await h.prepare(edit)).decision.kind, 'deny');
  assert.deepEqual(h.tasks, []);
  const read = await h.prepare({ action: 'read' });
  assert.equal(read.decision.kind, 'ask');
  assert.match(read.decision.displayReason.zh, /密钥/);
  assert.deepEqual(h.tasks, []);
  assert.deepEqual(await read.execute(), { source, revision, reason: null });
  assert.equal((await h.prepare(edit, { user: 'Bob' })).decision.kind, 'deny');
  assert.deepEqual(h.tasks, [{ action: 'file' }]);
});

test('an edit shows the exact change and applies the validated draft once', async () => {
  const h = fixture();
  await h.read();
  const call = await h.prepare(edit);
  assert.equal(call.decision.kind, 'ask');
  assert.ok(!call.decision.reason.includes(edit.newText));
  for (const prompt of Object.values(call.decision.displayReason)) {
    for (const text of [device.address, edit.oldText, edit.newText]) assert.ok(prompt.includes(text));
    assert.ok(!prompt.includes('private'));
  }
  const intent = { kind: 'config', revision, source: source.replace(edit.oldText, edit.newText) };
  assert.deepEqual(h.tasks.at(-1), { action: 'preview', intent });
  assert.ok(!h.tasks.some((t) => t.action === 'apply'));
  assert.deepEqual(await call.execute(), { ok: true });
  assert.deepEqual(h.tasks.at(-1), { action: 'apply', revision: 'validated', intent });
  assert.ok((await call.execute()).error);
  assert.equal(h.tasks.filter((t) => t.action === 'apply').length, 1);
});

test('malformed requests and ambiguous or stale replacements cannot reach apply', async () => {
  const h = fixture();
  await h.read();
  for (const input of [
    { action: 'anything' },
    { action: 'status', path: '/tmp/config' },
    { action: 'logs', host: 'a\nb' },
    { action: 'read', server: 'unknown' },
    { ...edit, oldText: '' },
    { ...edit, oldText: 'app.testx' },
    { ...edit, oldText: ' ' },
    { ...edit, newText: edit.oldText },
    { ...edit, revision: 'x' },
    { ...edit, id: 'different' },
  ]) {
    const call = await h.prepare(input);
    assert.equal(call.decision.kind, 'deny', JSON.stringify(input));
    assert.ok((await call.execute()).error);
  }
  h.file.revision = 'b'.repeat(64);
  const stale = await h.prepare(edit);
  assert.equal(stale.decision.kind, 'deny');
  assert.match(stale.decision.reason, /stale/);
  assert.ok(h.tasks.every((t) => t.action === 'file'));
});

test('validation errors return a line number without configuration or diagnostics', async () => {
  const h = fixture();
  await h.read();
  h.draft.error = 'validation:3';
  const failure = await h.prepare(edit);
  assert.equal(failure.decision.kind, 'deny');
  assert.match(failure.decision.reason, /validation:3/);
  h.draft.error = 'private';
  const other = await h.prepare(edit);
  assert.equal(other.decision.kind, 'deny');
  assert.ok(!JSON.stringify(other.decision).includes('private'));
  assert.ok(!h.tasks.some((t) => t.action === 'apply'));
});

test('a provider change invalidates pending edits', async () => {
  const h = fixture();
  await h.read();
  const call = await h.prepare(edit);
  assert.equal(call.decision.kind, 'ask');
  h.disconnect();
  h.connect();
  assert.ok((await call.execute()).error);
  assert.ok(!h.tasks.some((t) => t.action === 'apply'));
});

test('reading requires the approved device and a writable revision is required for editing', async () => {
  const h = fixture();
  const pending = await h.prepare({ action: 'read' });
  h.devices[0] = { ...device, address: 'different.test' };
  assert.match((await pending.execute()).error, /stale/);
  assert.deepEqual(h.tasks, []);
  h.devices[0] = device;
  h.file.reason = 'drift';
  assert.equal((await h.read()).reason, 'drift');
  const call = await h.prepare(edit);
  assert.equal(call.decision.kind, 'deny');
  assert.equal(call.decision.reason, 'drift');
  assert.ok(h.tasks.every((task) => task.action === 'file'));
});
