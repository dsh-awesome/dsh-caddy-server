import * as React from 'react';

import { name } from '../shared';
import { CaddyIcon } from './components/CaddyIcon';
import type { ClientContext } from './context';
import { text } from './locale';
import { Settings } from './pages/Settings';

export const inject = ['slots'];

const bundle = `@dsh-awesome/${name}`;

function PluginConfig({ view }: { view?: string }) {
  return view === 'summary' ? null : <Settings />;
}

export function apply({ slots }: ClientContext) {
  slots.inject('settings.section', () =>
    slots.register({ name: 'settings.section', id: name, order: 28, label: () => text.title }, Settings),
  );
  slots.inject('settings.section.icon', () =>
    slots.register({ name: 'settings.section.icon', id: name, order: 28 }, CaddyIcon),
  );
  slots.inject('plugins.bundle.config', () =>
    slots.register({ name: 'plugins.bundle.config', key: bundle }, PluginConfig),
  );
  slots.inject('plugins.row.config', () =>
    slots.register({ name: 'plugins.row.config', key: `${bundle}#${name}` }, PluginConfig),
  );
}
