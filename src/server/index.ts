import { randomUUID } from 'node:crypto';

import { apiPath, name, validHost, validPort, type Command, type Intent } from '../shared';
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

function parseIntent(intent: Intent): Intent {
  if (intent?.kind === 'remove') {
    check(validHost(intent.host));
    return { kind: 'remove', host: intent.host };
  }
  if (intent?.kind === 'undo') {
    check(typeof intent.id === 'string' && /^[0-9a-f]{32}$/.test(intent.id));
    return { kind: 'undo', id: intent.id };
  }
  check(intent?.kind === 'add' || intent?.kind === 'edit');
  const rule = intent.rule;
  check(validHost(rule?.host) && validPort(rule.port) && validPort(rule.https) && rule.port !== rule.https);
  return { kind: intent.kind, rule: { host: rule.host, port: rule.port, https: rule.https } };
}

export function apply(ctx: Context) {
  let bridge: MultiServer | undefined;
  const pending = new Map<string, { id: string; expires: number; intent: Intent; revision: string }>();

  ctx.inject(['dshMultiServer'], (scope) => {
    scope.effect(() => {
      bridge = scope.dshMultiServer;
      return () => {
        bridge = undefined;
        pending.clear();
      };
    });
  });

  async function handle(command: Command, signal: AbortSignal) {
    if (command?.action === 'devices') return { devices: bridge?.list() ?? [] };
    check(command && typeof command.id === 'string' && command.id.length <= 120);
    const { id } = command;
    // Finish confirmed changes even if the browser closes.
    const stop =
      command.action === 'apply' ? AbortSignal.timeout(55_000) : AbortSignal.any([signal, AbortSignal.timeout(25_000)]);
    switch (command.action) {
      case 'read':
        check(['sites', 'certificates', 'changes', 'logs'].includes(command.section));
        return run(bridge, id, { action: 'read', section: command.section }, stop);
      case 'preview': {
        const intent = parseIntent(command.intent);
        const result = await run(bridge, id, { action: 'preview', intent }, stop);
        check(typeof result.revision === 'string', 'unavailable');
        const token = randomUUID();
        const now = Date.now();
        for (const [key, draft] of pending) {
          if (draft.expires <= now) pending.delete(key);
        }
        check(pending.size < 64, 'limit');
        pending.set(token, { id, expires: now + 120_000, intent, revision: result.revision });
        return { ...result.change, token };
      }
      case 'apply': {
        const draft = pending.get(command.token);
        check(draft && draft.id === id && draft.expires > Date.now(), 'stale');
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
        request.method !== 'POST' ||
        request.headers.get('x-dsh-caddy') !== '1' ||
        request.headers.get('content-type')?.split(';')[0] !== 'application/json'
      ) {
        return new Response(null, { status: 415 });
      }
      try {
        const body = await request.text();
        check(Buffer.byteLength(body) <= 4096, 'limit');
        const value = await handle(JSON.parse(body), request.signal);
        return Response.json(value, { headers });
      } catch (err) {
        const code = err instanceof Failure ? err.message : err instanceof SyntaxError ? 'invalid' : 'unavailable';
        return Response.json({ error: code }, { headers, status: 400 });
      }
    },
  });
}
