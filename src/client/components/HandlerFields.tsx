import * as React from 'react';
import { Input, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Handler } from '../../shared';
import { parseUpstream, policies, redirectCodes, type HandlerDraft, type Problems } from '../lib/site';
import { text } from '../locale';
import { Choice } from './Choice';
import { Disclosure } from './Disclosure';
import { Field } from './Field';
import { HeaderList } from './HeaderList';
import { ListField } from './ListField';
import { Toggle } from './Toggle';

/** The type of a site or path rule and the settings of that type. */
export function HandlerFields({
  value,
  onChange,
  problems,
  prefix,
  disabled,
}: {
  value: HandlerDraft;
  onChange: (next: HandlerDraft) => void;
  problems: Problems;
  /** Where this handler's problems are filed, such as `handler` or `routes.0.handler`. */
  prefix: string;
  disabled?: boolean;
}) {
  const id = React.useId();
  const set = (patch: Partial<HandlerDraft>) => onChange({ ...value, ...patch });
  // An empty field only keeps the form from previewing; it does not need a message yet.
  const say = (key: string, shown: unknown = true) => {
    const problem = problems[`${prefix}.${key}`];
    return problem && shown ? text.problems[problem] : undefined;
  };
  const types = Object.keys(text.form.types) as Exclude<Handler['type'], 'raw'>[];
  const https = parseUpstream(value.upstreams[0] ?? '')?.scheme === 'https';

  // The target keeps directives it cannot read as they are, so their type cannot change either.
  if (value.type === 'raw') return <Field label={text.form.type} hint={text.form.rawHandler} group />;

  return (
    <>
      <Field label={text.form.type} group>
        <SegmentedControl
          id={id}
          className="dsh-caddy-server-types"
          label={text.form.type}
          value={value.type}
          disabled={disabled}
          options={types.map((type) => ({ value: type, label: text.form.types[type] }))}
          onChange={(type) => set({ type })}
        />
      </Field>
      <div
        className="dsh-caddy-server-fields"
        role="tabpanel"
        id={`${id}-${value.type}-panel`}
        aria-labelledby={`${id}-${value.type}`}
      >
        {value.type === 'proxy' && (
          <>
            <Field label={text.form.upstreams} group>
              <ListField
                items={value.upstreams}
                min={1}
                disabled={disabled}
                hint={text.form.upstreamHint}
                problem={say('upstreams')}
                add={() => ''}
                addLabel={text.form.addUpstream}
                error={(i) => say(`upstreams.${i}`, value.upstreams[i])}
                onChange={(upstreams) => set({ upstreams })}
                render={(upstream, update, i) => (
                  <Input
                    aria-label={text.form.upstreams}
                    aria-invalid={!!say(`upstreams.${i}`, upstream)}
                    value={upstream}
                    disabled={disabled}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="http://127.0.0.1:3000"
                    onChange={(e) => update(e.target.value)}
                  />
                )}
              />
            </Field>
            {value.upstreams.length > 1 && (
              <>
                <Field label={text.form.policy} group>
                  <Choice
                    align="start"
                    label={text.form.policies[value.policy]}
                    items={policies.map((policy) => ({ id: policy, label: text.form.policies[policy] }))}
                    selectedId={value.policy}
                    onSelect={(policy) => set({ policy: policy as HandlerDraft['policy'] })}
                  />
                </Field>
                <Field label={text.form.health} hint={text.form.healthHint} error={say('health', value.health)}>
                  <Input
                    value={value.health}
                    disabled={disabled}
                    aria-invalid={!!say('health', value.health)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="/health"
                    onChange={(e) => set({ health: e.target.value })}
                  />
                </Field>
                {value.health && (
                  <Field label={text.form.interval} error={say('interval')}>
                    <Input
                      value={value.interval}
                      disabled={disabled}
                      aria-invalid={!!say('interval')}
                      inputMode="numeric"
                      placeholder="10"
                      onChange={(e) => set({ interval: e.target.value })}
                    />
                  </Field>
                )}
              </>
            )}
            <Disclosure
              title={text.form.proxyOptions}
              open={value.upstreamHost || value.insecure || value.headers.length > 0}
              invalid={value.headers.some((_, i) => problems[`${prefix}.headers.${i}`])}
            >
              <Toggle
                label={text.form.upstreamHost}
                hint={text.form.upstreamHostHint}
                checked={value.upstreamHost}
                disabled={disabled}
                onChange={(upstreamHost) => set({ upstreamHost })}
              />
              {https && (
                <Toggle
                  label={text.form.insecure}
                  hint={text.form.insecureHint}
                  checked={value.insecure}
                  disabled={disabled}
                  onChange={(insecure) => set({ insecure })}
                />
              )}
              <Field label={text.form.requestHeaders} group>
                <HeaderList
                  items={value.headers}
                  addLabel={text.form.addHeader}
                  disabled={disabled}
                  problem={(i) =>
                    value.headers[i].name || value.headers[i].value ? problems[`${prefix}.headers.${i}`] : undefined
                  }
                  onChange={(headers) => set({ headers })}
                />
              </Field>
            </Disclosure>
          </>
        )}
        {value.type === 'static' && (
          <>
            <Field label={text.form.root} error={say('root', value.root)}>
              <Input
                value={value.root}
                disabled={disabled}
                aria-invalid={!!say('root', value.root)}
                autoComplete="off"
                spellCheck={false}
                placeholder="/var/www/site"
                onChange={(e) => set({ root: e.target.value })}
              />
            </Field>
            <Toggle
              label={text.form.spa}
              hint={text.form.spaHint}
              checked={value.spa}
              disabled={disabled}
              onChange={(spa) => set({ spa })}
            />
            <Toggle
              label={text.form.browse}
              hint={text.form.browseHint}
              checked={value.browse}
              disabled={disabled}
              onChange={(browse) => set({ browse })}
            />
          </>
        )}
        {value.type === 'redirect' && (
          <>
            <Field label={text.form.to} error={say('to', value.to)}>
              <Input
                value={value.to}
                disabled={disabled}
                aria-invalid={!!say('to', value.to)}
                autoComplete="off"
                spellCheck={false}
                placeholder="https://example.com"
                onChange={(e) => set({ to: e.target.value })}
              />
            </Field>
            <Field label={text.form.code} group>
              <Choice
                align="start"
                label={text.form.codes[value.code]}
                items={redirectCodes.map((code) => ({ id: String(code), label: text.form.codes[code] }))}
                selectedId={String(value.code)}
                onSelect={(code) => set({ code: +code as HandlerDraft['code'] })}
              />
            </Field>
            <Toggle
              label={text.form.keepPath}
              hint={text.form.keepPathHint}
              checked={value.keepPath}
              disabled={disabled}
              onChange={(keepPath) => set({ keepPath })}
            />
          </>
        )}
        {value.type === 'respond' && (
          <>
            <Field label={text.form.status} error={say('status')}>
              <Input
                value={value.status}
                disabled={disabled}
                aria-invalid={!!say('status')}
                inputMode="numeric"
                placeholder="200"
                onChange={(e) => set({ status: e.target.value })}
              />
            </Field>
            <Field label={text.form.body} error={say('body')}>
              <Input
                value={value.body}
                disabled={disabled}
                aria-invalid={!!say('body')}
                placeholder="OK"
                onChange={(e) => set({ body: e.target.value })}
              />
            </Field>
          </>
        )}
      </div>
    </>
  );
}
