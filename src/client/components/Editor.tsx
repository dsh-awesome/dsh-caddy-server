import * as React from 'react';
import {
  Button,
  Modal,
  IconFollowsystemOutlineRegular as Monitor,
  IconTerminalOutlineRegular as Terminal,
  IconWarningOutlineRegular as Warning,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import {
  localDevice,
  type Intent,
  type Preview,
  type ManagedSpec,
  type SiteSpec,
  type Device,
  type Change,
} from '../../shared';
import { server } from '../lib/format';
import { request } from '../lib/request';
import { errorText, text } from '../locale';
import { Diff } from './Diff';
import { Timestamp } from './Timestamp';

export type Action =
  | { kind: 'add' }
  | { kind: 'edit'; spec: ManagedSpec }
  | { kind: 'remove'; spec: ManagedSpec }
  | { kind: 'undo'; change: Change };

/** The addresses a site answers on, as one line. */
function addresses(spec: SiteSpec) {
  const suffix = spec.port === (spec.http ? 80 : 443) ? '' : `:${spec.port}`;
  const hosts = spec.www ? [...spec.hosts, `www.${spec.hosts[0]}`] : spec.hosts;
  return hosts.map((host) => host + suffix).join(', ');
}

/** Confirms removing a site or undoing a change; both take a site off or put an old one back, so they ask first. */
export function Editor({
  action,
  device,
  close,
  saved,
}: {
  action: Extract<Action, { kind: 'remove' | 'undo' }>;
  device: Device;
  close: () => void;
  saved: () => void;
}) {
  const past = action.kind === 'undo' ? action.change : null;
  const [preview, setPreview] = React.useState<Preview>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const title =
    preview?.kind === 'undo'
      ? text.editor.undoTitle
      : action.kind === 'remove'
        ? text.editor.removeTitle
        : text.actions[action.change.kind];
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
          : { kind: 'remove', host: action.spec.hosts[0] };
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

  // A long diff scrolls, so a message at its end could sit out of view; the footer is always visible.
  const footer = (
    <>
      {error && (
        <small role="alert" className="dsh-caddy-server-footer-error">
          {error}
        </small>
      )}
      <Button variant="outline" size="md" onClick={back} disabled={busy} data-modal-autofocus="">
        {preview ? text.common.back : text.common.cancel}
      </Button>
      {(!past || past.undoable) && (
        <Button
          className={action.kind === 'remove' ? 'dsh-caddy-server-danger' : undefined}
          variant="primary"
          size="md"
          onClick={next}
          disabled={busy}
        >
          {busy
            ? preview
              ? text.editor.applying
              : text.editor.previewing
            : !preview
              ? past
                ? text.editor.previewUndo
                : text.editor.preview
              : preview.kind === 'undo'
                ? text.actions.undo
                : text.actions.remove}
        </Button>
      )}
    </>
  );
  return (
    <Modal
      open
      className="dsh-caddy-server-dialog"
      contentClassName="dsh-caddy-server-scroll"
      title={title}
      onClose={() => {
        if (!busy) close();
      }}
      closeLabel={text.common.close}
      footer={footer}
    >
      <div className="dsh-caddy-server-root">
        <div className="dsh-caddy-server-source">
          {device.id === localDevice ? <Monitor size={14} /> : <Terminal size={14} />}
          <span className="dsh-caddy-server-choice-label">{server(device.address)}</span>
        </div>
        {diff ? <Diff blocks={diff.blocks} /> : action.kind === 'remove' && <div>{addresses(action.spec)}</div>}
        {(action.kind === 'remove' || preview?.after === null) && (
          <div className="dsh-caddy-server-source">
            <Warning size={14} />
            {text.editor.unpublish}
          </div>
        )}
        {!preview && past && <Timestamp time={past.time} />}
      </div>
    </Modal>
  );
}
