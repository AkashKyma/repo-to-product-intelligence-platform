import type { ReactNode } from 'react';

interface ReportSectionCardProps {
  id?: string;
  title: string;
  description?: string;
  children: ReactNode;
}

export function ReportSectionCard({ id, title, description, children }: ReportSectionCardProps) {
  return (
    <section id={id} className="card report-section">
      <div className="section-heading">
        <h2>{title}</h2>
        {description ? <p className="muted">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
