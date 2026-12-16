import { address, type Rule } from '../../shared';

export function config(rule: Rule, prefix = '') {
  return [`${address(rule)} {`, `    reverse_proxy 127.0.0.1:${rule.port}`, '}']
    .map((line) => prefix + line)
    .join('\n');
}

export function when(time: number, compact = false) {
  const date = new Date(time * 1000);
  const today = compact && date.toDateString() === new Date().toDateString();
  return date.toLocaleString(document.documentElement.lang || navigator.language, {
    month: today ? undefined : 'short',
    day: today ? undefined : 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
