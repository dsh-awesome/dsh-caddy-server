import * as React from 'react';
import { Button, IconChevronLeftOutlineMedium as Back, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Device, Intent, Preview, ManagedSpec } from '../../shared';
import { Diff } from '../components/Diff';
import { IconButton } from '../components/IconButton';
import { SiteForm } from '../components/SiteForm';
import { server } from '../lib/format';
import { request } from '../lib/request';
import { problems as check, toDraft, toSpec } from '../lib/site';
import { errorText, text } from '../locale';

/** Compares values whatever order their keys arrived in. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

/** Adds a site or edits a managed one on a page of its own, then previews the block it writes before applying it. */
export function SiteEditor({
  device,
  spec,
  back,
  saved,
}: {
  device: Device;
  /** The saved site; a new site has none. */
  spec?: ManagedSpec;
  back: () => void;
  saved: () => void;
}) {
  const [initial] = React.useState(() => toDraft(spec));
  const [draft, setDraft] = React.useState(initial);
  const [preview, setPreview] = React.useState<Preview>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [discard, setDiscard] = React.useState(false);
  const head = React.useRef<HTMLElement>(null);
  const problems = check(draft);
  const valid = !Object.keys(problems).length && (!spec || canonical(toSpec(draft)) !== canonical(toSpec(initial)));
  const dirty = canonical(draft) !== canonical(initial);
  const id = device.id;
  const address = server(device.address);
  const place = spec ? `${address} · ${spec.hosts[0]}` : address;

  // The page scrolls as a whole, so the form and its preview each start at the top.
  const step = !!preview;
  React.useEffect(() => {
    head.current?.closest('.dsh-caddy-server-page')?.scrollTo({ top: 0 });
  }, [step]);

  async function next() {
    if (busy || (!preview && !valid)) return;
    setBusy(true);
    setError('');
    try {
      if (preview) {
        await request({ action: 'apply', id, token: preview.token });
        saved();
        return;
      }
      const intent: Intent = spec
        ? { kind: 'edit', host: spec.hosts[0], spec: toSpec(draft) }
        : { kind: 'add', spec: toSpec(draft) };
      setPreview(await request<Preview>({ action: 'preview', id, intent }));
    } catch (e) {
      setError(errorText(e));
      if (preview) setPreview(undefined);
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    if (busy) return;
    if (preview) {
      setError('');
      setPreview(undefined);
    } else if (dirty) setDiscard(true);
    else back();
  }

  return (
    <>
      <header ref={head} className="dsh-caddy-server-head dsh-caddy-server-line" data-window-drag="">
        <IconButton label={text.common.back} icon={<Back size={18} />} onClick={leave} disabled={busy} />
        <div className="dsh-caddy-server-line dsh-caddy-server-editor-heading">
          <h1>{preview ? text.editor.preview : text.actions[spec ? 'edit' : 'add']}</h1>
          <span className="dsh-caddy-server-muted dsh-caddy-server-choice-label">{place}</span>
        </div>
      </header>
      <div className="dsh-caddy-server-site dsh-caddy-server-form">
        {preview ? (
          <Diff blocks={preview.blocks} />
        ) : (
          <SiteForm draft={draft} onChange={setDraft} problems={problems} editing={!!spec} disabled={busy} />
        )}
      </div>
      {/* Stays at the bottom of the window while the form scrolls, with any error from the target beside it. */}
      <div className="dsh-caddy-server-line dsh-caddy-server-confirm dsh-caddy-server-actionbar">
        {error && (
          <p className="dsh-caddy-server-error" role="alert">
            {error}
          </p>
        )}
        <Button size="sm" variant="outline" onClick={leave} disabled={busy}>
          {preview ? text.common.back : text.common.cancel}
        </Button>
        <Button size="sm" variant="primary" onClick={next} disabled={busy || (!preview && !valid)}>
          {busy
            ? preview
              ? text.editor.applying
              : text.editor.previewing
            : preview
              ? text.editor.apply
              : text.editor.preview}
        </Button>
      </div>
      {discard && (
        <Modal
          open
          title={text.editor.discard}
          description={text.common.unsaved}
          closeLabel={text.common.close}
          onClose={() => setDiscard(false)}
          footer={
            <>
              <Button variant="outline" data-modal-autofocus="" onClick={() => setDiscard(false)}>
                {text.common.cancel}
              </Button>
              <Button className="dsh-caddy-server-danger" variant="primary" onClick={back}>
                {text.common.discard}
              </Button>
            </>
          }
        >
          <div className="dsh-caddy-server-source">{place}</div>
        </Modal>
      )}
    </>
  );
}
