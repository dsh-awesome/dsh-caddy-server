import type { ComponentType } from 'react';

type Registration =
  | { name: 'main'; key: string }
  | { name: 'sidebar.panellist'; id: string; order: number; label: () => string }
  | { name: 'plugins.bundle.config'; key: string };

export interface ClientContext {
  locale: {
    getSnapshot(): { active: string };
    subscribe(notify: () => void): () => void;
  };
  slots: {
    inject(slot: string, register: () => unknown): void;
    register<P>(options: Registration, view: ComponentType<P>): unknown;
  };
  layout: {
    selectPanel(id: string | null): void;
  };
}
