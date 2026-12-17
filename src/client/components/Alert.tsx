import * as React from 'react';
import { Button, IconWarningOutlineRegular as Warning } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { text } from '../locale';

export function Alert({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="dsh-caddy-server-alert">
      <Warning size={16} />
      <p role="alert">{message}</p>
      {retry && (
        <Button variant="outline" size="sm" onClick={retry}>
          {text.common.retry}
        </Button>
      )}
    </div>
  );
}
