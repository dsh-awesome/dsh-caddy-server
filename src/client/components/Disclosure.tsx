import * as React from 'react';
import {
  IconChevronDownOutlineRegular as Down,
  IconChevronRightOutlineRegular as Next,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

/**
 * A folding form section drawn like the host's provider editor sections: a divider, then a heading with a chevron
 * after it, right while folded and down while open. It opens on its own when it holds a problem, so the message is
 * never hidden.
 */
export function Disclosure({
  title,
  summary,
  open: initial,
  invalid,
  children,
}: React.PropsWithChildren<{ title: string; summary?: string; open?: boolean; invalid?: boolean }>) {
  const [open, setOpen] = React.useState(!!initial);
  const shown = open || !!invalid;
  return (
    <details className="dsh-caddy-server-fold" open={shown} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="dsh-caddy-server-fold-title">
          {title}
          {shown ? <Down size={14} /> : <Next size={14} />}
        </span>
        {summary && !shown && <span className="dsh-caddy-server-muted">{summary}</span>}
      </summary>
      <div className="dsh-caddy-server-fields">{children}</div>
    </details>
  );
}
