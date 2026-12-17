import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';

import { localDevice, type Device, type ErrorCode } from '../shared';
import inspect from './probe.py';
import manage from './manage.py';
import caddyfile from './caddyfile.py';
import install from './install.py';

export interface MultiServer {
  list(): Device[];
  exec(
    id: string,
    command: string,
    signal: AbortSignal,
    input: string,
  ): Promise<{ stdout: string; exitCode: number | null; truncated: boolean }>;
}

export class Failure extends Error {}

export function check(value: unknown, code: ErrorCode): asserts value {
  if (!value) throw new Failure(code);
}

const exec = promisify(execFile);

async function local(input: string, signal: AbortSignal) {
  const proc = exec('python3', ['-I', '-B', '-'], {
    signal,
    maxBuffer: 512 * 1024,
    env: {
      PATH: `${process.env.PATH ?? ''}:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin`,
      LANG: 'C.UTF-8',
      HOME: process.env.HOME,
    },
  });
  proc.child.stdin?.on('error', () => {}).end(input);
  return (await proc).stdout;
}

async function remote(service: MultiServer | undefined, id: string, input: string, signal: AbortSignal) {
  check(service, 'missing');
  const result = await service.exec(id, 'python3 -I -B -', signal, input);
  check(!result.truncated, 'limit');
  check(result.exitCode !== 127, 'python');
  check(result.exitCode === 0, 'unavailable');
  return result.stdout;
}

// Only the target fetches oneclick. The client supplies data, never source.
export async function run(service: MultiServer | undefined, id: string, task: object, signal: AbortSignal) {
  const payload = deflateSync(JSON.stringify(task)).toString('base64');
  const worker = 'action' in task && task.action === 'install' ? install : `${manage}\n${caddyfile}`;
  const input = `${inspect}\n${worker}\nmain(json.loads(zlib.decompress(base64.b64decode('${payload}'))))\n`;
  let stdout;
  try {
    stdout = id === localDevice ? await local(input, signal) : await remote(service, id, input, signal);
  } catch (e) {
    if (signal.aborted) throw new Failure('timeout');
    if (e instanceof Failure) throw e;
    const code = (e as { code?: string })?.code;
    if (id === localDevice) {
      if (code === 'ENOENT') throw new Failure('python');
      if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') throw new Failure('limit');
      throw new Failure('unavailable');
    }
    throw new Failure(
      code && ['missing', 'sshHostKey', 'sshAuth', 'sshDefaults', 'timeout', 'limit'].includes(code) ? code : 'offline',
    );
  }

  let output;
  try {
    output = JSON.parse(stdout);
  } catch {
    throw new Failure('unavailable');
  }
  if (output?.error) throw new Failure(output.error);
  check(output && typeof output === 'object', 'unavailable');
  return output;
}
