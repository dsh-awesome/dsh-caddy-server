import { randomUUID } from 'node:crypto';

import {
  apiPath,
  localDevice,
  name,
  type Command,
  type Handler,
  type InstallJob,
  type Intent,
  type SiteSpec,
} from '../shared';
import { check, Failure, run, type MultiServer } from './transport';

export { name };
export const inject = ['connection'];

interface Context {
  inject(
    keys: string[],
    register: (scope: { dshMultiServer: MultiServer; effect(fn: () => () => void): void }) => void,
  ): void;
  connection: {
    fetch: {
      register(route: {
        path: string;
        methods: string[];
        requestBody: 'buffered';
        fetch(request: Request): Promise<Response>;
      }): void;
    };
  };
}

// Forwards only the known fields. The target scripts validate the values.
function pickIntent(intent: Intent): Intent {
  switch (intent?.kind) {
    case 'config':
      return { kind: 'config', source: intent.source, revision: intent.revision };
    case 'restore':
      return { kind: 'restore', id: intent.id, revision: intent.revision };
    case 'remove':
      return { kind: 'remove', host: intent.host };
    case 'undo':
      return { kind: 'undo', id: intent.id };
    case 'add':
      return { kind: 'add', spec: pickSpec(intent.spec) };
    case 'edit':
      return { kind: 'edit', host: intent.host, spec: pickSpec(intent.spec) };
  }
  throw new Failure('invalid');
}

function pickHandler(value: Handler): Handler {
  switch (value?.type) {
    case 'proxy': {
      const { upstreams, policy, health, interval, upstreamHost, insecure, headers } = value;
      check(Array.isArray(upstreams) && Array.isArray(headers), 'invalid');
      return {
        type: 'proxy',
        upstreams: upstreams.map(({ scheme, host, port }) => ({ scheme, host, port })),
        policy,
        health,
        interval,
        upstreamHost,
        insecure,
        headers: headers.map(({ name, value }) => ({ name, value })),
      };
    }
    case 'static':
      return { type: 'static', root: value.root, browse: value.browse, spa: value.spa };
    case 'redirect':
      return { type: 'redirect', to: value.to, code: value.code, keepPath: value.keepPath };
    case 'respond':
      return { type: 'respond', status: value.status, body: value.body };
    case 'raw':
      return { type: 'raw' };
  }
  throw new Failure('invalid');
}

// Rebuilds the spec from known fields so a client cannot pass a password hash or extra keys to the target.
function pickSpec(spec: SiteSpec): SiteSpec {
  check(spec && typeof spec === 'object', 'invalid');
  const { hosts, port, http, www, handler, routes, tls, auth, ip, headers, encode, maxBody } = spec;
  check(Array.isArray(routes) && Array.isArray(auth?.users) && Array.isArray(headers?.custom) && tls && ip, 'invalid');
  return {
    hosts,
    port,
    http,
    www,
    handler: pickHandler(handler),
    routes: routes.map(({ path, strip, handler }) => ({ path, strip, handler: pickHandler(handler) })),
    tls: { mode: tls.mode, email: tls.email, cert: tls.cert, key: tls.key },
    auth: {
      users: auth.users.map(({ user, password }) => (password ? { user, password } : { user })),
      paths: auth.paths,
    },
    ip: { mode: ip.mode, ranges: ip.ranges },
    headers: {
      hsts: headers.hsts,
      subdomains: headers.subdomains,
      hideServer: headers.hideServer,
      security: headers.security,
      custom: headers.custom.map(({ name, value }) => ({ name, value })),
    },
    encode,
    maxBody,
  };
}

export function apply(ctx: Context) {
  let bridge: MultiServer | undefined;
  const pending = new Map<string, { id: string; intent: Intent; revision: string }>();
  const installations = new Map<string, InstallJob>();

  ctx.inject(['dshMultiServer'], (scope) => {
    scope.effect(() => {
      bridge = scope.dshMultiServer;
      return () => {
        bridge = undefined;
        pending.clear();
        installations.clear();
      };
    });
  });

  // Package installation can outlive the settings page and the HTTP request.
  function install(id: string) {
    check(bridge && id !== localDevice, 'missing');
    check(installations.get(id)?.state !== 'running', 'busy');
    const job: InstallJob = { state: 'running' };
    installations.set(id, job);
    function finish(result: InstallJob) {
      if (installations.get(id) !== job) return;
      installations.set(id, result);
      setTimeout(() => {
        if (installations.get(id) === result) installations.delete(id);
      }, 120_000).unref();
    }
    void run(bridge, id, { action: 'install' }, AbortSignal.timeout(600_000)).then(
      (result) => finish(result.ok === true ? { state: 'done' } : { state: 'failed', error: 'installCheck' }),
      (e) => finish({ state: 'failed', error: e instanceof Failure ? e.message : 'installFailed' }),
    );
    return job;
  }

  async function handle(command: Command, signal: AbortSignal) {
    if (command?.action === 'devices') return { devices: bridge?.list() ?? [] };
    const { id } = command;
    // Finish confirmed changes even if the browser closes.
    const stop =
      command.action === 'apply' || command.action === 'start'
        ? AbortSignal.timeout(90_000)
        : AbortSignal.any([signal, AbortSignal.timeout(25_000)]);
    switch (command.action) {
      case 'install':
        return install(id);
      case 'start':
        check(installations.get(id)?.state !== 'running', 'busy');
        return run(bridge, id, { action: 'start' }, stop);
      case 'file':
        return run(bridge, id, { action: 'file' }, stop);
      case 'read': {
        const installation = installations.get(id);
        const snapshot = await run(bridge, id, { action: 'read', section: command.section }, stop);
        return { ...snapshot, installation };
      }
      case 'preview': {
        const intent = pickIntent(command.intent);
        const result = await run(bridge, id, { action: 'preview', intent }, stop);
        check(pending.size < 64, 'limit');
        const token = randomUUID();
        pending.set(token, { id, intent: result.intent ?? intent, revision: result.revision });
        // A preview may contain credentials, so it expires even when no further requests arrive.
        setTimeout(() => pending.delete(token), 120_000).unref();
        return { ...result.change, token };
      }
      case 'apply': {
        const draft = pending.get(command.token);
        check(draft && draft.id === id, 'stale');
        pending.delete(command.token);
        return run(bridge, id, { action: 'apply', intent: draft.intent, revision: draft.revision }, stop);
      }
      default:
        throw new Failure('invalid');
    }
  }

  ctx.connection.fetch.register({
    path: apiPath,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      const headers = { 'Cache-Control': 'no-store' };
      if (
        request.headers.get('x-dsh-caddy') !== '1' ||
        request.headers.get('content-type')?.split(';')[0] !== 'application/json'
      ) {
        return new Response(null, { status: 415 });
      }
      try {
        const value = await handle(JSON.parse(await request.text()), request.signal);
        return Response.json(value, { headers });
      } catch (err) {
        const code = err instanceof Failure ? err.message : err instanceof SyntaxError ? 'invalid' : 'unavailable';
        return Response.json({ error: code }, { headers, status: 400 });
      }
    },
  });
}
