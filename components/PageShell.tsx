import type { ReactNode } from 'react';

interface PageShellProps {
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
}

export function PageShell({ eyebrow, title, description, children, actions }: PageShellProps) {
  return (
    <div className="page-shell">
      <header className="page-header card">
        <div>
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <h1>{title}</h1>
          <p className="muted page-description">{description}</p>
        </div>
        {actions ? <div className="page-actions">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}
