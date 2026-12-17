import * as React from 'react';
import {
  Button,
  IconChevronDownOutlineRegular as Down,
  Menu,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

type ChoiceProps = Pick<React.ComponentProps<typeof Menu>, 'items' | 'selectedId' | 'onSelect'> & {
  label: string;
  hint?: string;
  icon?: React.ReactNode;
};

export function Choice({ label, hint, icon, items, selectedId, onSelect }: ChoiceProps) {
  const [open, setOpen] = React.useState(false);
  const anchor = React.useRef<HTMLButtonElement>(null);
  const button = (
    <Button
      ref={anchor}
      size="sm"
      className="dsh-caddy-server-select"
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      {icon}
      <span className="dsh-caddy-server-choice-label">{label}</span>
      <Down size={14} />
    </Button>
  );
  return (
    <Menu
      open={open}
      portal
      align="end"
      anchorRef={anchor}
      anchor={
        hint && !open ? (
          <Tooltip label={hint} side="bottom" delayMs={300} portal>
            {button}
          </Tooltip>
        ) : (
          button
        )
      }
      items={items}
      selectedId={selectedId}
      onSelect={(id) => {
        setOpen(false);
        onSelect(id);
      }}
      onClose={() => setOpen(false)}
    />
  );
}
