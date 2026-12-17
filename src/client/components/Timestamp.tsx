import * as React from 'react';
import { Tooltip, IconClockOutlineRegular as Clock } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { when, type TimeFormat } from '../lib/format';

export function Timestamp({ time, format }: { time: number; format?: TimeFormat }) {
  const date = new Date(time * 1000);
  if (!Number.isFinite(date.getTime())) return null;
  const stamp = (
    <time className="dsh-caddy-server-muted dsh-caddy-server-time" dateTime={date.toISOString()}>
      <Clock size={13} />
      {when(time, format)}
    </time>
  );
  return format === 'compact' ? (
    <Tooltip label={when(time)} side="top" delayMs={300} portal>
      {stamp}
    </Tooltip>
  ) : (
    stamp
  );
}
