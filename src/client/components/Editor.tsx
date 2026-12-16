import * as React from 'react';
import {
  Button,
  Input,
  Modal,
  IconTerminalOutlineRegular as Terminal,
  IconWarningOutlineRegular as Warning,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import {
  address,
  validHost,
  validPort,
  type Intent,
  type Preview,
  type Rule,
  type Device,
  type Change,
} from '../../shared';
import { config, when } from '../lib/format';
import { request } from '../lib/request';
import { errorText, text } from '../locale';

export type Action =
  | { kind: 'add' }
  | { kind: 'edit' | 'remove'; rule: Rule }
  | { kind: 'history'; change: Change; latest: boolean };

function submitLabel(preview: Preview | undefined, history: Change | null) {
  if (!preview) return history ? text.previewUndo : text.preview;
  if (preview.kind === 'undo') return text.undo;
  return preview.after ? text.apply : text.remove;
}

function isPort(value: string) {
  return /^[1-9]\d{0,4}$/.test(value) && validPort(+value);
}

export function Editor({
  action,
  device,
  close,
  saved,
}: {
  action: Action;
  device: Device;
  close: () => void;
  saved: () => void;
}) {
  const original = 'rule' in action ? action.rule : null;
  const past = action.kind === 'history' ? action.change : null;
  const [host, setHost] = React.useState(original?.host ?? '');
  const [backend, setBackend] = React.useState(original?.port.toString() ?? '');
  const [https, setHttps] = React.useState(original?.https.toString() ?? '443');
  const [preview, setPreview] = React.useState<Preview>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [advanced, setAdvanced] = React.useState(!!original && original.https !== 443);
  const name = host.trim().toLowerCase();
  const publicPort = https || '443';
  const portError = !isPort(backend) ? text.invalidPort : backend === publicPort ? text.samePort : '';
  const valid =
    validHost(name) &&
    !portError &&
    isPort(publicPort) &&
    (!original || +backend !== original.port || +publicPort !== original.https);
  const editing = action.kind === 'edit' || action.kind === 'add';
  const title = preview ? text.preview : text[action.kind === 'history' ? action.change.kind : action.kind];
  const id = device.id;
  const diff = preview ?? past;
  const site = diff?.after ?? diff?.before;

  async function next() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (preview) {
        await request({ action: 'apply', id, token: preview.token });
        saved();
        return;
      }
      const intent: Intent =
        action.kind === 'history'
          ? { kind: 'undo', id: action.change.id }
          : action.kind === 'remove'
            ? { kind: 'remove', host: action.rule.host }
            : { kind: action.kind, rule: { host: name, port: +backend, https: +publicPort } };
      setPreview(await request<Preview>({ action: 'preview', id, intent }));
    } catch (e) {
      setError(errorText(e));
      if (preview) setPreview(undefined);
    } finally {
      setBusy(false);
    }
  }

  function back() {
    if (busy) return;
    if (preview) {
      setError('');
      setPreview(undefined);
    } else close();
  }

  const footer = (
    <>
      <Button variant="outline" size="md" onClick={back} disabled={busy}>
        {preview ? text.back : text.cancel}
      </Button>
      {(action.kind !== 'history' || action.latest) && (
        <Button variant="primary" size="md" onClick={next} disabled={busy || (!preview && editing && !valid)}>
          {busy ? text.busy : submitLabel(preview, past)}
        </Button>
      )}
    </>
  );
  return (
    <Modal
      open
      title={title}
      onClose={() => {
        if (!busy) close();
      }}
      closeLabel={text.close}
      footer={footer}
    >
      <div className="cc-root cc-form">
        <div className="cc-source">
          <Terminal size={15} />
          {device.address}
          {site && <span>{address(site)}</span>}
        </div>
        {diff ? (
          <>
            <pre className="cc-code">
              {diff.before && <span className="cc-minus">{config(diff.before, '− ')}</span>}
              {diff.after && <span className="cc-plus">{config(diff.after, '+ ')}</span>}
            </pre>
            {preview ? (
              <div className="cc-source">
                <Warning size={15} />
                {preview.after ? text.publish : text.unpublish}
              </div>
            ) : (
              past && when(past.time)
            )}
          </>
        ) : action.kind === 'remove' ? (
          <div>{address(action.rule)}</div>
        ) : (
          <>
            <label>
              {text.domain}
              <Input
                autoFocus={!original}
                value={host}
                disabled={!!original || busy}
                autoComplete="off"
                spellCheck={false}
                placeholder="app.example.com"
                onChange={(e) => setHost(e.target.value)}
              />
              {name && !validHost(name) && <small>{text.invalidDomain}</small>}
            </label>
            <label>
              {text.port}
              <Input
                autoFocus={!!original}
                disabled={busy}
                inputMode="numeric"
                value={backend}
                placeholder="3000"
                onChange={(e) => setBackend(e.target.value)}
              />
              {backend && portError && <small>{portError}</small>}
            </label>
            <details className="cc-detail" open={advanced} onToggle={(e) => setAdvanced(e.currentTarget.open)}>
              <summary>
                {text.advanced}
                {publicPort !== '443' && !advanced && <span className="cc-muted"> HTTPS {publicPort}</span>}
              </summary>
              <label>
                {text.https}
                <Input
                  disabled={busy}
                  placeholder="443"
                  inputMode="numeric"
                  value={https}
                  onChange={(e) => setHttps(e.target.value)}
                />
                {!isPort(publicPort) && <small>{text.invalidPort}</small>}
              </label>
            </details>
          </>
        )}
        {error && <small role="alert">{error}</small>}
      </div>
    </Modal>
  );
}
