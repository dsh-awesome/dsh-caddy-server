import * as React from 'react';
import {
  Button,
  CodeBlock,
  IconChevronLeftOutlineMedium as Back,
  IconChevronRightOutlineRegular as Next,
  IconListPenOutlineRegular as FileEdit,
  IconEditOutlineRegular as Edit,
  IconWarningOutlineRegular as Warning,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Snapshot, Device } from '../../shared';
import { Alert } from '../components/Alert';
import { Blank } from '../components/Blank';
import { toolbar } from '../components/Diff';
import type { Action } from '../components/Editor';
import { IconButton } from '../components/IconButton';
import { Logs } from '../components/Logs';
import { Notice } from '../components/Notice';
import { ReadOnlyHint } from '../components/ReadOnlyHint';
import { useQuery } from '../hooks/use-query';
import { address, certificate, daysLeft, server } from '../lib/format';
import { text } from '../locale';

function info(name: string, value: string) {
  return (
    <div className="dsh-caddy-server-info">
      <span>{name}</span>
      <span>{value}</span>
    </div>
  );
}

export function Detail({
  site: key,
  initial,
  tls,
  device,
  openFile,
  edit,
  back,
}: {
  /** Address of the site, as listed. */
  site: string;
  /** The snapshot the site was chosen from, shown until this page loads its own. */
  initial: Snapshot;
  /** Whether `initial` came from the certificates tab and already holds certificate data. */
  tls: boolean;
  device: Device;
  openFile: () => void;
  edit: (action: Action) => void;
  back: () => void;
}) {
  // The logs snapshot also carries the sites, so it is the only regular poll on this page.
  const logs = useQuery<Snapshot>({ action: 'read', section: 'logs', id: device.id }, 10_000);
  const data = logs.value ?? initial;
  const site = data.sites.find((s) => address(s) === key);
  const certs = useQuery<Snapshot>(
    tls || !site || site.https === 80 ? null : { action: 'read', section: 'certificates', id: device.id },
    60_000,
  );

  if (!site) {
    return (
      <Blank icon={<Warning size={24} />} text={text.sites.removed}>
        <Button variant="outline" size="sm" onClick={back}>
          {text.common.back}
        </Button>
      </Blank>
    );
  }

  const withCertificate = (tls ? initial : certs.value)?.sites.find((s) => address(s) === key);
  const rule = site.managed;

  return (
    <>
      <header className="dsh-caddy-server-head dsh-caddy-server-line" data-window-drag="">
        <IconButton label={text.common.back} icon={<Back size={18} />} onClick={back} />
        <h1>{key}</h1>
        {rule ? (
          <IconButton
            label={text.actions.edit}
            icon={<Edit size={16} />}
            onClick={() => edit({ kind: 'edit', spec: rule })}
          />
        ) : data.writable ? (
          <IconButton label={text.file.edit} icon={<FileEdit size={16} />} onClick={openFile} />
        ) : (
          <ReadOnlyHint reason={data.fileReason} />
        )}
      </header>
      <div className="dsh-caddy-server-properties dsh-caddy-server-group">
        {info(text.server.label, server(device.address))}
        {info(text.sites.kind[site.kind], site.target || text.common.none)}
        {site.https !== 80 &&
          info(
            text.sites.https,
            withCertificate
              ? [withCertificate.certificate?.issuer, certificate(daysLeft(withCertificate))].filter(Boolean).join(' ')
              : certs.error
                ? text.common.unavailable
                : certs.value
                  ? text.common.none
                  : text.common.loading,
          )}
        {site.config && (
          <details className="dsh-caddy-server-detail dsh-caddy-server-section">
            <summary>
              <span className="dsh-caddy-server-chevron">
                <Next size={14} />
              </span>
              {text.sites.viewConfig}
            </summary>
            <CodeBlock
              className="dsh-caddy-server-card"
              code={site.config}
              copyLabel={text.code.copy}
              copiedLabel={text.code.copied}
              toolbarLabels={toolbar()}
            />
          </details>
        )}
      </div>
      <div>
        <h3>{text.logs.recent}</h3>
        {logs.value && logs.error && <Alert message={logs.error} retry={logs.refresh} />}
        <div className="dsh-caddy-server-list">
          {logs.value ? (
            <Logs entries={logs.value.logs.filter((l) => l.host === site.host || l.host === key).slice(0, 5)} />
          ) : (
            <Notice message={logs.error} retry={logs.refresh} />
          )}
        </div>
      </div>
      {rule && (
        <div>
          <Button variant="outline" size="sm" onClick={() => edit({ kind: 'remove', spec: rule })}>
            {text.actions.remove}
          </Button>
        </div>
      )}
    </>
  );
}
