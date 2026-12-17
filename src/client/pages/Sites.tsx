import * as React from 'react';
import {
  Button,
  StateDot,
  IconClockOutlineRegular as History,
  IconFolderCloseRegular as Folder,
  IconRightUpOutlineRegular as Redirect,
  IconSearchOutlineRegular as Search,
  IconShieldOutlineRegular as Shield,
  IconGlobeOutlineRegular as Globe,
  IconPlusOutlineRegular as Plus,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Snapshot, Section } from '../../shared';
import { Blank } from '../components/Blank';
import type { Action } from '../components/Editor';
import { Logs } from '../components/Logs';
import { Row } from '../components/Row';
import { address, certificate, daysLeft } from '../lib/format';
import { text } from '../locale';

interface Props {
  data: Snapshot;
  section: Section;
  query: string;
  edit: (action: Action) => void;
  select: (value: string) => void;
  add?: () => void;
}

export function Sites({ data, section, query, edit, select, add }: Props) {
  const term = query.trim().toLowerCase();
  const matches = (...fields: (string | number)[]) => fields.join(' ').toLowerCase().includes(term);
  const noMatches = <Blank icon={<Search size={24} />} text={text.search.noMatches} />;

  if (section === 'logs') {
    const logs = data.logs.filter(({ host, status, code }) => matches(host, status ?? '', text.logs.code[code]));
    return term && !logs.length ? noMatches : <Logs entries={logs} />;
  }

  if (section === 'changes') {
    const changes = data.changes.filter((c) => matches(c.host, text.actions[c.kind]));
    if (term && !changes.length) return noMatches;
    return changes.length ? (
      <>
        {changes.map((c) => (
          <Row
            key={c.id}
            title={c.host}
            caption={text.actions[c.kind]}
            time={c.time}
            onClick={() => edit({ kind: 'undo', change: c })}
          />
        ))}
      </>
    ) : (
      <Blank icon={<History size={24} />} text={text.changes.empty} />
    );
  }

  const tls = section === 'certificates';
  const visible = data.sites.filter(
    (site) => (!tls || site.https !== 80) && matches(address(site), site.target, text.sites.kind[site.kind]),
  );
  if (!visible.length) {
    if (term) return noMatches;
    return (
      <Blank
        icon={tls ? <Shield size={24} /> : <Globe size={24} />}
        text={tls ? text.certificates.empty : text.sites.empty}
      >
        {!tls && add && (
          <Button variant="primary" size="sm" icon={<Plus size={13} />} onClick={add}>
            {text.actions.add}
          </Button>
        )}
      </Blank>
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
        // The header already says Caddy is running; a site row only speaks up when its certificate needs attention.
        const status = tls || state === 'warning' || state === 'error';
        const Icon = tls ? Shield : kind === 'file' ? Folder : kind === 'redirect' ? Redirect : Globe;
        return (
          <Row
            key={title}
            title={title}
            icon={<Icon size={18} />}
            onClick={() => select(title)}
            caption={
              tls ? (
                site.certificate?.issuer || text.sites.https
              ) : (
                <>
                  {text.sites.kind[kind]}
                  {target && (
                    <>
                      <span aria-hidden="true">→</span>
                      <span className="dsh-caddy-server-target">{target}</span>
                    </>
                  )}
                </>
              )
            }
          >
            {status && (
              <span className="dsh-caddy-server-status">
                <StateDot state={state} size={6} />
                {certificate(days)}
              </span>
            )}
          </Row>
        );
      })}
    </>
  );
}
