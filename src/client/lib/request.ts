import { apiPath, type Command } from '../../shared';

export async function request<T>(command: Command, stop?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(command.action === 'apply' || command.action === 'start' ? 95_000 : 30_000);
  try {
    const response = await fetch(new URL(apiPath.slice(1), document.baseURI), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-DSH-Caddy': '1' },
      body: JSON.stringify(command),
      signal: stop ? AbortSignal.any([timeout, stop]) : timeout,
      redirect: 'error',
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || result?.error) throw result?.error || 'unavailable';
    return result;
  } catch (e) {
    if (command.action === 'apply' && (typeof e !== 'string' || ['offline', 'timeout', 'unavailable'].includes(e)))
      throw 'unknown';
    throw timeout.aborted ? 'timeout' : e;
  }
}
