import Link from 'next/link';
import { PageShell } from '@/components/PageShell';
import { SummaryMetric } from '@/components/SummaryMetric';
import { listReports } from '@/src/lib/persistence/reports';

export default async function HistoryPage() {
  const reports = await listReports(25);

  return (
    <PageShell
      eyebrow="Stored reports"
      title="Analysis history"
      description="Recent repository intelligence runs are stored locally so you can compare findings over time."
      actions={<Link className="button button-secondary" href="/">Analyze another repo</Link>}
    >
      <section className="card report-section">
        <div className="metrics-grid">
          <SummaryMetric label="Stored reports" value={reports.length} />
          <SummaryMetric label="Average commercial score" value={reports.length ? Math.round(reports.reduce((sum, report) => sum + report.commercial.score, 0) / reports.length) : 0} />
        </div>
      </section>

      <section className="history-list">
        {reports.length === 0 ? (
          <div className="card report-section">
            <h2>No reports yet</h2>
            <p className="muted">Run an analysis from the home page to populate this history view.</p>
          </div>
        ) : (
          reports.map((report) => (
            <Link key={report.reportId} href={`/reports/${report.reportId}`} className="card history-card">
              <div>
                <p className="eyebrow">{new Date(report.repo.analyzedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                <h2>{report.repo.displayName}</h2>
                <p className="muted">{report.repoSummary}</p>
              </div>
              <div className="history-meta">
                <span className="chip">{report.technical.architecture.shape}</span>
                <span className="chip">{report.commercial.score}/100 commercial score</span>
              </div>
            </Link>
          ))
        )}
      </section>
    </PageShell>
  );
}
