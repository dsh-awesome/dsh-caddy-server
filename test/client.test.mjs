import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8');
const tick = () => new Promise((resolve) => setImmediate(resolve));

// Renders the main page with a small hook implementation. Plugin components are expanded;
// host primitives stay as elements named after their export so tests can find buttons and menus.
function setup(reply) {
  const requests = [];
  const slots = new Map();
  const panels = [];
  const timers = new Map();
  const instances = new Map();
  let instance,
    plugin,
    view,
    tree,
    changed,
    nextTimer = 0;
  const effects = [];
  const hook = (create) => ((instance.hooks[instance.cursor] ??= create()), instance.hooks[instance.cursor++]);
  const setter = (cell) => (next) => {
    const value = typeof next === 'function' ? next(cell.value) : next;
    if (!Object.is(value, cell.value)) ((cell.value = value), (changed = true));
  };
  const react = {
    Fragment: 'fragment',
    createElement: (tag, props, ...children) => ({ tag, props: props ?? {}, children: children.flat(Infinity) }),
    useId: () => hook(() => ({ value: 'id' })).value,
    useRef: (current) => hook(() => ({ current })),
    useState(initial) {
      const cell = hook(() => ({ value: initial }));
      return [cell.value, (cell.set ??= setter(cell))];
    },
    useReducer(reducer, initial) {
      const cell = hook(() => ({ value: initial }));
      return [cell.value, () => setter(cell)(reducer)];
    },
    useEffect(fn, deps) {
      const cell = hook(() => ({}));
      if (cell.deps?.every((value, i) => Object.is(value, deps[i]))) return;
      cell.deps = deps;
      effects.push(() => (cell.cleanup?.(), (cell.cleanup = fn())));
    },
    useSyncExternalStore: (_, snapshot) => snapshot(),
  };
  const primitives = new Proxy({}, { get: (_, name) => Object.assign(() => null, { host: name }) });
  const window = {
    setTimeout: (fn) => (timers.set(++nextTimer, fn), nextTimer),
    clearTimeout: (id) => timers.delete(id),
    __ModuleLoader__: { load: (def) => (plugin = def.factory((id) => (id === 'react' ? react : primitives))) },
  };
  const fetch = async (url, init) => {
    requests.push({ url: String(url), ...init, body: JSON.parse(init.body) });
    const value = reply(JSON.parse(init.body));
    return value === undefined ? new Promise(() => {}) : Response.json(value, { status: value.error ? 400 : 200 });
  };
  const document = {
    documentElement: { lang: 'en' },
    baseURI: 'http://localhost/dsh/',
    addEventListener() {},
    removeEventListener() {},
  };
  vm.runInNewContext(code, { window, document, fetch, URL, AbortController, AbortSignal });
  plugin.apply({
    locale: { getSnapshot: () => ({ active: 'en' }), subscribe: () => () => {} },
    slots: {
      inject: (_, register) => register(),
      register: (slot, component) => {
        slots.set(slot.name, { slot, component });
        if (slot.name === 'main') view = component;
      },
    },
    layout: { selectPanel: (id) => panels.push(id) },
  });

  function expand(node, path) {
    if (node == null || typeof node === 'boolean') return [];
    if (Array.isArray(node)) return node.flatMap((child, i) => expand(child, `${path}.${child?.props?.key ?? i}`));
    if (typeof node !== 'object') return [String(node)];
    const { tag, props, children } = node;
    const kids = children.length ? children : props.children;
    if (tag === 'fragment') return expand(kids, path);
    if (typeof tag === 'function' && !tag.host) {
      const key = `${path}:${tag.name}`;
      if (!instances.has(key)) instances.set(key, { hooks: [] });
      const parent = instance;
      instance = instances.get(key);
      instance.cursor = 0;
      const out = tag(kids?.length ? { ...props, children: kids } : props);
      instance = parent;
      return expand(out, key);
    }
    const own = Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v?.tag ? expand(v, `${path}@${k}`) : v]));
    return [{ tag: tag.host ?? tag, props: own, children: expand(kids, `${path}/${tag.host ?? tag}`) }];
  }

  async function settle() {
    for (let i = 0; i < 20; i++) {
      changed = false;
      tree = expand(react.createElement(view, {}), 'root');
      effects.splice(0).forEach((run) => run());
      await tick();
      if (!changed && !effects.length) break;
    }
    return tree;
  }
  const all = (nodes = tree, out = []) => {
    for (const node of nodes) {
      if (!node?.props) continue;
      out.push(node);
      for (const value of Object.values(node.props)) if (Array.isArray(value)) all(value, out);
      all(node.children, out);
    }
    return out;
  };
  const textOf = (node) => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
  return {
    requests,
    slots,
    panels,
    settle,
    render: (component, props) => (tree = expand(react.createElement(component, props), 'render')),
    text: () => all().map(textOf).join('|'),
    find: (match) => all().find(match),
    // Finds the clickable element labelled by its text or accessible name.
    button: (label) => all().find((n) => n.props.onClick && (n.props['aria-label'] === label || textOf(n) === label)),
    poll: () => [...timers.values()].forEach((fn) => (timers.clear(), fn())),
  };
}

