declare module '@deepseek-ai/dsh-client-ui-primitives/client' {
  import type { ComponentType, ComponentPropsWithRef, ReactElement, ReactNode } from 'react';

  export const Button: ComponentType<
    ComponentPropsWithRef<'button'> & {
      variant?: 'ghost' | 'primary' | 'outline';
      size?: 'sm' | 'md';
      icon?: ReactNode;
    }
  >;
  export const StateDot: ComponentType<{ state: 'done' | 'error' | 'idle' | 'warning' | 'ongoing'; size: number }>;
  export const Modal: ComponentType<{
    open: boolean;
    title: string;
    description?: string;
    backdropBlur?: boolean;
    onClose: () => void;
    closeLabel: string;
    footer?: ReactNode;
    className?: string;
    contentClassName?: string;
    children: ReactNode;
  }>;
  export const Input: ComponentType<ComponentPropsWithRef<'input'> & { icon?: ReactNode }>;
  export function SegmentedControl<Value extends string>(props: {
    id: string;
    value: Value;
    options: readonly { value: Value; label: string }[];
    onChange: (value: Value) => void;
    label: string;
    disabled?: boolean;
    className?: string;
  }): ReactNode;
  export const Switch: ComponentType<{
    checked: boolean;
    onChange: (next: boolean) => void;
    label: string;
    disabled?: boolean;
    describedBy?: string;
  }>;
  export const Tag: ComponentType<{ tone: 'neutral' | 'warning' | 'danger'; children: ReactNode }>;
  export const Menu: ComponentType<{
    open: boolean;
    anchor: ReactNode;
    anchorRef: import('react').RefObject<HTMLElement | null>;
    portal: boolean;
    align?: 'start' | 'end';
    items: { id: string; label: string; icon?: ReactNode }[];
    selectedId?: string;
    onSelect(id: string): void;
    onClose(): void;
  }>;
  export const Tooltip: ComponentType<{
    label: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
    delayMs?: number;
    maxWidth?: number;
    openOnClick?: boolean;
    portal?: boolean;
    children: ReactElement;
  }>;

  type Icon = ComponentType<{ size?: number }>;
  export const IconChevronDownOutlineRegular: Icon;
  export const IconClockOutlineRegular: Icon;
  export const IconCloseOutlineRegular: Icon;
  export const IconFlatListOutlineRegular: Icon;
  export const IconFolderCloseRegular: Icon;
  export const IconFollowsystemOutlineRegular: Icon;
  export const IconRightUpOutlineRegular: Icon;
  export const IconSearchOutlineRegular: Icon;
  export const IconShieldOutlineRegular: Icon;
  export const IconTerminalOutlineRegular: Icon;
  export const IconWarningOutlineRegular: Icon;
  export const IconGlobeOutlineRegular: Icon;
  export const IconPlusOutlineRegular: Icon;
  export const IconPlayOutlineRegular: Icon;
  export const IconChevronLeftOutlineMedium: Icon;
  export const IconListPenOutlineRegular: Icon;
  export const IconEditOutlineRegular: Icon;
  export const IconEyeOutlineRegular: Icon;
  export const IconChevronRightOutlineRegular: Icon;
  export function isMobileDevice(): boolean;

  export interface CodeToolbarLabels {
    codeLabel: string;
    wrapLabel: string;
    unwrapLabel: string;
  }
  export const CodeBlock: ComponentType<{
    code: string;
    lang?: string;
    copyLabel: string;
    copiedLabel: string;
    toolbarLabels?: CodeToolbarLabels;
    className?: string;
  }>;
  export const DiffBlock: ComponentType<{
    diffs: { path: string; oldText: string | null; newText: string }[];
    labels: CodeToolbarLabels & {
      copy: string;
      copied: string;
      collapseAria: string;
      expandAria: (hidden: number) => string;
      collapse: string;
      expand: (hidden: number) => string;
    };
    maxLines?: number;
    className?: string;
  }>;
}
