import * as React from 'react';
import {
  Button,
  IconCloseOutlineRegular as Close,
  IconPlusOutlineRegular as Plus,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { text } from '../locale';
import { IconButton } from './IconButton';

/** Rows the user adds and removes, each with its own controls and an optional message under it. */
export function ListField<T>({
  items,
  render,
  error,
  hint,
  problem,
  add,
  addLabel,
  onChange,
  disabled,
  min = 0,
  max = 10,
}: {
  items: T[];
  render: (item: T, update: (next: T) => void, index: number) => React.ReactNode;
  error?: (index: number) => string | undefined;
  /** Describes the entries, so it sits under them rather than under the add button. */
  hint?: string;
  /** A problem with the entries as a whole, shown where the hint would be. */
  problem?: string;
  add: () => T;
  addLabel: string;
  onChange: (next: T[]) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
}) {
  return (
    <div className="dsh-caddy-server-rows">
      {items.map((item, i) => {
        const message = error?.(i);
        return (
          <div key={i} className="dsh-caddy-server-rows-item">
            <div className="dsh-caddy-server-rows-line">
              {render(item, (next) => onChange(items.map((old, j) => (j === i ? next : old))), i)}
              {items.length > min && (
                <IconButton
                  label={text.common.remove}
                  icon={<Close size={16} />}
                  disabled={disabled}
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                />
              )}
            </div>
            {message && <small role="alert">{message}</small>}
          </div>
        );
      })}
      {problem ? (
        <small role="alert">{problem}</small>
      ) : (
        hint && <small className="dsh-caddy-server-note">{hint}</small>
      )}
      {items.length < max && (
        <Button
          variant="ghost"
          size="sm"
          className="dsh-caddy-server-add"
          icon={<Plus size={13} />}
          disabled={disabled}
          onClick={() => onChange([...items, add()])}
        >
          {addLabel}
        </Button>
      )}
    </div>
  );
}
