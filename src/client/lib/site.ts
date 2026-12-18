import type {
  Handler,
  HeaderValue,
  IpMode,
  ManagedSpec,
  Policy,
  RedirectCode,
  Scheme,
  SiteSpec,
  TlsMode,
  Upstream,
} from '../../shared';

/** Form state for a handler. Every type keeps its fields, so switching the type back restores them. */
export interface HandlerDraft {
  type: Handler['type'];
  upstreams: string[];
  policy: Policy;
  health: string;
  interval: string;
  upstreamHost: boolean;
  insecure: boolean;
  headers: HeaderValue[];
  root: string;
  browse: boolean;
  spa: boolean;
  to: string;
  code: RedirectCode;
  keepPath: boolean;
  status: string;
  body: string;
}

export interface RouteDraft {
  path: string;
  strip: boolean;
  handler: HandlerDraft;
}

export interface UserDraft {
  user: string;
  password: string;
  /** The target keeps a saved password when this one is left empty. */
  saved: boolean;
}

export interface Draft {
  host: string;
  aliases: string;
  port: string;
  http: boolean;
  www: boolean;
  handler: HandlerDraft;
  routes: RouteDraft[];
  tls: TlsMode;
  email: string;
  cert: string;
  key: string;
  users: UserDraft[];
  authPaths: string;
  ipMode: IpMode;
  ranges: string;
  hsts: boolean;
  subdomains: boolean;
  hideServer: boolean;
  security: boolean;
  headers: HeaderValue[];
  encode: boolean;
  maxBody: string;
  /** Directives the form cannot read; saving keeps them as written. */
  kept: string[];
  /** Kept directives answer requests, so path rules and access control stay as written. */
  fixed: boolean;
}

/** Field paths mapped to the message that explains the problem. */
export type Problem =
  | 'domain'
  | 'port'
  | 'upstream'
  | 'scheme'
  | 'path'
  | 'root'
  | 'url'
  | 'origin'
  | 'status'
  | 'text'
  | 'header'
  | 'email'
  | 'file'
  | 'user'
  | 'password'
  | 'range'
  | 'size'
  | 'interval'
  | 'duplicate'
  | 'reserved';
export type Problems = Record<string, Problem>;

