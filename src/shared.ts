export const name = 'dsh-caddy-server';
export const apiPath = '/api/' + name;

export interface Device {
  id: string;
  address: string;
}

export type Section = 'sites' | 'certificates' | 'logs' | 'changes';

export type Rule = { host: string; port: number; https: number };

export type Intent =
  | { kind: 'add' | 'edit'; rule: Rule }
  | { kind: 'remove'; host: string }
  | { kind: 'undo'; id: string };

export interface Site {
  host: string;
  https: number;
  kind: 'proxy' | 'file' | 'redirect' | 'custom' | 'dsh';
  target: string;
  managed?: Rule;
  certificate?: { issuer: string; expires: number };
}

export interface Change {
  id: string;
  kind: Intent['kind'];
  host: string;
  time: number;
  before: Rule | null;
  after: Rule | null;
}

export interface LogEntry {
  time: number;
  host: string;
  code: 'event' | 'tls' | 'warn' | 'error';
  status?: number;
}

export interface Snapshot {
  state: 'running' | 'stopped' | 'file' | 'absent' | 'legacy';
  version: string;
  sites: Site[];
  logs: LogEntry[];
  changes: Change[];
  writable: boolean;
}

export type Preview = Pick<Change, 'before' | 'after' | 'kind'> & { token: string };

export type Command =
  | { action: 'devices' }
  | { action: 'read'; id: string; section: Section }
  | { action: 'preview'; id: string; intent: Intent }
  | { action: 'apply'; id: string; token: string };

export function validHost(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)
  );
}

export function validPort(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 65535;
}

export function address({ host, https }: Pick<Rule, 'host' | 'https'>) {
  return https === 443 ? host : `${host}:${https}`;
}
