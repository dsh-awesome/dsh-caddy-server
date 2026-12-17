import * as React from 'react';
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { text } from '../locale';
import { Alert } from './Alert';

export function Notice({ message, retry }: { message?: string; retry: () => void }) {
  return message ? (
    <div className="dsh-caddy-server-blank">
      <Alert message={message} retry={retry} />
    </div>
  ) : (
    <div className="dsh-caddy-server-blank" role="status" aria-label={text.common.loading}>
      <StateDot state="ongoing" size={16} />
    </div>
  );
}