const now = Date.now() / 1000;
const snapshot = {
  state: 'running',
  version: 'v2.11.9',
  installBlocker: null,
  start: null,
  writable: true,
  fileReason: null,
  logs: [],
  changes: [],
  sites: [
    {
      host: 'app.example.com',
      https: 443,
      kind: 'proxy',
      target: '127.0.0.1:3000',
      certificate: { issuer: 'R3', expires: now + 90 * 86400 },
    },
    {
      host: 'files.example.com',
      https: 8443,
      kind: 'file',
      target: '/srv',
      certificate: { issuer: 'R3', expires: now + 3 * 86400 },
    },
  ],
};

test('requests resolve against the document base and carry the plugin header', async () => {
  const env = setup((body) => (body.action === 'devices' ? { devices: [] } : undefined));
  await env.settle();
  const [request] = env.requests;
  assert.equal(request.url, 'http://localhost/dsh/api/dsh-caddy-server');
  assert.equal(request.method, 'POST');
  assert.equal(request.headers['X-DSH-Caddy'], '1');
  assert.equal(request.redirect, 'error');
  assert.equal(request.cache, 'no-store');
  assert.deepEqual(request.body, { action: 'devices' });
});

test('the manager opens from the sidebar and the plugin page links to it', async () => {
  const env = setup(() => undefined);
  assert.deepEqual([...env.slots.keys()].sort(), ['main', 'plugins.bundle.config', 'sidebar.panellist']);
  const { slot } = env.slots.get('sidebar.panellist');
  assert.equal(slot.id, env.slots.get('main').slot.key);
  assert.equal(slot.label(), 'Caddy Manager');
  assert.equal(env.slots.get('plugins.bundle.config').slot.key, '@dsh-awesome/dsh-caddy-server');
  const config = env.slots.get('plugins.bundle.config').component;
  assert.deepEqual(env.render(config, { view: 'summary' }), []);
  env.render(config, { view: 'page' });
  env.button('Open').props.onClick();
  assert.deepEqual(env.panels, ['dsh-caddy-server']);
});

test('site rows show their target and speak up only for a certificate about to expire', async () => {
  const env = setup((body) => (body.action === 'devices' ? { devices: [] } : snapshot));
  await env.settle();
  const text = env.text();
  assert.match(text, /app\.example\.com\|Reverse proxy→127\.0\.0\.1:3000/);
  assert.match(text, /files\.example\.com:8443/);
  assert.match(text, /3 days left/);
  assert.doesNotMatch(text, /90 days left/);
  assert.match(text, /Caddy: Running/);
});

test('a failed poll keeps the last sites on screen and reports the error with a retry', async () => {
  let fail = false;
  const env = setup((body) => (body.action === 'devices' ? { devices: [] } : fail ? { error: 'offline' } : snapshot));
  await env.settle();
  fail = true;
  env.poll();
  await env.settle();
  assert.match(env.text(), /app\.example\.com/);
  assert.equal(env.find((n) => n.props.role === 'alert').children.join(''), 'Could not reach the server.');
  assert.ok(env.button('Retry'));
});

