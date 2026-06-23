import Link from 'next/link';
import { PageShell } from '@/components/PageShell';

export default function NotFoundPage() {
  return (
    <PageShell
      eyebrow="404"
      title="Report not found"
      description="That analysis report is missing or has not been generated in this local environment yet."
      actions={<Link className="button button-secondary" href="/">Back to analyzer</Link>}
    >
      <section className="card report-section">
        <h2>What to do next</h2>
        <p className="muted">Return home, submit a repository URL, and the analyzer will generate a fresh report.</p>
      </section>
    </PageShell>
  );
}
