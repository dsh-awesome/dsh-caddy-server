import * as React from 'react';
import { IconChevronRightOutlineRegular as Next } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { Timestamp } from './Timestamp';

type RowProps = React.PropsWithChildren<{
  icon?: React.ReactNode;
  title: string;
  caption: React.ReactNode;
  time?: number;
  onClick?: () => void;
}>;

export function Row({ icon, title, caption, time, children, onClick }: RowProps) {
  const Wrap = onClick ? 'button' : 'div';
  return (
    <Wrap
      className={time === undefined ? 'dsh-caddy-server-row' : 'dsh-caddy-server-row dsh-caddy-server-event'}
      onClick={onClick}
    >
      {icon && <span className="dsh-caddy-server-symbol">{icon}</span>}
      <span className="dsh-caddy-server-body">
        <span className="dsh-caddy-server-name">{title}</span>
        {caption && <span className="dsh-caddy-server-caption">{caption}</span>}
      </span>
      {children}
      {time !== undefined && <Timestamp time={time} format="compact" />}
      {onClick && time === undefined && (
        <span className="dsh-caddy-server-arrow">
          <Next size={14} />
        </span>
      )}
    </Wrap>
  );
}