// The same patterns manage.py enforces on the target.
const HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const UPSTREAM =
  /^(?:(https?|h2c):\/\/)?(?:([A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?|\[[0-9A-Fa-f:.]{2,45}\]):)?([0-9]{1,5})$/;
const PATH = /^(?:\/[A-Za-z0-9._~-]+)+$/;
const FILE = /^\/[A-Za-z0-9._/-]{0,254}$/;
const ORIGIN = /^https?:\/\/(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}|[0-9.]{7,15})(?::[0-9]{1,5})?$/;
const URL_PATH = /^\/[A-Za-z0-9._~/?&=%:+,;@-]{0,400}$/;
const TEXT = /^[^\x00-\x1f\x7f"\\{}]{0,512}$/;
const HEADER = /^[A-Za-z0-9-]{1,64}$/;
const USER = /^[A-Za-z0-9._@-]{1,64}$/;
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const RANGE = /^(?:[0-9]{1,3}(?:\.[0-9]{1,3}){3}(?:\/[0-9]{1,2})?|[0-9A-Fa-f:]*:[0-9A-Fa-f:.]*(?:\/[0-9]{1,3})?)$/;
const PRIVATE_ROOTS = ['/etc', '/root', '/proc', '/sys', '/dev', '/boot', '/run', '/var/lib/caddy'];

export const policies: Policy[] = ['round_robin', 'least_conn', 'ip_hash', 'first', 'random'];
export const redirectCodes: RedirectCode[] = [301, 302, 307, 308];
export const tlsModes: TlsMode[] = ['auto', 'internal', 'email', 'files'];
export const ipModes: IpMode[] = ['off', 'allow', 'deny'];

/** Splits a list typed with spaces, commas or Chinese commas. */
export function list(value: string) {
  return value.split(/[\s,，]+/).filter(Boolean);
}

function isPort(value: string) {
  return /^[1-9]\d{0,4}$/.test(value) && +value <= 65535;
}

export function parseUpstream(value: string): Upstream | undefined {
  const match = UPSTREAM.exec(value.trim());
  if (!match || !isPort(match[3])) return undefined;
  return { scheme: (match[1] as Scheme | undefined) ?? 'http', host: match[2] ?? '127.0.0.1', port: +match[3] };
}

/** A saved upstream reads as its full address, the way the form's placeholder writes it. */
export function formatUpstream({ scheme, host, port }: Upstream) {
  return `${scheme}://${host}:${port}`;
}

export function handlerDraft(type: Handler['type'] = 'proxy'): HandlerDraft {
  return {
    type,
    upstreams: [''],
    policy: 'round_robin',
    health: '',
    interval: '10',
    upstreamHost: false,
    insecure: false,
    headers: [],
    root: '',
    browse: false,
    spa: false,
    to: '',
    code: 308,
    keepPath: true,
    status: '200',
    body: '',
  };
}

function toHandlerDraft(value: Handler): HandlerDraft {
  const draft = handlerDraft(value.type);
  switch (value.type) {
    case 'proxy':
      return {
        ...draft,
        ...value,
        upstreams: value.upstreams.map(formatUpstream),
        interval: String(value.interval),
        headers: value.headers.map((h) => ({ ...h })),
      };
    case 'static':
      return { ...draft, ...value };
    case 'redirect':
      return { ...draft, ...value };
    case 'respond':
      return { ...draft, status: String(value.status), body: value.body };
    case 'raw':
      return draft;
  }
}

export function toDraft(spec?: ManagedSpec): Draft {
  if (!spec) {
    return {
      host: '',
      aliases: '',
      port: '',
      http: false,
      www: false,
      handler: handlerDraft(),
      routes: [],
      tls: 'auto',
      email: '',
      cert: '',
      key: '',
      users: [],
      authPaths: '',
      ipMode: 'off',
      ranges: '',
      hsts: false,
      subdomains: false,
      hideServer: false,
      security: false,
      headers: [],
      encode: true,
      maxBody: '',
      kept: [],
      fixed: false,
    };
  }
  return {
    host: spec.hosts[0],
    aliases: spec.hosts.slice(1).join(' '),
    // The default port stays empty, like on a new site.
    port: spec.port === (spec.http ? 80 : 443) ? '' : String(spec.port),
    http: spec.http,
    www: spec.www,
    handler: toHandlerDraft(spec.handler),
    routes: spec.routes.map((r) => ({ path: r.path, strip: r.strip, handler: toHandlerDraft(r.handler) })),
    tls: spec.tls.mode,
    email: spec.tls.email,
    cert: spec.tls.cert,
    key: spec.tls.key,
    users: spec.auth.users.map(({ user }) => ({ user, password: '', saved: true })),
    authPaths: spec.auth.paths.join(' '),
    ipMode: spec.ip.mode,
    ranges: spec.ip.ranges.join(' '),
    hsts: spec.headers.hsts,
    subdomains: spec.headers.subdomains,
    hideServer: spec.headers.hideServer,
    security: spec.headers.security,
    headers: spec.headers.custom.map((h) => ({ ...h })),
    encode: spec.encode,
    maxBody: spec.maxBody ? String(spec.maxBody) : '',
    kept: spec.kept,
    fixed: spec.fixed,
  };
}

/** Redirects that keep the path append it to an origin, so a trailing slash would double it. */
function redirectTarget(draft: HandlerDraft) {
  const to = draft.to.trim();
  return draft.keepPath ? to.replace(/\/+$/, '') : to;
}

function toHandler(draft: HandlerDraft): Handler {
  switch (draft.type) {
    case 'proxy': {
      const upstreams = draft.upstreams.map((u) => parseUpstream(u)!);
      return {
        type: 'proxy',
        upstreams,
        policy: draft.policy,
        // Health checks only show with several upstreams.
        health: draft.upstreams.length > 1 ? draft.health.trim() : '',
        interval: +draft.interval,
        upstreamHost: draft.upstreamHost,
        insecure: draft.insecure && upstreams[0]?.scheme === 'https',
        headers: draft.headers.map(({ name, value }) => ({ name: name.trim(), value })),
      };
    }
    case 'static':
      return { type: 'static', root: draft.root.trim().replace(/(.)\/+$/, '$1'), browse: draft.browse, spa: draft.spa };
    case 'redirect':
      return { type: 'redirect', to: redirectTarget(draft), code: draft.code, keepPath: draft.keepPath };
    case 'respond':
      return { type: 'respond', status: +draft.status, body: draft.body };
    case 'raw':
      return { type: 'raw' };
  }
}

export function toSpec(draft: Draft): SiteSpec {
  const hosts = [draft.host, ...list(draft.aliases)].map((h) => h.trim().toLowerCase());
  return {
    hosts,
    port: +(draft.port || (draft.http ? 80 : 443)),
    http: draft.http,
    www: draft.www && !hosts[0].startsWith('www.'),
    handler: toHandler(draft.handler),
    routes: draft.routes.map((r) => ({ path: r.path.trim(), strip: r.strip, handler: toHandler(r.handler) })),
    tls: {
      mode: draft.tls,
      email: draft.tls === 'email' ? draft.email.trim() : '',
      cert: draft.tls === 'files' ? draft.cert.trim() : '',
      key: draft.tls === 'files' ? draft.key.trim() : '',
    },
    auth: {
      users: draft.users.map(({ user, password }) =>
        password ? { user: user.trim(), password } : { user: user.trim() },
      ),
      paths: draft.users.length ? list(draft.authPaths) : [],
    },
    ip: { mode: draft.ipMode, ranges: draft.ipMode === 'off' ? [] : list(draft.ranges) },
    headers: {
      hsts: draft.hsts,
      subdomains: draft.hsts && draft.subdomains,
      hideServer: draft.hideServer,
      security: draft.security,
      custom: draft.headers.map(({ name, value }) => ({ name: name.trim(), value })),
    },
    encode: draft.encode,
    maxBody: draft.maxBody ? +draft.maxBody : 0,
  };
}

function checkHeaders(headers: HeaderValue[], prefix: string, problems: Problems) {
  headers.forEach(({ name, value }, i) => {
    if (!HEADER.test(name.trim()) || name.trim().toLowerCase() === 'host') problems[`${prefix}.${i}`] = 'header';
    else if (!TEXT.test(value)) problems[`${prefix}.${i}`] = 'text';
  });
}

function checkHandler(draft: HandlerDraft, prefix: string, problems: Problems) {
  switch (draft.type) {
    case 'proxy': {
      const parsed = draft.upstreams.map(parseUpstream);
      draft.upstreams.forEach((_, i) => {
        if (!parsed[i]) problems[`${prefix}.upstreams.${i}`] = 'upstream';
      });
      const schemes = new Set(parsed.filter(Boolean).map((u) => u!.scheme));
      if (schemes.size > 1) problems[`${prefix}.upstreams`] = 'scheme';
      const health = draft.upstreams.length > 1 ? draft.health.trim() : '';
      if (health && !URL_PATH.test(health)) problems[`${prefix}.health`] = 'path';
      if (health && !(/^\d{1,4}$/.test(draft.interval) && +draft.interval >= 1 && +draft.interval <= 3600))
        problems[`${prefix}.interval`] = 'interval';
      checkHeaders(draft.headers, `${prefix}.headers`, problems);
      return;
    }
    case 'static': {
      const root = draft.root.trim().replace(/(.)\/+$/, '$1');
      const exposed = root === '/' || PRIVATE_ROOTS.some((p) => root === p || root.startsWith(p + '/'));
      if (!FILE.test(root) || exposed || root.split('/').includes('..')) problems[`${prefix}.root`] = 'root';
      return;
    }
    case 'redirect': {
      const to = redirectTarget(draft);
      const [origin, path = ''] = /^(https?:\/\/[^/]+)(\/.*)?$/.exec(to)?.slice(1) ?? [''];
      if (!ORIGIN.test(origin)) problems[`${prefix}.to`] = 'url';
      else if (draft.keepPath && path) problems[`${prefix}.to`] = 'origin';
      else if (path && !URL_PATH.test(path)) problems[`${prefix}.to`] = 'url';
      return;
    }
    case 'respond':
      if (!/^\d{3}$/.test(draft.status) || +draft.status < 200 || +draft.status > 599)
        problems[`${prefix}.status`] = 'status';
      if (!TEXT.test(draft.body)) problems[`${prefix}.body`] = 'text';
  }
}

/** Checks a draft the way the target will; an empty result means the form can preview. */
export function problems(draft: Draft): Problems {
  const result: Problems = {};
  const host = draft.host.trim().toLowerCase();
  if (!(host.length <= 253 && HOST.test(host))) result.host = 'domain';
  const aliases = list(draft.aliases).map((h) => h.toLowerCase());
  if (aliases.some((h) => !HOST.test(h))) result.aliases = 'domain';
  else if (new Set([host, ...aliases]).size !== aliases.length + 1 || aliases.length > 9) result.aliases = 'duplicate';
  if (draft.port && !isPort(draft.port)) result.port = 'port';
  // Caddy's admin API and DSH listen on these; 80 serves the HTTPS redirect unless the site is HTTP only.
  else if (['2019', '3080', ...(draft.http ? [] : ['80'])].includes(String(+draft.port))) result.port = 'reserved';
  checkHandler(draft.handler, 'handler', result);
  const paths = draft.routes.map((r) => r.path.trim());
  draft.routes.forEach((route, i) => {
    const path = paths[i];
    if (!PATH.test(path) || path.split('/').some((part) => part === '.' || part === '..'))
      result[`routes.${i}.path`] = 'path';
    else if (paths.indexOf(path) !== i) result[`routes.${i}.path`] = 'duplicate';
    checkHandler(route.handler, `routes.${i}.handler`, result);
  });
  if (!draft.http && draft.tls === 'email' && !EMAIL.test(draft.email.trim())) result.email = 'email';
  if (!draft.http && draft.tls === 'files') {
    if (!FILE.test(draft.cert.trim())) result.cert = 'file';
    if (!FILE.test(draft.key.trim())) result.key = 'file';
  }
  const names = draft.users.map((u) => u.user.trim());
  draft.users.forEach((u, i) => {
    if (!USER.test(names[i])) result[`users.${i}.user`] = 'user';
    else if (names.indexOf(names[i]) !== i) result[`users.${i}.user`] = 'duplicate';
    if (!u.saved && !u.password) result[`users.${i}.password`] = 'password';
    else if (u.password && /[\x00-\x1f\x7f]/.test(u.password)) result[`users.${i}.password`] = 'text';
  });
  if (draft.users.length && list(draft.authPaths).some((p) => !PATH.test(p))) result.authPaths = 'path';
  if (draft.ipMode !== 'off') {
    const ranges = list(draft.ranges);
    if (!ranges.length || ranges.length > 32 || ranges.some((r) => !RANGE.test(r))) result.ranges = 'range';
  }
  checkHeaders(draft.headers, 'headers', result);
  if (draft.maxBody && !(/^\d{1,5}$/.test(draft.maxBody) && +draft.maxBody >= 1 && +draft.maxBody <= 10240))
    result.maxBody = 'size';
  return result;
}
