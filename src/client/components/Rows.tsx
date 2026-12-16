import * as React from 'react';
import {
  Button,
  StateDot,
  IconWarningOutlineRegular as Warning,
  IconChevronRightOutlineRegular as Next,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { when } from '../lib/format';
import { text } from '../locale';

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
    <Wrap className={time === undefined ? 'cc-row' : 'cc-row cc-event'} onClick={onClick}>
      {icon && <span className="cc-symbol">{icon}</span>}
      <span className="cc-body">
        <span className="cc-name" title={title}>
          {title}
        </span>
        {caption && <span className="cc-caption">{caption}</span>}
      </span>
      {children}
      {time !== undefined && (
        <time className="cc-muted cc-time" title={when(time)}>
          {when(time, true)}
        </time>
      )}
      {onClick && time === undefined && (
        <span className="cc-arrow">
          <Next size={14} />
        </span>
      )}
    </Wrap>
  );
}

export function Blank({ icon, text, children }: React.PropsWithChildren<{ icon: React.ReactNode; text: string }>) {
  return (
    <div className="cc-blank">
      {icon}
      {text}
      {children}
    </div>
  );
}

export function Notice({
  message,
  retry,
  icon = <Warning size={20} />,
}: {
  message?: string;
  retry: () => void;
  icon?: React.ReactNode;
}) {
  return message ? (
    <Blank icon={icon} text={message}>
      <Button variant="outline" size="sm" onClick={retry}>
        {text.retry}
      </Button>
    </Blank>
  ) : (
    <div className="cc-blank" role="status" aria-label={text.loading}>
      <StateDot state="ongoing" size={16} />
    </div>
  );
}

export function Info({ name, children }: React.PropsWithChildren<{ name: string }>) {
  return (
    <div className="cc-info">
      <span>{name}</span>
      <span>{children}</span>
    </div>
  );
}
