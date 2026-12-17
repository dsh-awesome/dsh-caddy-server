import { name } from '../shared';
import { CaddyIcon } from './components/CaddyIcon';
import type { ClientContext } from './context';
import { bindLocale, localized, text } from './locale';
import { CaddyManager } from './pages/CaddyManager';

export const inject = ['slots', 'locale'];

export function apply({ slots, locale }: ClientContext) {
  bindLocale(locale);
  slots.inject('main', () => slots.register({ name: 'main', key: name }, localized(CaddyManager)));
  slots.inject('sidebar.panellist', () =>
    slots.register({ name: 'sidebar.panellist', id: name, order: 40, label: () => text.title }, CaddyIcon),
  );
}
