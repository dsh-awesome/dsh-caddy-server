import * as React from 'react';
import {
  Button,
  Input,
  Modal,
  IconFollowsystemOutlineRegular as Monitor,
  IconTerminalOutlineRegular as Terminal,
  IconWarningOutlineRegular as Warning,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { localDevice, type Intent, type Preview, type Rule, type Device, type Change } from '../../shared';
import { address, server } from '../lib/format';
import { request } from '../lib/request';
import { errorText, text } from '../locale';
import { Timestamp } from './Timestamp';

export type Action = { kind: 'add' } | { kind: 'edit' | 'remove'; rule: Rule } | { kind: 'undo'; change: Change };

function submitLabel(preview: Preview | undefined, past: Change | null) {
  if (!preview) return past ? text.editor.previewUndo : text.editor.preview;
  if (preview.kind === 'undo') return text.actions.undo;
  return preview.after ? text.editor.apply : text.actions.remove;
}

function isPort(value: string) {
  return /^[1-9]\d{0,4}$/.test(value) && +value <= 65535;
}

// The same pattern manage.py enforces on the target.
function validHost(value: string) {
  return value.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value);
}

/** Marks every line of a configuration block as removed or added. */
function prefixed(block: string, prefix: string) {
  return block
    .replace(/\n$/, '')
    .split('\n')
    .map((line) => prefix + line)
    .join('\n');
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
  const past = action.kind === 'undo' ? action.change : null;
  const [host, setHost] = React.useState(original?.host ?? '');
  const [backend, setBackend] = React.useState(original?.port.toString() ?? '');
  const [https, setHttps] = React.useState(original?.https.toString() ?? '443');
  const [preview, setPreview] = React.useState<Preview>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [advanced, setAdvanced] = React.useState(!!original && original.https !== 443);
  const name = host.trim().toLowerCase();
  const publicPort = https || '443';
  const domainInvalid = !!name && !validHost(name);
  const httpsInvalid = !isPort(publicPort);
  const portError = !isPort(backend) ? text.editor.invalidPort : backend === publicPort ? text.editor.samePort : '';
  const valid =
    !!name &&
    !domainInvalid &&
    !portError &&
    !httpsInvalid &&
    (!original || +backend !== original.port || +publicPort !== original.https);
  const editing = action.kind === 'edit' || action.kind === 'add';
  const title =
    preview?.kind === 'undo'
      ? text.editor.undoTitle
      : preview?.kind === 'remove' || action.kind === 'remove'
        ? text.editor.removeTitle
        : preview
          ? text.editor.preview
          : text.actions[action.kind === 'undo' ? action.change.kind : action.kind];
  const id = device.id;
  const diff = preview ?? past;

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
        action.kind === 'undo'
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
      <Button
        variant="outline"
        size="md"
        onClick={back}
        disabled={busy}
        data-modal-autofocus={editing ? undefined : ''}
      >
        {preview ? text.common.back : text.common.cancel}
      </Button>
      {(!past || past.undoable) && (
        <Button
          className={preview?.kind === 'remove' ? 'dsh-caddy-server-danger' : undefined}
          variant="primary"
          size="md"
          onClick={next}
          disabled={busy || (!preview && editing && !valid)}
        >
          {busy ? (preview ? text.editor.applying : text.editor.previewing) : submitLabel(preview, past)}
        </Button>
      )}
    </>
  );
  return (
    <Modal
      open
      className="dsh-caddy-server-dialog"
      title={title}
      onClose={() => {
        if (!busy) close();
      }}
      closeLabel={text.common.close}
      footer={footer}
    >
      <div className="dsh-caddy-server-root dsh-caddy-server-form">
        <div className="dsh-caddy-server-source">
          {device.id === localDevice ? <Monitor size={14} /> : <Terminal size={14} />}
          <span className="dsh-caddy-server-choice-label">{server(device.address)}</span>
        </div>
        {diff ? (
          <>
            <pre className="dsh-caddy-server-code">
              {diff.blocks.before && (
                <span className="dsh-caddy-server-minus">{prefixed(diff.blocks.before, '− ')}</span>
              )}
              {diff.blocks.after && <span className="dsh-caddy-server-plus">{prefixed(diff.blocks.after, '+ ')}</span>}
            </pre>
            {preview && !preview.after && (
              <div className="dsh-caddy-server-source">
                <Warning size={14} />
                {text.editor.unpublish}
              </div>
            )}
            {!preview && past && <Timestamp time={past.time} />}
          </>
        ) : action.kind === 'remove' ? (
          <>
            <div>{address(action.rule)}</div>
            <div className="dsh-caddy-server-source">
              <Warning size={14} />
              {text.editor.unpublish}
            </div>
          </>
        ) : (
          <>
            <label>
              {text.editor.domain}
              <Input
                data-modal-autofocus={original ? undefined : ''}
                aria-invalid={domainInvalid}
                value={host}
                disabled={!!original || busy}
                autoComplete="off"
                spellCheck={false}
                placeholder="app.example.com"
                onChange={(e) => setHost(e.target.value)}
              />
              {domainInvalid && <small>{text.editor.invalidDomain}</small>}
            </label>
            <label>
              {text.editor.port}
              <Input
                data-modal-autofocus={original ? '' : undefined}
                aria-invalid={!!backend && !!portError}
                disabled={busy}
                inputMode="numeric"
                value={backend}
                placeholder="3000"
                onChange={(e) => setBackend(e.target.value)}
              />
              {backend && portError && <small>{portError}</small>}
            </label>
            <details
              className="dsh-caddy-server-detail"
              open={advanced}
              onToggle={(e) => setAdvanced(e.currentTarget.open)}
            >
              <summary>
                {text.editor.advanced}
                {publicPort !== '443' && !advanced && (
                  <span className="dsh-caddy-server-muted">
                    {' '}
                    {text.sites.https} {publicPort}
                  </span>
                )}
              </summary>
              <label>
                {text.editor.https}
                <Input
                  disabled={busy}
                  aria-invalid={httpsInvalid}
                  placeholder="443"
                  inputMode="numeric"
                  value={https}
                  onChange={(e) => setHttps(e.target.value)}
                />
                {httpsInvalid && <small>{text.editor.invalidPort}</small>}
              </label>
            </details>
          </>
        )}
        {error && <small role="alert">{error}</small>}
      </div>
    </Modal>
  );
}
