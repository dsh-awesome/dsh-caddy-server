export const name = 'dsh-caddy-server';
export const apiPath = '/api/' + name;
/** Device id for the computer DSH runs on. */
export const localDevice = 'local';

export interface Device {
  id: string;
  address: string;
}

export type Section = 'sites' | 'certificates' | 'logs' | 'changes';

export type Rule = { host: string; port: number; https: number };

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
  diff: string;
  changed: boolean;
}

export type SiteIntent =
  | { kind: 'add' | 'edit'; rule: Rule }
  | { kind: 'remove'; host: string }
  | { kind: 'undo'; id: string };

export interface Site {
  host: string;
  https: number;
  kind: 'proxy' | 'file' | 'redirect' | 'custom' | 'dsh';
  target: string;
  managed?: Rule;
  /** The block the target writes for `managed`. */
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
  before: Rule | null;
  after: Rule | null;
  /** The blocks the target removes and writes, rendered by the target. */
  blocks: { before: string | null; after: string | null };
}

export interface LogEntry {
  time: number;
  host: string;
  code: 'event' | 'tls' | 'warn' | 'error';
  status?: number;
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
