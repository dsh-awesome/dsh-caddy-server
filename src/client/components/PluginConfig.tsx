import * as React from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { text } from '../locale';

export function PluginConfig({ open }: { open: () => void }) {
  return (
    <div className="dsh-caddy-server-plugin">
      <p>{text.pluginPage}</p>
      <Button variant="outline" size="sm" onClick={open}>
        {text.common.open}
      </Button>
    </div>
  );
}
