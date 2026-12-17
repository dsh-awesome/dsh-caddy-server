import * as React from 'react';

import { name } from '../shared';
import { CaddyIcon } from './components/CaddyIcon';
import { PluginConfig } from './components/PluginConfig';
import type { ClientContext } from './context';
import { bindLocale, localized, text } from './locale';
import { CaddyManager } from './pages/CaddyManager';

const packageName = '@dsh-awesome/' + name;

export const inject = ['slots', 'locale', 'layout'];

export function apply({ slots, locale, layout }: ClientContext) {
  bindLocale(locale);
  slots.inject('main', () => slots.register({ name: 'main', key: name }, localized(CaddyManager)));
  slots.inject('sidebar.panellist', () =>
    slots.register({ name: 'sidebar.panellist', id: name, order: 40, label: () => text.title }, CaddyIcon),
  );
  slots.inject('plugins.bundle.config', () =>
    slots.register(
      { name: 'plugins.bundle.config', key: packageName },
      localized(({ view }: { view: 'page' | 'summary' }) =>
        view === 'page' ? <PluginConfig open={() => layout.selectPanel(name)} /> : null,
      ),
    ),
  );
}
