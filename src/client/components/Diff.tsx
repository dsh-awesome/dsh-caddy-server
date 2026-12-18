import * as React from 'react';
import { DiffBlock } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Change } from '../../shared';
import { text } from '../locale';

/** The host's code card header; Caddyfile has no highlighter, so the card is named after it. */
export function toolbar() {
  return { codeLabel: text.file.name, wrapLabel: text.code.wrap, unwrapLabel: text.code.unwrap };
}

/** What a change removes from and writes to the Caddyfile, drawn by the host's diff card. */
export function Diff({ blocks }: { blocks: Change['blocks'] }) {
  const { code } = text;
  return (
    <DiffBlock
      className="dsh-caddy-server-card"
      diffs={[{ path: '/etc/caddy/Caddyfile', oldText: blocks.before, newText: blocks.after ?? '' }]}
      labels={{
        ...toolbar(),
        copy: code.copy,
        copied: code.copied,
        collapseAria: code.collapseDiff,
        expandAria: code.expandDiff,
        collapse: code.collapse,
        expand: code.more,
      }}
      // The user is about to write this change, so none of it is folded away.
      maxLines={Infinity}
    />
  );
}
