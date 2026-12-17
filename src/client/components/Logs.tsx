import * as React from 'react';
import { Tag, IconFlatListOutlineRegular as Log } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { LogEntry } from '../../shared';
import { text } from '../locale';
import { Blank } from './Blank';
import { Row } from './Row';

function logTone({ status, code }: LogEntry) {
  if (status) return status >= 500 ? 'danger' : status >= 400 ? 'warning' : 'neutral';
  return code === 'error' ? 'danger' : code === 'warn' ? 'warning' : 'neutral';
}

export function Logs({ entries }: { entries: LogEntry[] }) {
  return entries.length ? (
    <>
      {entries.map((log, i) => (
        <Row
          key={i}
          icon={<Tag tone={logTone(log)}>{log.status ?? text.logs.code[log.code]}</Tag>}
          title={log.host || text.logs.service}
          caption={log.status ? text.logs.code[log.code] : null}
          time={log.time}
        />
      ))}
    </>
  ) : (
    <Blank icon={<Log size={24} />} text={text.logs.empty} />
  );
}
