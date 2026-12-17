import * as React from 'react';

export function Blank({ icon, text, children }: React.PropsWithChildren<{ icon: React.ReactNode; text: string }>) {
  return (
    <div className="dsh-caddy-server-blank">
      {icon}
      {text}
      {children}
    </div>
  );
}
