declare module '*.png' {
  const url: string;
  export default url;
}

declare module '*.py' {
  const source: string;
  export default source;
}

declare module '@deepseek-ai/dsh-client-ui-primitives/client' {
  import type { ComponentType, ComponentPropsWithRef, ReactNode } from 'react';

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
    onClose: () => void;
    closeLabel: string;
    footer?: ReactNode;
    children: ReactNode;
  }>;
  export const Input: ComponentType<ComponentPropsWithRef<'input'> & { icon?: ReactNode }>;
  export function SegmentedControl<Value extends string>(props: {
    id: string;
    value: Value;
    options: readonly { value: Value; label: string }[];
    onChange: (value: Value) => void;
    label: string;
    className?: string;
  }): ReactNode;
  export const Tag: ComponentType<{ tone: 'neutral' | 'warning' | 'danger'; children: ReactNode }>;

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
  export const PermissionIconReadOnlyRegular: Icon;
  export const IconGlobeOutlineRegular: Icon;
  export const IconPlusOutlineRegular: Icon;
  export const IconChevronLeftOutlineMedium: Icon;
  export const IconChevronRightOutlineRegular: Icon;
}
