import * as React from 'react';

import icon from '../styles/caddy-official.png';

export function CaddyIcon({ size = 16 }: { size?: number }) {
  return (
    <span className="cc-logo" aria-hidden="true" style={{ width: size, height: size, maskImage: `url(${icon})` }} />
  );
}
