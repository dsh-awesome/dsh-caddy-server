import * as React from 'react';
import {
  Button,
  StateDot,
  Tag,
  IconClockOutlineRegular as History,
  IconFlatListOutlineRegular as Log,
  IconFolderCloseRegular as Folder,
  IconRightUpOutlineRegular as Redirect,
  IconSearchOutlineRegular as Search,
  IconShieldOutlineRegular as Shield,
  PermissionIconReadOnlyRegular as ReadOnly,
  IconGlobeOutlineRegular as Globe,
  IconChevronLeftOutlineMedium as Back,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { address, type LogEntry, type Site, type Snapshot, type Section, type Device } from '../../shared';
import type { Action } from '../components/Editor';
import { Row, Blank, Info, Notice } from '../components/Rows';
import { useQuery } from '../hooks/useQuery';
import { config } from '../lib/format';
import { text } from '../locale';

function daysLeft(site: Site) {
  return site.certificate ? (site.certificate.expires * 1000 - Date.now()) / 86_400_000 : undefined;
}

function certificate(days?: number) {
  if (days === undefined) return text.unavailable;
  return days <= 0 ? text.expired : text.expires(Math.ceil(days));
}

const logCodes = { event: 'EVT', tls: 'TLS', warn: 'WRN', error: 'ERR' };

function logTone({ status, code }: LogEntry) {
  if (status) return status >= 500 ? 'danger' : status >= 400 ? 'warning' : 'neutral';
  return code === 'error' ? 'danger' : code === 'warn' ? 'warning' : 'neutral';
}

function Logs({ entries }: { entries: LogEntry[] }) {
  return entries.length ? (
    <>
      {entries.map((log, i) => (
        <Row
          key={i}
          icon={<Tag tone={logTone(log)}>{log.status ?? logCodes[log.code]}</Tag>}
          title={log.host || 'Caddy'}
          caption={log.status || log.code !== 'tls' ? text[log.code] : null}
          time={log.time}
        />
      ))}
    </>
  ) : (
    <Blank icon={<Log size={22} />} text={text.noLogs} />
  );
}

interface Props {
  data: Snapshot;
  section: Section;
  query: string;
  edit: (action: Action) => void;
  select: (value: string) => void;
}

export function Sites({ data, section, query, edit, select }: Props) {
  const term = query.trim().toLowerCase();
  const matches = (...fields: (string | number)[]) => fields.join(' ').toLowerCase().includes(term);
  const noMatches = <Blank icon={<Search size={22} />} text={text.noMatches} />;

  if (section === 'logs') {
    const logs = data.logs.filter(({ host, status, code }) =>
      matches(host, status ?? logCodes[code], code, text[code]),
    );
    return term && !logs.length ? noMatches : <Logs entries={logs} />;
  }

  if (section === 'changes') {
    const changes = data.changes.filter((c) => matches(c.host, text[c.kind]));
    if (term && !changes.length) return noMatches;
    return changes.length ? (
      <>
        {changes.map((c) => (
          <Row
            key={c.id}
            title={c.host}
            caption={text[c.kind]}
            time={c.time}
            onClick={() => edit({ kind: 'history', change: c, latest: data.writable && c.id === data.changes[0].id })}
          />
        ))}
      </>
    ) : (
      <Blank icon={<History size={22} />} text={text.noChanges} />
    );
  }

  const tls = section === 'certificates';
  const visible = data.sites.filter(
    (site) => (!tls || site.https !== 80) && matches(address(site), site.target, text[site.kind]),
  );
  if (!visible.length) {
    if (term) return noMatches;
    return (
      <Blank icon={tls ? <Shield size={22} /> : <Globe size={24} />} text={tls ? text.noCertificates : text.noSites} />
    );
  }
  if (tls) visible.sort((a, b) => (a.certificate?.expires ?? 0) - (b.certificate?.expires ?? 0));

  return (
    <>
      {visible.map((site) => {
        const { kind, target } = site;
        const title = address(site);
        const days = daysLeft(site);
        const state =
          days !== undefined && days < 14
            ? days <= 0
              ? 'error'
              : 'warning'
            : (tls && !site.certificate) || data.state !== 'running'
              ? 'idle'
              : 'done';
        const Icon = tls ? Shield : kind === 'file' ? Folder : kind === 'redirect' ? Redirect : Globe;
        return (
          <Row
            key={title}
            title={title}
            icon={<Icon size={18} />}
            onClick={() => select(title)}
            caption={
              tls ? (
                site.certificate?.issuer || 'HTTPS'
              ) : (
                <>
                  {!site.managed && (
                    <span role="img" title={text.readOnly} aria-label={text.readOnly}>
                      <ReadOnly size={12} />
                    </span>
                  )}
                  {text[kind]}
                  {target && (
                    <>
                      <span aria-hidden="true">→</span>
                      {target}
                    </>
                  )}
                </>
              )
            }
          >
            <span className="cc-status">
              <StateDot state={state} size={6} />
              {tls ? certificate(days) : data.state === 'running' ? text.loaded : text.readOnly}
            </span>
          </Row>
        );
      })}
    </>
  );
}

export function Detail({
  site,
  hasCertificateData,
  device,
  edit,
  back,
}: {
  site: Site;
  hasCertificateData: boolean;
  device: Device;
  edit: Props['edit'];
  back: () => void;
}) {
  const certs = useQuery<Snapshot>(
    hasCertificateData || site.https === 80 ? null : { action: 'read', section: 'certificates', id: device.id },
    60_000,
  );
  const logs = useQuery<Snapshot>({ action: 'read', section: 'logs', id: device.id }, 10_000);
  const info = hasCertificateData ? site : certs.value?.sites.find((s) => address(s) === address(site));
  const rule = site.managed;

  return (
    <>
      <header className="cc-line">
        <Button variant="ghost" size="sm" aria-label={text.back} onClick={back} icon={<Back size={16} />} />
        <h2>{address(site)}</h2>
        {rule ? (
          <Button size="sm" variant="outline" onClick={() => edit({ kind: 'edit', rule })}>
            {text.editAction}
          </Button>
        ) : (
          <Tag tone="neutral">{text.readOnly}</Tag>
        )}
      </header>
      <div className="cc-properties">
        <Info name={text.server}>{device.address}</Info>
        <Info name={text[site.kind]}>{site.target || '—'}</Info>
        {site.https !== 80 && (
          <Info name="HTTPS">
            {certs.error ??
              (info
                ? [info.certificate?.issuer, certificate(daysLeft(info))].filter(Boolean).join(' ')
                : certs.value
                  ? '—'
                  : text.loading)}
          </Info>
        )}
        {rule && (
          <details className="cc-detail">
            <summary>{text.viewConfig}</summary>
            <pre className="cc-code">{config(rule)}</pre>
          </details>
        )}
      </div>
      <div>
        <h3>{text.recentLogs}</h3>
        {logs.value ? (
          <Logs entries={logs.value.logs.filter((l) => l.host === site.host || l.host === address(site)).slice(0, 5)} />
        ) : (
          <Notice message={logs.error} retry={logs.refresh} />
        )}
      </div>
      {rule && (
        <div>
          <Button variant="outline" size="sm" onClick={() => edit({ kind: 'remove', rule })}>
            {text.remove}
          </Button>
        </div>
      )}
    </>
  );
}
