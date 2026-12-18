import * as React from 'react';
import { Input } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { HeaderValue } from '../../shared';
import type { Problem } from '../lib/site';
import { text } from '../locale';
import { ListField } from './ListField';

export function HeaderList({
  items,
  addLabel,
  disabled,
  problem,
  onChange,
}: {
  items: HeaderValue[];
  addLabel: string;
  disabled?: boolean;
  /** A bad name and a bad value have different problems, so only the field at fault is marked. */
  problem: (index: number) => Problem | undefined;
  onChange: (next: HeaderValue[]) => void;
}) {
  return (
    <ListField
      items={items}
      max={16}
      disabled={disabled}
      add={() => ({ name: '', value: '' })}
      addLabel={addLabel}
      error={(i) => {
        const p = problem(i);
        return p && text.problems[p];
      }}
      onChange={onChange}
      render={(header, update, i) => (
        <>
          <Input
            aria-label={text.form.headerName}
            aria-invalid={!!problem(i) && problem(i) !== 'text'}
            value={header.name}
            disabled={disabled}
            autoComplete="off"
            spellCheck={false}
            placeholder={text.form.headerName}
            onChange={(e) => update({ ...header, name: e.target.value })}
          />
          <Input
            aria-label={text.form.headerValue}
            aria-invalid={problem(i) === 'text'}
            value={header.value}
            disabled={disabled}
            autoComplete="off"
            spellCheck={false}
            placeholder={text.form.headerValue}
            onChange={(e) => update({ ...header, value: e.target.value })}
          />
        </>
      )}
    />
  );
}
