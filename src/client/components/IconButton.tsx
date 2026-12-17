import * as React from 'react';
import { Button, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';

type Props = Omit<React.ComponentPropsWithRef<'button'>, 'children' | 'className'> & {
  label: string;
  icon: React.ReactNode;
};

export function IconButton({ label, icon, ...rest }: Props) {
  return (
    <Tooltip label={label} side="top" delayMs={300} portal>
      <Button variant="ghost" size="sm" className="dsh-caddy-server-icon" aria-label={label} {...rest}>
        {icon}
      </Button>
    </Tooltip>
  );
}
