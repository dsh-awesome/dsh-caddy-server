import type { Rule, Site } from '../../shared';
import { text } from '../locale';

/** Hides the default SSH port so an address reads the same everywhere. */
export function server(address: string) {
  return address.replace(/:22$/, '');
}

/** The site address as Caddy writes it. */
export function address({ host, https }: Pick<Rule, 'host' | 'https'>) {
  return https === 443 ? host : `${host}:${https}`;
}

export type TimeFormat = 'compact' | 'default' | 'full';

export function when(time: number, format: TimeFormat = 'default') {
  const date = new Date(time * 1000);
  const locale = document.documentElement.lang || undefined;
  if (format === 'full') return date.toLocaleString(locale);
  const today = format === 'compact' && date.toDateString() === new Date().toDateString();
  return date.toLocaleString(locale, {
    month: today ? undefined : 'short',
    day: today ? undefined : 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysLeft(site: Site) {
  return site.certificate ? (site.certificate.expires * 1000 - Date.now()) / 86_400_000 : undefined;
}

export function certificate(days?: number) {
  if (days === undefined) return text.common.unavailable;
  return days <= 0 ? text.certificates.expired : text.certificates.expires(Math.ceil(days));
}
