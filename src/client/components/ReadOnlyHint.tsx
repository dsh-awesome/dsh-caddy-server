import * as React from 'react';
import {
  Tooltip,
  PermissionIconReadOnlyRegular as Locked,
  IconWarningOutlineRegular as Warning,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { ReadOnlyReason } from '../../shared';
import { text } from '../locale';

// Reasons the user can resolve by connecting differently, as opposed to Caddy being in a bad state.
const access: (ReadOnlyReason | null)[] = ['permission', 'service', 'limit'];

export function ReadOnlyHint({ reason }: { reason: ReadOnlyReason | null }) {
  const hint = text.access.reason[reason ?? 'unavailable'];
  const Icon = access.includes(reason) ? Locked : Warning;
  return (
    <Tooltip label={`${text.access.label}\n${hint}`} side="top" delayMs={300} portal>
      <span
        className="dsh-caddy-server-hint"
        data-tone={Icon === Warning ? 'warning' : undefined}
        role="img"
        tabIndex={0}
        aria-label={`${text.access.label}: ${hint}`}
      >
        <Icon size={16} />
      </span>
    </Tooltip>
  );
}
