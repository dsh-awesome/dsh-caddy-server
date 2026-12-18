import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';

import { apply } from '../dist/index.js';

export const device = { id: 'ssh-test', address: 'demo@server:22' };
const headers = { 'content-type': 'application/json', 'x-dsh-caddy': '1' };

function preview(task) {
  const change = ['config', 'restore'].includes(task.intent.kind)
    ? { changed: true, source: 'after' }
    : { kind: task.intent.kind };
  return { revision: 'version', change };
}

// A host with a fake Multi Server that records the task and the script of every run.
export function host(reply = (task) => (task.action === 'preview' ? preview(task) : { ok: true })) {
  let route, connect, dispose, guard, tool;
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
    on(event, fn) {
      assert.equal(event, 'tools/pre-execute');
      guard = fn;
    },
    tools: {
      register(definition) {
        assert.equal(tool, undefined);
        tool = definition;
      },
    },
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
  return { route, call, tasks, scripts, devices, tool, guard, connect: () => connect(), disconnect: () => dispose() };
}
