import * as React from 'react';
import {
  Button,
  Input,
  Modal,
  SegmentedControl,
  StateDot,
  Tag,
  IconChevronDownOutlineRegular as ChevronDown,
  IconCloseOutlineRegular as Close,
  IconFollowsystemOutlineRegular as Monitor,
  IconPlusOutlineRegular as Plus,
  IconSearchOutlineRegular as Search,
  IconTerminalOutlineRegular as Terminal,
  IconWarningOutlineRegular as Warning,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { address, type Device, type Snapshot, type Section } from '../../shared';
import { CaddyIcon } from '../components/CaddyIcon';
import { Editor, type Action } from '../components/Editor';
import { Blank, Notice, Row } from '../components/Rows';
import { useQuery } from '../hooks/useQuery';
import { text } from '../locale';
import { Detail, Sites } from './Sites';

const sections = (Object.keys(text.sections) as Section[]).map((value) => ({ value, label: text.sections[value] }));
const local: Device = { id: 'local', address: text.local };

export function Settings() {
  const devices = useQuery<{ devices: Device[] }>({ action: 'devices' });
  const [id, setDeviceId] = React.useState(local.id);
  const [choosing, setChoosing] = React.useState(false);
  const available = [local, ...(devices.value?.devices ?? [])];
  const device = available.find((d) => d.id === id);
  const canChoose = available.length > 1;

  return (
    <section className="cc-root">
      {device ? (
        <Panel
          key={device.id}
          device={device}
          canChoose={canChoose}
          choose={() => setChoosing(true)}
          reloadDevices={devices.refresh}
        />
      ) : (
        <>
          <h2>{text.title}</h2>
          <Blank icon={<Warning size={20} />} text={devices.error || text.errors.missing}>
            <Button variant="outline" size="sm" onClick={() => (canChoose ? setChoosing(true) : setDeviceId(local.id))}>
              {canChoose ? text.choose : text.local}
            </Button>
          </Blank>
        </>
      )}
      {devices.error && device && <div role="alert">{devices.error}</div>}
      {choosing && (
        <Modal open title={text.choose} closeLabel={text.close} onClose={() => setChoosing(false)}>
          <div className="cc-root cc-picker">
            {available.map((d) => (
              <Row
                key={d.id}
                icon={d.id === local.id ? <Monitor size={17} /> : <Terminal size={17} />}
                title={d.address}
                caption={d.id === local.id ? text.host : 'SSH'}
                onClick={() => {
                  setChoosing(false);
                  setDeviceId(d.id);
                }}
              >
                {id === d.id && <Tag tone="neutral">{text.current}</Tag>}
              </Row>
            ))}
          </div>
        </Modal>
      )}
    </section>
  );
}

function Panel({
  device,
  canChoose,
  choose,
  reloadDevices,
}: {
  device: Device;
  canChoose: boolean;
  choose: () => void;
  reloadDevices: () => void;
}) {
  const [section, setSection] = React.useState<Section>('sites');
  const [query, setQuery] = React.useState('');
  const [searching, setSearching] = React.useState(false);
  const tabsId = React.useId();
  const input = React.useRef<HTMLInputElement>(null);
  const [selection, setSelection] = React.useState('');
  const [action, setAction] = React.useState<Action>();
  const {
    value: data,
    missing,
    error,
    refresh,
  } = useQuery<Snapshot>({ action: 'read', id: device.id, section }, section === 'certificates' ? 60_000 : 5_000);

  React.useEffect(() => {
    if (missing) reloadDevices();
  }, [missing, reloadDevices]);

  const site = data?.sites.find((s) => address(s) === selection);

  React.useEffect(() => {
    if (searching && !selection) input.current?.focus();
  }, [searching, selection]);

  function closeSearch() {
    setQuery('');
    setSearching(false);
  }

  function change(value: Section) {
    closeSearch();
    setSelection('');
    setSection(value);
  }

  function saved() {
    setAction(undefined);
    change('sites');
    refresh();
  }

  const state = data?.state;
  const status = state ? text.status[state] : error || text.loading;
  const dot = (
    <StateDot
      state={
        state === 'running' ? 'done' : state === 'legacy' ? 'warning' : error ? 'error' : !data ? 'ongoing' : 'idle'
      }
      size={6}
    />
  );
  const picker = canChoose ? (
    <button className="cc-select" aria-label={text.choose} title={`${device.address}\n${status}`} onClick={choose}>
      {dot}
      <span>{device.address.replace(/:22$/, '')}</span>
      <ChevronDown size={14} />
    </button>
  ) : (
    <span className="cc-status">
      {dot}
      {status}
    </span>
  );
  const filter = searching || !!query;

  return (
    <>
      {site ? (
        <Detail
          site={site}
          hasCertificateData={section === 'certificates'}
          device={device}
          edit={setAction}
          back={() => setSelection('')}
        />
      ) : (
        <>
          <header className="cc-line cc-head">
            <h2>{text.title}</h2>
            {data?.version && <span className="cc-version">{data.version}</span>}
            {picker}
            {data?.writable && section === 'sites' && (
              <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setAction({ kind: 'add' })}>
                {text.add}
              </Button>
            )}
            {data && !data.writable && state !== 'absent' && <Tag tone="neutral">{text.readOnly}</Tag>}
          </header>
          <div className="cc-tools" data-searching={filter}>
            <SegmentedControl
              id={tabsId}
              className="cc-tabs"
              label={text.title}
              value={section}
              options={sections}
              onChange={change}
            />
            <div
              className="cc-filter"
              onKeyDown={(e) => {
                if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.stopPropagation();
                  closeSearch();
                }
              }}
            >
              <Input
                ref={input}
                icon={<Search size={16} />}
                aria-label={text.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={section === 'sites' ? text.searchSites : text.search}
              />
              {query && (
                <button onClick={() => setQuery('')} aria-label={text.clear}>
                  <Close size={14} />
                </button>
              )}
            </div>
            <div className="cc-search-toggle">
              <Button
                variant="ghost"
                size="sm"
                aria-label={filter ? text.close : text.search}
                icon={filter ? <Close size={16} /> : <Search size={16} />}
                onClick={() => (filter ? closeSearch() : setSearching(true))}
              />
            </div>
          </div>
          <div
            className="cc-list"
            role="tabpanel"
            id={`${tabsId}-${section}-panel`}
            aria-labelledby={`${tabsId}-${section}`}
          >
            {!data ? (
              <Notice message={error} retry={refresh} />
            ) : selection ? (
              <Notice message={text.removed} retry={() => setSelection('')} />
            ) : state === 'absent' || state === 'stopped' || (state === 'legacy' && !data.sites.length) ? (
              <Notice
                message={status}
                retry={refresh}
                icon={state === 'absent' ? <CaddyIcon size={24} /> : undefined}
              />
            ) : (
              <Sites data={data} section={section} query={query} edit={setAction} select={setSelection} />
            )}
          </div>
        </>
      )}
      {action && (
        <Editor key={action.kind} device={device} action={action} close={() => setAction(undefined)} saved={saved} />
      )}
    </>
  );
}
