import * as React from 'react';
import {
  Button,
  Input,
  SegmentedControl,
  StateDot,
  IconCloseOutlineRegular as Close,
  IconListPenOutlineRegular as FileEdit,
  IconFollowsystemOutlineRegular as Monitor,
  IconPlusOutlineRegular as Plus,
  IconSearchOutlineRegular as Search,
  IconTerminalOutlineRegular as Terminal,
  IconWarningOutlineRegular as Warning,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { localDevice, type Device, type Snapshot, type Section } from '../../shared';
import { Alert } from '../components/Alert';
import { Blank } from '../components/Blank';
import { CaddyIcon } from '../components/CaddyIcon';
import { Choice } from '../components/Choice';
import { Editor, type Action } from '../components/Editor';
import { IconButton } from '../components/IconButton';
import { InstallCaddy } from '../components/InstallCaddy';
import { Notice } from '../components/Notice';
import { ReadOnlyHint } from '../components/ReadOnlyHint';
import { ServiceButton } from '../components/ServiceButton';
import { useQuery } from '../hooks/use-query';
import { server } from '../lib/format';
import { errorText, text } from '../locale';
import { Detail } from './Detail';
import { FileEditor } from './FileEditor';
import { SiteEditor } from './SiteEditor';
import { Sites } from './Sites';

function deviceItems(devices: Device[]) {
  return devices.map((device) => ({
    id: device.id,
    label: server(device.address),
    icon: device.id === localDevice ? <Monitor size={14} /> : <Terminal size={14} />,
  }));
}

export function CaddyManager() {
  const devices = useQuery<{ devices: Device[] }>({ action: 'devices' });
  const [id, setDeviceId] = React.useState(localDevice);
  const available = [{ id: localDevice, address: text.server.local }, ...(devices.value?.devices ?? [])];
  const device = available.find((d) => d.id === id);

  return (
    <section className="dsh-caddy-server-page">
      <div className="dsh-caddy-server-root">
        {device ? (
          <Panel
            key={device.id}
            device={device}
            devices={available}
            choose={setDeviceId}
            reloadDevices={devices.refresh}
          />
        ) : (
          <>
            <header className="dsh-caddy-server-head" data-window-drag="">
              <h1>{text.title}</h1>
            </header>
            <Blank icon={<Warning size={24} />} text={devices.error || text.errors.missing}>
              {available.length > 1 ? (
                <Choice label={text.server.choose} items={deviceItems(available)} onSelect={setDeviceId} />
              ) : (
                <Button variant="outline" size="sm" onClick={() => setDeviceId(localDevice)}>
                  {text.server.useLocal}
                </Button>
              )}
            </Blank>
          </>
        )}
        {devices.error && device && <Alert message={devices.error} retry={devices.refresh} />}
      </div>
    </section>
  );
}

function Panel({
  device,
  devices,
  choose,
  reloadDevices,
}: {
  device: Device;
  devices: Device[];
  choose: (id: string) => void;
  reloadDevices: () => void;
}) {
  const [editingFile, setEditingFile] = React.useState(false);
  const [section, setSection] = React.useState<Section>('sites');
  const [query, setQuery] = React.useState('');
  const [searching, setSearching] = React.useState(false);
  const tabsId = React.useId();
  const input = React.useRef<HTMLInputElement>(null);
  // The detail page polls on its own, so the list pauses while a site is open.
  const [selected, setSelected] = React.useState<{ site: string; data: Snapshot }>();
  const [action, setAction] = React.useState<Action>();
  // Adding and editing take a page of their own; removing and undoing are confirmed in a dialog over the list.
  const page = action?.kind === 'add' || action?.kind === 'edit' ? action : undefined;
  const dialog = action?.kind === 'remove' || action?.kind === 'undo' ? action : undefined;
  const {
    value: data,
    missing,
    error,
    refresh,
  } = useQuery<Snapshot>(
    editingFile || selected || page ? null : { action: 'read', id: device.id, section },
    section === 'certificates' ? 60_000 : 5_000,
  );

  React.useEffect(() => {
    if (missing) reloadDevices();
  }, [missing, reloadDevices]);

  React.useEffect(() => {
    if (searching && !selected) input.current?.focus();
  }, [searching, selected]);

  function closeSearch() {
    setQuery('');
    setSearching(false);
  }

  function change(value: Section) {
    closeSearch();
    setSelected(undefined);
    setSection(value);
  }

  function saved() {
    setAction(undefined);
    change('sites');
    refresh();
  }

  if (editingFile) {
    return <FileEditor device={device} back={() => setEditingFile(false)} />;
  }

  if (page) {
    return (
      <SiteEditor
        device={device}
        spec={page.kind === 'edit' ? page.spec : undefined}
        back={() => setAction(undefined)}
        saved={saved}
      />
    );
  }

  const state = data?.state;
  const installation = data?.installation;
  const installing = installation?.state === 'running';
  const status = installing
    ? text.install.running
    : error
      ? text.common.unavailable
      : state
        ? text.server.status[state]
        : text.common.loading;
  const dot = (
    <StateDot
      state={error ? 'error' : !data || installing ? 'ongoing' : state === 'running' ? 'done' : 'idle'}
      size={6}
    />
  );
  const picker =
    devices.length > 1 ? (
      <div className="dsh-caddy-server-device">
        <Choice
          label={server(device.address)}
          hint={`${text.server.choose}\n${text.server.caddy(status)}`}
          icon={dot}
          selectedId={device.id}
          items={deviceItems(devices)}
          onSelect={choose}
        />
      </div>
    ) : (
      <span className="dsh-caddy-server-device dsh-caddy-server-status">
        {dot}
        {text.server.caddy(status)}
      </span>
    );

  if (device.id !== localDevice && data && (state === 'absent' || installing)) {
    return (
      <>
        <header className="dsh-caddy-server-head dsh-caddy-server-top" data-window-drag="">
          <div className="dsh-caddy-server-bar">
            <div className="dsh-caddy-server-heading">
              <h1>{text.title}</h1>
            </div>
            {picker}
          </div>
        </header>
        <InstallCaddy device={device} data={data} refresh={refresh} />
      </>
    );
  }

  const filter = searching || !!query;
  const entries = !data ? [] : section === 'logs' ? data.logs : section === 'changes' ? data.changes : data.sites;
  const searchable = !!data && (filter || entries.length > 0);
  const add = data?.writable && data.sites.length > 0 ? () => setAction({ kind: 'add' }) : undefined;

  return (
    <>
      {selected ? (
        <Detail
          site={selected.site}
          initial={selected.data}
          tls={section === 'certificates'}
          device={device}
          openFile={() => setEditingFile(true)}
          edit={setAction}
          back={() => setSelected(undefined)}
        />
      ) : (
        <>
          <header className="dsh-caddy-server-head dsh-caddy-server-top" data-window-drag="">
            <div className="dsh-caddy-server-bar">
              <div className="dsh-caddy-server-heading">
                <h1>{text.title}</h1>
                {data?.version && <span className="dsh-caddy-server-version">{data.version}</span>}
                {data?.start ? (
                  <ServiceButton action="start" device={device} blocker={data.start.blocker} refresh={refresh} />
                ) : (
                  data && !data.writable && state !== 'absent' && <ReadOnlyHint reason={data.fileReason} />
                )}
              </div>
              {picker}
            </div>
            <div className="dsh-caddy-server-bar">
              <SegmentedControl
                id={tabsId}
                className="dsh-caddy-server-tabs"
                label={text.title}
                value={section}
                options={(Object.keys(text.sections) as Section[]).map((value) => ({
                  value,
                  label: text.sections[value],
                }))}
                onChange={change}
              />
              <div className="dsh-caddy-server-actions">
                {searchable && (
                  <IconButton
                    label={filter ? text.common.close : text.search.label}
                    icon={filter ? <Close size={16} /> : <Search size={16} />}
                    aria-expanded={filter}
                    onClick={() => (filter ? closeSearch() : setSearching(true))}
                  />
                )}
                <IconButton label={text.file.edit} icon={<FileEdit size={16} />} onClick={() => setEditingFile(true)} />
                {add && <IconButton label={text.actions.add} icon={<Plus size={16} />} onClick={add} />}
              </div>
            </div>
          </header>
          {filter && (
            <div
              className="dsh-caddy-server-filter"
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
                aria-label={text.search.label}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={section === 'sites' ? text.search.sites : text.search.label}
              />
            </div>
          )}
          {data && error && <Alert message={error} retry={refresh} />}
          {installation?.state === 'failed' && <Alert message={errorText(installation.error)} />}
          <div
            className="dsh-caddy-server-list"
            role="tabpanel"
            id={`${tabsId}-${section}-panel`}
            aria-labelledby={`${tabsId}-${section}`}
          >
            {!data ? (
              <Notice message={error} retry={refresh} />
            ) : state === 'absent' || state === 'stopped' ? (
              <Blank
                icon={state === 'absent' ? <CaddyIcon size={24} /> : <Warning size={24} />}
                text={text.server.status[state]}
              >
                <Button variant="outline" size="sm" onClick={refresh}>
                  {text.common.retry}
                </Button>
              </Blank>
            ) : (
              <Sites
                data={data}
                section={section}
                query={query}
                edit={setAction}
                select={(site) => setSelected({ site, data })}
                add={data.writable ? () => setAction({ kind: 'add' }) : undefined}
              />
            )}
          </div>
        </>
      )}
      {dialog && (
        <Editor key={dialog.kind} device={device} action={dialog} close={() => setAction(undefined)} saved={saved} />
      )}
    </>
  );
}
