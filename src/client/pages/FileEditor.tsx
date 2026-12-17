import * as React from 'react';
import {
  Button,
  IconChevronLeftOutlineMedium as Back,
  IconClockOutlineRegular as History,
  Menu,
  Modal,
  StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Caddyfile, Device, FileIntent, FilePreview } from '../../shared';
import { IconButton } from '../components/IconButton';
import { Notice } from '../components/Notice';
import { ReadOnlyHint } from '../components/ReadOnlyHint';
import { Timestamp } from '../components/Timestamp';
import { server, when } from '../lib/format';
import { request } from '../lib/request';
import { errorText, text } from '../locale';

export function FileEditor({ device, back }: { device: Device; back: () => void }) {
  const [file, setFile] = React.useState<Caddyfile>();
  const [draft, setDraft] = React.useState('');
  const editor = React.useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = React.useState<FilePreview & { backup: string }>();
  const [error, setError] = React.useState<{ message: string; invalid?: boolean }>();
  const errorId = React.useId();
  const [notice, setNotice] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [discard, setDiscard] = React.useState(false);
  const [backups, setBackups] = React.useState(false);
  const backupAnchor = React.useRef<HTMLButtonElement>(null);
  const [revision, reload] = React.useReducer((v: number) => v + 1, 0);
  const id = device.id;
  const address = server(device.address);
  const dirty = file && draft !== file.source;
  const selectedBackup = preview?.backup && file?.backups.find((entry) => entry.id === preview.backup);

  // Never poll over a draft or load file contents in the background.
  React.useEffect(() => {
    const stop = new AbortController();
    setError(undefined);
    request<Caddyfile>({ action: 'file', id }, stop.signal).then(
      (current) => {
        if (stop.signal.aborted) return;
        setFile(current);
        setDraft(current.source);
      },
      (e) => {
        if (!stop.signal.aborted) setError({ message: errorText(e) });
      },
    );
    return () => stop.abort();
  }, [id, revision]);

  async function validate(backup = '') {
    if (!file || file.reason || busy) return;
    setBusy(true);
    setError(undefined);
    setNotice('');
    try {
      const intent: FileIntent = backup
        ? { kind: 'restore', id: backup, revision: file.revision }
        : { kind: 'config', source: draft, revision: file.revision };
      const result = await request<FilePreview>({ action: 'preview', id, intent });
      setPreview({ ...result, backup });
    } catch (e) {
      const line = typeof e === 'string' && /^validation:(\d+)$/.exec(e);
      const invalid = !backup && (!!line || e === 'validation' || e === 'oneclick' || e === 'admin' || e === 'limit');
      setError({ message: errorText(e), invalid });
      if (!backup && line && editor.current) {
        const input = editor.current;
        const lines = input.value.split('\n');
        const index = Number(line[1]) - 1;
        const start = lines.slice(0, index).reduce((sum, value) => sum + value.length + 1, 0);
        input.focus();
        input.setSelectionRange(start, start + (lines[index]?.length ?? 0));
        input.scrollTop = Math.max(0, index * parseFloat(getComputedStyle(input).lineHeight) - input.clientHeight / 2);
      }
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!preview || busy) return;
    setBusy(true);
    try {
      await request({ action: 'apply', id, token: preview.token });
      setNotice(!preview.changed ? text.file.reloaded : preview.backup ? text.file.restored : text.file.saved);
      setFile(undefined);
      setPreview(undefined);
      reload();
    } catch (e) {
      setError({ message: errorText(e) });
      setPreview(undefined);
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    if (busy) return;
    if (preview) {
      setPreview(undefined);
      setError(undefined);
    } else if (dirty) setDiscard(true);
    else back();
  }

  return (
    <>
      <header className="dsh-caddy-server-head dsh-caddy-server-line" data-window-drag="">
        <IconButton label={text.common.back} icon={<Back size={18} />} onClick={leave} disabled={busy} />
        <div className="dsh-caddy-server-line dsh-caddy-server-editor-heading">
          <h1>{text.file.name}</h1>
          <span className="dsh-caddy-server-muted dsh-caddy-server-choice-label">{text.file.location(address)}</span>
        </div>
        {file?.reason && <ReadOnlyHint reason={file.reason} />}
        {file && !file.reason && !!file.backups.length && (
          <Menu
            open={backups}
            portal
            align="end"
            anchorRef={backupAnchor}
            anchor={
              <IconButton
                ref={backupAnchor}
                label={text.file.backups}
                icon={<History size={16} />}
                disabled={busy || !!dirty || !!preview}
                aria-haspopup="menu"
                aria-expanded={backups}
                onClick={() => setBackups(!backups)}
              />
            }
            items={file.backups.map(({ id, time }) => ({ id, label: when(time, 'full') }))}
            onSelect={(id) => {
              setBackups(false);
              void validate(id);
            }}
            onClose={() => setBackups(false)}
          />
        )}
      </header>
      {!file ? (
        <Notice message={error?.message} retry={reload} />
      ) : (
        <>
          {preview?.changed ? (
            <pre className="dsh-caddy-server-code dsh-caddy-server-file">
              {preview.diff.split('\n').map((line, i) => (
                <span
                  key={i}
                  className={
                    line.startsWith('+')
                      ? 'dsh-caddy-server-plus'
                      : line.startsWith('-')
                        ? 'dsh-caddy-server-minus'
                        : undefined
                  }
                >
                  {line}
                  {'\n'}
                </span>
              ))}
            </pre>
          ) : (
            <textarea
              ref={editor}
              wrap="off"
              className="dsh-caddy-server-code dsh-caddy-server-file"
              aria-label={text.file.name}
              aria-invalid={error?.invalid}
              aria-describedby={error ? errorId : undefined}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              readOnly={!!file.reason || busy}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setPreview(undefined);
                setError(undefined);
                setNotice('');
              }}
            />
          )}
          {!file.reason && (
            <div className="dsh-caddy-server-line dsh-caddy-server-confirm">
              {error ? (
                <p id={errorId} className="dsh-caddy-server-error" role={error.invalid ? 'status' : 'alert'}>
                  {error.message}
                </p>
              ) : preview || notice ? (
                <div className="dsh-caddy-server-feedback" role="status">
                  <StateDot state="done" size={6} />
                  {preview ? text.file.valid : notice}
                  {selectedBackup && <Timestamp time={selectedBackup.time} format="full" />}
                </div>
              ) : null}
              {preview ? (
                <>
                  <Button size="sm" variant="outline" onClick={leave} disabled={busy}>
                    {text.common.cancel}
                  </Button>
                  <Button size="sm" variant="primary" onClick={apply} disabled={busy}>
                    {busy
                      ? text.file.reloading
                      : !preview.changed
                        ? text.file.reload
                        : preview.backup
                          ? text.file.restore
                          : text.file.save}
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="primary" disabled={busy || !draft.trim()} onClick={() => validate()}>
                  {busy ? text.file.validating : text.file.check}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {discard && (
        <Modal
          open
          title={text.file.discard}
          description={text.file.discardDescription}
          closeLabel={text.common.close}
          onClose={() => setDiscard(false)}
          footer={
            <>
              <Button variant="outline" data-modal-autofocus="" onClick={() => setDiscard(false)}>
                {text.common.cancel}
              </Button>
              <Button className="dsh-caddy-server-danger" variant="primary" onClick={back}>
                {text.file.discardAction}
              </Button>
            </>
          }
        >
          <div className="dsh-caddy-server-source">{address}</div>
        </Modal>
      )}
    </>
  );
}
