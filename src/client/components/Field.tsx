import * as React from 'react';

type FieldProps = React.PropsWithChildren<{
  label: string;
  hint?: string;
  error?: string;
  /** Several controls share the caption, so it names a group instead of one control. */
  group?: boolean;
}>;

export function Field({ label, hint, error, group, children }: FieldProps) {
  const id = React.useId();
  const noteId = `${id}-note`;
  const note = error ? (
    <small id={noteId} role="alert">
      {error}
    </small>
  ) : (
    hint && (
      <small id={noteId} className="dsh-caddy-server-note">
        {hint}
      </small>
    )
  );
  if (group) {
    return (
      <div
        className="dsh-caddy-server-field"
        role="group"
        aria-labelledby={id}
        aria-describedby={note ? noteId : undefined}
      >
        <span id={id}>{label}</span>
        {children}
        {note}
      </div>
    );
  }
  // The note stays outside the label, so it describes the control instead of joining its name.
  const control =
    note && React.isValidElement<{ 'aria-describedby'?: string }>(children)
      ? React.cloneElement(children, { 'aria-describedby': noteId })
      : children;
  return (
    <div className="dsh-caddy-server-field">
      <label className="dsh-caddy-server-label">
        <span>{label}</span>
        {control}
      </label>
      {note}
    </div>
  );
}
