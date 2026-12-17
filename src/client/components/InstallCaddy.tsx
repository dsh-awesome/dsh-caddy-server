import * as React from 'react';
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Device, Snapshot } from '../../shared';
import { errorText, text } from '../locale';
import { Alert } from './Alert';
import { Blank } from './Blank';
import { CaddyIcon } from './CaddyIcon';
import { ServiceButton } from './ServiceButton';

interface Props {
  device: Device;
  data: Snapshot;
  refresh: () => void;
}

export function InstallCaddy({ device, data, refresh }: Props) {
  const [submitted, setSubmitted] = React.useState<Snapshot>();
  const { installation, installBlocker } = data;

  if (installation?.state === 'running' || submitted === data) {
    return (
      <div className="dsh-caddy-server-blank" role="status" aria-label={text.install.running}>
        <StateDot state="ongoing" size={16} />
        {text.install.running}
      </div>
    );
  }

  return (
    <Blank icon={<CaddyIcon size={24} />} text={text.server.status.absent}>
      {!installBlocker && installation?.state === 'failed' && <Alert message={errorText(installation.error)} />}
      <ServiceButton
        action="install"
        device={device}
        blocker={installBlocker}
        refresh={refresh}
        onSuccess={() => setSubmitted(data)}
      />
    </Blank>
  );
}
