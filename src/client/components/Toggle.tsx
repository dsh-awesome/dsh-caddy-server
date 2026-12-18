import * as React from 'react';
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client';

export function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  const id = React.useId();
  return (
    <div className="dsh-caddy-server-toggle">
      <span>
        <span>{label}</span>
        {hint && <small id={id}>{hint}</small>}
      </span>
      <Switch
        checked={checked}
        label={label}
        describedBy={hint ? id : undefined}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}
