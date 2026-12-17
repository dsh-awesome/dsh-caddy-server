import { useEffect, useReducer, useState } from 'react';

import type { Command } from '../../shared';
import { request } from '../lib/request';
import { errorText } from '../locale';

type Query = Extract<Command, { action: 'read' | 'devices' }>;

export function useQuery<T>(command: Query | null, interval = 5_000) {
  const key = JSON.stringify(command);
  const [revision, refresh] = useReducer((n: number) => n + 1, 0);
  const [state, setState] = useState<{ key: string; value?: T; error?: string; missing?: boolean }>();

  useEffect(() => {
    if (!command) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let loading = false;

    const update = async () => {
      if (loading || signal.aborted || document.hidden) return;
      window.clearTimeout(timer);
      loading = true;
      try {
        const value = await request<T>(command, signal);
        if (!signal.aborted) setState({ key, value });
      } catch (e) {
        // A failed poll keeps the last good value so the page stays readable while offline.
        if (!signal.aborted)
          setState((prev) => ({
            key,
            value: prev?.key === key ? prev.value : undefined,
            error: errorText(e),
            missing: e === 'missing',
          }));
      } finally {
        loading = false;
        if (!signal.aborted) timer = window.setTimeout(update, interval);
      }
    };

    document.addEventListener('visibilitychange', update);
    void update();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [key, interval, revision]);

  const current = state?.key === key ? state : undefined;
  return { value: current?.value, error: current?.error, missing: current?.missing, refresh };
}
