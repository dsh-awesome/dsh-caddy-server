export const name = 'dsh-caddy-server';
export const apiPath = '/api/' + name;
/** Device id for the computer DSH runs on. */
export const localDevice = 'local';

export interface Device {
  id: string;
  address: string;
}

export type Section = 'sites' | 'certificates' | 'logs' | 'changes';

export type Scheme = 'http' | 'https' | 'h2c';
export type Policy = 'round_robin' | 'least_conn' | 'ip_hash' | 'first' | 'random';
export type RedirectCode = 301 | 302 | 307 | 308;
export type TlsMode = 'auto' | 'internal' | 'email' | 'files';
export type IpMode = 'off' | 'allow' | 'deny';

export interface Upstream {
  scheme: Scheme;
  host: string;
  port: number;
}

export interface HeaderValue {
  name: string;
  value: string;
}

export type Handler =
  | {
      type: 'proxy';
      upstreams: Upstream[];
      policy: Policy;
      /** Health check path; empty turns active checks off. */
      health: string;
      interval: number;
      /** Sends the upstream's own host instead of the visitor's. */
      upstreamHost: boolean;
      insecure: boolean;
      headers: HeaderValue[];
    }
  | { type: 'static'; root: string; browse: boolean; spa: boolean }
  | { type: 'redirect'; to: string; code: RedirectCode; keepPath: boolean }
  | { type: 'respond'; status: number; body: string }
  /** Requests are answered by directives the form keeps as written. */
  | { type: 'raw' };

export interface Route {
  path: string;
  strip: boolean;
  handler: Handler;
}

/** A user with `password` sets it; without one the target keeps the saved hash. */
export interface AuthUser {
  user: string;
  password?: string;
}

/**
 * A site block as the form sends it. Whatever the form cannot read stays in the Caddyfile as written, and the target
 * rewrites only the parts whose meaning changed.
 */
export interface SiteSpec {
  hosts: string[];
  port: number;
  http: boolean;
  www: boolean;
  handler: Handler;
  routes: Route[];
  tls: { mode: TlsMode; email: string; cert: string; key: string };
  auth: { users: AuthUser[]; paths: string[] };
  ip: { mode: IpMode; ranges: string[] };
  headers: { hsts: boolean; subdomains: boolean; hideServer: boolean; security: boolean; custom: HeaderValue[] };
  encode: boolean;
  /** Request body limit in MB; 0 means none. */
  maxBody: number;
}

/** A site block as the target reads it. */
export interface ManagedSpec extends SiteSpec {
  /** Directives the form cannot read, by name; saving keeps them as written. */
  kept: string[];
  /**
   * Kept directives answer requests, so path rules, sign-in and address rules could not guard them. The target refuses
   * to change those three.
   */
  fixed: boolean;
}

export type FileIntent =
  | { kind: 'config'; revision: string; source: string }
  | { kind: 'restore'; revision: string; id: string };

export type ReadOnlyReason =
  | 'permission'
  | 'stopped'
  | 'service'
  | 'endpoint'
  | 'drift'
  | 'limit'
  | 'fileUnavailable'
  | 'unavailable';

export interface Caddyfile {
  source: string;
  revision: string;
  reason: ReadOnlyReason | null;
  backups: { id: string; time: number }[];
}

export interface FilePreview {
  token: string;
  /** The Caddyfile the target would write; the client diffs it against the one it loaded. */
  source: string;
  changed: boolean;
}

export type SiteIntent =
  | { kind: 'add'; spec: SiteSpec }
  | { kind: 'edit'; host: string; spec: SiteSpec }
  | { kind: 'remove'; host: string }
  | { kind: 'undo'; id: string };

export interface Site {
  host: string;
  https: number;
  kind: 'proxy' | 'file' | 'redirect' | 'custom' | 'dsh';
  target: string;
  /** The site block this address belongs to as the form reads it, without password hashes. */
  managed?: ManagedSpec;
  /** The block as written, with password hashes hidden and kept directives shown by name only. */
  config?: string;
  certificate?: { issuer: string; expires: number };
}

export type Intent = SiteIntent | FileIntent;

export interface Change {
  id: string;
  undoable: boolean;
  kind: SiteIntent['kind'];
  host: string;
  time: number;
  before: ManagedSpec | null;
  after: ManagedSpec | null;
  /** The blocks the target removes and writes, rendered by the target. */
  blocks: { before: string | null; after: string | null };
}

export interface LogEntry {
  time: number;
  host: string;
  code: 'event' | 'tls' | 'warn' | 'error';
  status?: number;
  reason?: string;
}

export type InstallBlocker = 'installUnsupported' | 'installPermission' | 'installConflict';
export type StartBlocker = 'startUnsupported' | 'startPermission' | 'startService' | 'service' | 'fileUnavailable';
export type InstallJob = { state: 'running' | 'done' } | { state: 'failed'; error: string };

/** Codes the server and the target scripts return as `error`, besides blockers and `validation:<line>`. */
export type ErrorCode =
  | 'invalid'
  | 'permission'
  | 'missing'
  | 'offline'
  | 'sshHostKey'
  | 'sshAuth'
  | 'sshDefaults'
  | 'python'
  | 'unavailable'
  | 'timeout'
  | 'limit'
  | 'stopped'
  | 'service'
  | 'endpoint'
  | 'fileUnavailable'
  | 'oneclick'
  | 'oneclickDownload'
  | 'oneclickIntegrity'
  | 'installFailed'
  | 'installCheck'
  | 'startUnsupported'
  | 'startService'
  | 'startPermission'
  | 'startFailed'
  | 'admin'
  | 'readonly'
  | 'stale'
  | 'drift'
  | 'duplicate'
  | 'reserved'
  | 'root'
  | 'password'
  | 'validation'
  | 'reload'
  | 'reloadOnly'
  | 'recovery'
  | 'busy'
  | 'unknown';

export interface Snapshot {
  state: 'running' | 'stopped' | 'file' | 'absent';
  installBlocker: InstallBlocker | null;
  start: { blocker: StartBlocker | null } | null;
  installation?: InstallJob;
  version: string;
  sites: Site[];
  logs: LogEntry[];
  changes: Change[];
  writable: boolean;
  fileReason: ReadOnlyReason | null;
}

export type Preview = Pick<Change, 'before' | 'after' | 'kind' | 'blocks'> & { token: string };

export type Command =
  | { action: 'devices' }
  | { action: 'install' | 'start' | 'file'; id: string }
  | { action: 'read'; id: string; section: Section }
  | { action: 'preview'; id: string; intent: Intent }
  | { action: 'apply'; id: string; token: string };
