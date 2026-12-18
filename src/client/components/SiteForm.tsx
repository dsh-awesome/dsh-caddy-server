import * as React from 'react';
import {
  Button,
  Input,
  IconCloseOutlineRegular as Close,
  IconPlusOutlineRegular as Plus,
  isMobileDevice,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { handlerDraft, ipModes, tlsModes, type Draft, type Problems, type RouteDraft } from '../lib/site';
import { text } from '../locale';
import { Choice } from './Choice';
import { Disclosure } from './Disclosure';
import { Field } from './Field';
import { HandlerFields } from './HandlerFields';
import { HeaderList } from './HeaderList';
import { IconButton } from './IconButton';
import { ListField } from './ListField';
import { Toggle } from './Toggle';

export function SiteForm({
  draft,
  onChange,
  problems,
  editing,
  disabled,
}: {
  draft: Draft;
  onChange: (next: Draft) => void;
  problems: Problems;
  /** The primary domain names the site, so it stays fixed once the site exists. */
  editing: boolean;
  disabled: boolean;
}) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  // An empty field only keeps the form from previewing; it does not need a message yet.
  const say = (key: string, shown: unknown = true) => {
    const problem = problems[key];
    return problem && shown ? text.problems[problem] : undefined;
  };
  const within = (...prefixes: string[]) => Object.keys(problems).some((k) => prefixes.some((p) => k.startsWith(p)));
  const host = draft.host.trim().toLowerCase();
  const setRoute = (index: number, patch: Partial<RouteDraft>) =>
    set({ routes: draft.routes.map((r, i) => (i === index ? { ...r, ...patch } : r)) });

  return (
    <>
      <Field label={text.form.domain} error={say('host', draft.host)}>
        <Input
          autoFocus={!editing && !isMobileDevice()}
          aria-invalid={!!say('host', draft.host)}
          value={draft.host}
          disabled={editing || disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder="app.example.com"
          onChange={(e) => set({ host: e.target.value })}
        />
      </Field>
      {draft.kept.length > 0 && (
        <small className="dsh-caddy-server-note">{text.form.kept([...new Set(draft.kept)])}</small>
      )}
      {draft.fixed && <small className="dsh-caddy-server-note">{text.form.fixed}</small>}
      <HandlerFields
        value={draft.handler}
        problems={problems}
        prefix="handler"
        disabled={disabled}
        onChange={(handler) => set({ handler })}
      />
      {!draft.fixed && (
        <Disclosure
          title={text.form.routes}
          summary={draft.routes.length ? text.form.routeCount(draft.routes.length) : undefined}
          open={draft.routes.length > 0}
          invalid={within('routes.')}
        >
          <small className="dsh-caddy-server-note">{text.form.routesHint}</small>
          {draft.routes.map((route, i) => (
            <div key={i} className="dsh-caddy-server-route dsh-caddy-server-fields">
              <div className="dsh-caddy-server-rows-line">
                <Field label={text.form.path} error={say(`routes.${i}.path`, route.path)}>
                  <Input
                    value={route.path}
                    disabled={disabled}
                    aria-invalid={!!say(`routes.${i}.path`, route.path)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="/api"
                    onChange={(e) => setRoute(i, { path: e.target.value })}
                  />
                </Field>
                <IconButton
                  label={text.common.remove}
                  icon={<Close size={16} />}
                  disabled={disabled}
                  onClick={() => set({ routes: draft.routes.filter((_, j) => j !== i) })}
                />
              </div>
              <Toggle
                label={text.form.strip}
                hint={text.form.stripHint}
                checked={route.strip}
                disabled={disabled}
                onChange={(strip) => setRoute(i, { strip })}
              />
              <HandlerFields
                value={route.handler}
                problems={problems}
                prefix={`routes.${i}.handler`}
                disabled={disabled}
                onChange={(handler) => setRoute(i, { handler })}
              />
            </div>
          ))}
          {draft.routes.length < 10 && (
            <Button
              variant="ghost"
              size="sm"
              className="dsh-caddy-server-add"
              icon={<Plus size={13} />}
              disabled={disabled}
              onClick={() => set({ routes: [...draft.routes, { path: '', strip: false, handler: handlerDraft() }] })}
            >
              {text.form.addRoute}
            </Button>
          )}
        </Disclosure>
      )}
      <Disclosure
        title={text.form.address}
        open={!!draft.aliases || draft.www || draft.http || !!draft.port || draft.tls !== 'auto'}
        invalid={within('aliases', 'port', 'email', 'cert', 'key')}
      >
        <Field label={text.form.aliases} hint={text.form.aliasesHint} error={say('aliases')}>
          <Input
            value={draft.aliases}
            disabled={disabled}
            aria-invalid={!!say('aliases')}
            autoComplete="off"
            spellCheck={false}
            placeholder="example.com"
            onChange={(e) => set({ aliases: e.target.value })}
          />
        </Field>
        {!host.startsWith('www.') && (
          <Toggle
            label={text.form.www}
            hint={text.form.wwwHint(host || 'example.com')}
            checked={draft.www}
            disabled={disabled}
            onChange={(www) => set({ www })}
          />
        )}
        <Toggle
          label={text.form.http}
          hint={text.form.httpHint}
          checked={draft.http}
          disabled={disabled}
          onChange={(http) => set({ http })}
        />
        <Field label={text.form.port} error={say('port')}>
          <Input
            value={draft.port}
            disabled={disabled}
            aria-invalid={!!say('port')}
            inputMode="numeric"
            placeholder={draft.http ? '80' : '443'}
            onChange={(e) => set({ port: e.target.value })}
          />
        </Field>
        {!draft.http && (
          <>
            <Field label={text.form.tls} hint={draft.tls === 'internal' ? text.form.internalHint : undefined} group>
              <Choice
                align="start"
                label={text.form.tlsModes[draft.tls]}
                items={tlsModes.map((mode) => ({ id: mode, label: text.form.tlsModes[mode] }))}
                selectedId={draft.tls}
                onSelect={(tls) => set({ tls: tls as Draft['tls'] })}
              />
            </Field>
            {draft.tls === 'email' && (
              <Field label={text.form.email} error={say('email', draft.email)}>
                <Input
                  value={draft.email}
                  disabled={disabled}
                  aria-invalid={!!say('email', draft.email)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="admin@example.com"
                  onChange={(e) => set({ email: e.target.value })}
                />
              </Field>
            )}
            {draft.tls === 'files' && (
              <>
                <Field label={text.form.cert} error={say('cert', draft.cert)}>
                  <Input
                    value={draft.cert}
                    disabled={disabled}
                    aria-invalid={!!say('cert', draft.cert)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="/etc/ssl/site.crt"
                    onChange={(e) => set({ cert: e.target.value })}
                  />
                </Field>
                <Field label={text.form.key} error={say('key', draft.key)}>
                  <Input
                    value={draft.key}
                    disabled={disabled}
                    aria-invalid={!!say('key', draft.key)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="/etc/ssl/site.key"
                    onChange={(e) => set({ key: e.target.value })}
                  />
                </Field>
              </>
            )}
          </>
        )}
      </Disclosure>
      {!draft.fixed && (
        <Disclosure
          title={text.form.access}
          open={draft.users.length > 0 || draft.ipMode !== 'off'}
          invalid={within('users.', 'authPaths', 'ranges')}
        >
          <Field label={text.form.users} group>
            <ListField
              items={draft.users}
              disabled={disabled}
              hint={text.form.usersHint}
              add={() => ({ user: '', password: '', saved: false })}
              addLabel={text.form.addUser}
              error={(i) =>
                say(`users.${i}.user`, draft.users[i].user) ?? say(`users.${i}.password`, draft.users[i].user)
              }
              onChange={(users) => set({ users })}
              render={(user, update, i) => (
                <>
                  <Input
                    aria-label={text.form.user}
                    aria-invalid={!!say(`users.${i}.user`, user.user)}
                    value={user.user}
                    disabled={disabled}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={text.form.user}
                    onChange={(e) => update({ ...user, user: e.target.value })}
                  />
                  <Input
                    type="password"
                    aria-label={text.form.password}
                    aria-invalid={!!say(`users.${i}.password`, user.user)}
                    value={user.password}
                    disabled={disabled}
                    autoComplete="new-password"
                    placeholder={user.saved ? text.form.keepPassword : text.form.password}
                    onChange={(e) => update({ ...user, password: e.target.value })}
                  />
                </>
              )}
            />
          </Field>
          {draft.users.length > 0 && (
            <Field label={text.form.authPaths} hint={text.form.authPathsHint} error={say('authPaths')}>
              <Input
                value={draft.authPaths}
                disabled={disabled}
                aria-invalid={!!say('authPaths')}
                autoComplete="off"
                spellCheck={false}
                placeholder="/admin"
                onChange={(e) => set({ authPaths: e.target.value })}
              />
            </Field>
          )}
          <Field label={text.form.ip} group>
            <Choice
              align="start"
              label={text.form.ipModes[draft.ipMode]}
              items={ipModes.map((mode) => ({ id: mode, label: text.form.ipModes[mode] }))}
              selectedId={draft.ipMode}
              onSelect={(mode) => set({ ipMode: mode as Draft['ipMode'] })}
            />
          </Field>
          {draft.ipMode !== 'off' && (
            <Field label={text.form.ranges} hint={text.form.rangesHint} error={say('ranges', draft.ranges)}>
              <Input
                value={draft.ranges}
                disabled={disabled}
                aria-invalid={!!say('ranges', draft.ranges)}
                autoComplete="off"
                spellCheck={false}
                placeholder="192.168.1.0/24"
                onChange={(e) => set({ ranges: e.target.value })}
              />
            </Field>
          )}
        </Disclosure>
      )}
      <Disclosure
        title={text.form.responseHeaders}
        open={draft.hsts || draft.hideServer || draft.security || draft.headers.length > 0}
        invalid={within('headers.')}
      >
        {!draft.http && (
          <Toggle
            label={text.form.hsts}
            hint={text.form.hstsHint}
            checked={draft.hsts}
            disabled={disabled}
            onChange={(hsts) => set({ hsts })}
          />
        )}
        {!draft.http && draft.hsts && (
          <Toggle
            label={text.form.subdomains}
            checked={draft.subdomains}
            disabled={disabled}
            onChange={(subdomains) => set({ subdomains })}
          />
        )}
        <Toggle
          label={text.form.hideServer}
          checked={draft.hideServer}
          disabled={disabled}
          onChange={(hideServer) => set({ hideServer })}
        />
        <Toggle
          label={text.form.security}
          hint={text.form.securityHint}
          checked={draft.security}
          disabled={disabled}
          onChange={(security) => set({ security })}
        />
        <Field label={text.form.customHeaders} group>
          <HeaderList
            items={draft.headers}
            addLabel={text.form.addResponseHeader}
            disabled={disabled}
            problem={(i) => (draft.headers[i].name || draft.headers[i].value ? problems[`headers.${i}`] : undefined)}
            onChange={(headers) => set({ headers })}
          />
        </Field>
      </Disclosure>
      <Disclosure title={text.form.other} open={!draft.encode || !!draft.maxBody} invalid={within('maxBody')}>
        <Toggle
          label={text.form.encode}
          hint={text.form.encodeHint}
          checked={draft.encode}
          disabled={disabled}
          onChange={(encode) => set({ encode })}
        />
        <Field label={text.form.maxBody} hint={text.form.maxBodyHint} error={say('maxBody')}>
          <Input
            value={draft.maxBody}
            disabled={disabled}
            aria-invalid={!!say('maxBody')}
            inputMode="numeric"
            onChange={(e) => set({ maxBody: e.target.value })}
          />
        </Field>
      </Disclosure>
    </>
  );
}