test('a remote server without Caddy offers the installation and then shows its progress', async () => {
  let installed = false;
  const env = setup((body) => {
    if (body.action === 'devices') return { devices: [{ id: 'ssh-1', address: 'root@server:22' }] };
    if (body.action === 'install') return ((installed = true), { state: 'running' });
    if (installed) return undefined;
    return { ...snapshot, state: 'absent', version: '', sites: [] };
  });
  await env.settle();
  env.find((n) => n.tag === 'Menu' && n.props.selectedId === 'local').props.onSelect('ssh-1');
  await env.settle();
  assert.match(env.text(), /Caddy not found/);
  env.button('Install Caddy').props.onClick();
  await env.settle();
  const confirm = env.find((n) => n.tag === 'Modal').props.footer.find((n) => n.props.variant === 'primary');
  await confirm.props.onClick();
  await env.settle();
  assert.deepEqual(env.requests.at(-2).body, { action: 'install', id: 'ssh-1' });
  assert.ok(env.find((n) => n.props.role === 'status' && n.props['aria-label'] === 'Installing Caddy…'));
});

test('editing the Caddyfile after validation asks for validation again', async () => {
  const source = ':80 {\n\trespond 200\n}\n';
  const env = setup((body) => {
    if (body.action === 'devices') return { devices: [] };
    if (body.action === 'file') return { source, revision: 'v1', backups: [], reason: null };
    if (body.action === 'preview') return { token: 'p1', changed: false, diff: '' };
    return snapshot;
  });
  await env.settle();
  env.button('Edit Caddyfile').props.onClick();
  await env.settle();
  assert.equal(env.find((n) => n.tag === 'textarea').props.value, source);
  await env.button('Validate').props.onClick();
  await env.settle();
  assert.deepEqual(env.requests.at(-1).body.intent, { kind: 'config', source, revision: 'v1' });
  assert.ok(env.button('Reload'));
  env.find((n) => n.tag === 'textarea').props.onChange({ target: { value: source + '# edit' } });
  await env.settle();
  assert.equal(env.button('Reload'), undefined);
  assert.ok(env.button('Validate'));
});

test('a failed poll keeps the last device list and reports the error inline', async () => {
  const replies = [{ devices: [{ id: 'ssh-1', address: 'demo@server:22' }] }, { error: 'offline' }];
  const env = setup((body) => (body.action === 'devices' ? replies.shift() : undefined));
  await env.settle();
  // Arrays from the sandbox have another realm's prototype, so copy them before comparing.
  const listed = () => Array.from(env.find((n) => n.tag === 'Menu').props.items, ({ id, label }) => [id, label]);
  assert.deepEqual(listed(), [
    ['local', 'This computer'],
    ['ssh-1', 'demo@server'],
  ]);
  assert.equal(
    env.find((n) => n.props.role === 'alert'),
    undefined,
  );
  env.poll();
  await env.settle();
  assert.deepEqual(listed(), [
    ['local', 'This computer'],
    ['ssh-1', 'demo@server'],
  ]);
  assert.equal(env.find((n) => n.props.role === 'alert').children.join(''), 'Could not reach the server.');
});

test('a finished installation shows the sites without a progress status', async () => {
  const env = setup((body) =>
    body.action === 'devices'
      ? { devices: [{ id: 'ssh-1', address: 'root@server:22' }] }
      : { ...snapshot, installation: { state: 'done' } },
  );
  await env.settle();
  env.find((n) => n.tag === 'Menu').props.onSelect('ssh-1');
  await env.settle();
  assert.equal(env.requests.at(-1).body.id, 'ssh-1');
  assert.equal(
    env.find((n) => n.props.role === 'status'),
    undefined,
  );
  assert.match(env.text(), /app\.example\.com/);
  assert.ok(env.button('Add site'));
});
