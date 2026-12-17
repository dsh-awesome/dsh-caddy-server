import * as React from 'react';
import {
  Button,
  Modal,
  Tooltip,
  IconFollowsystemOutlineRegular as Monitor,
  IconPlayOutlineRegular as Play,
  IconTerminalOutlineRegular as Terminal,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { localDevice, type Device, type InstallBlocker, type StartBlocker } from '../../shared';
import { server } from '../lib/format';
import { request } from '../lib/request';
import { errorText, text } from '../locale';

interface Props {
  action: 'install' | 'start';
  device: Device;
  blocker: InstallBlocker | StartBlocker | null;
  refresh: () => void;
  onSuccess?: () => void;
}

export function ServiceButton({ action, device, blocker, refresh, onSuccess }: Props) {
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState('');
  const labels = text[action];

  async function confirm() {
    if (pending || blocker) return;
    setPending(true);
    try {
      await request({ action, id: device.id });
      onSuccess?.();
      setOpen(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(false);
      refresh();
    }
  }

  const start = action === 'start';
  const trigger = (
    <Button
      variant={start ? 'ghost' : 'primary'}
      size="sm"
      className={start ? 'dsh-caddy-server-start' : undefined}
      aria-label={start ? labels.action : undefined}
      disabled={pending || !!blocker}
      onClick={() => {
        setError('');
        setOpen(true);
      }}
    >
      {start ? <Play size={16} /> : labels.action}
    </Button>
  );

  if (blocker) {
    return (
      <Tooltip label={errorText(blocker)} side="bottom" delayMs={300} maxWidth={280} portal openOnClick>
        <span className="dsh-caddy-server-service-hint" role="group" aria-label={labels.action} tabIndex={0}>
          {trigger}
        </span>
      </Tooltip>
    );
  }

  return (
    <>
      {start ? (
        <Tooltip label={labels.action} side="bottom" delayMs={300} portal>
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      <Modal
        open={open}
        title={labels.title}
        description={labels.description}
        closeLabel={text.common.close}
        backdropBlur={false}
        onClose={() => !pending && setOpen(false)}
        footer={
          <>
            <Button variant="outline" data-modal-autofocus="" disabled={pending} onClick={() => setOpen(false)}>
              {text.common.cancel}
            </Button>
            <Button variant="primary" disabled={pending} onClick={confirm}>
              {pending ? labels.pending : labels.action}
            </Button>
          </>
        }
      >
        <div className="dsh-caddy-server-root">
          <div className="dsh-caddy-server-source">
            {device.id === localDevice ? <Monitor size={14} /> : <Terminal size={14} />}
            <span className="dsh-caddy-server-choice-label">{server(device.address)}</span>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      </Modal>
    </>
  );
}
