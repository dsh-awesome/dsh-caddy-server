import type { ComponentType } from 'react';

type Registration =
  | { name: 'main'; key: string }
  | { name: 'sidebar.panellist'; id: string; order: number; label: () => string };

export interface ClientContext {
  locale: {
    getSnapshot(): { active: string };
    subscribe(notify: () => void): () => void;
  };
  slots: {
    inject(slot: string, register: () => unknown): void;
    register<P>(options: Registration, view: ComponentType<P>): unknown;
  };
}
