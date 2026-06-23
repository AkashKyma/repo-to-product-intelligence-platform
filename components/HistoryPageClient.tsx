'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { PageShell } from '@/components/PageShell';
import { SummaryMetric } from '@/components/SummaryMetric';
import { cacheBrowserReport, listBrowserCachedReports, mergeReportsById } from '@/src/lib/persistence/report-cache';
import type { AnalysisReport } from '@/src/types/report';

interface HistoryPageClientProps {
  initialReports: AnalysisReport[];
}

export function HistoryPageClient({ initialReports }: HistoryPageClientProps) {
  const [reports, setReports] = useState(initialReports);

  const averageCommercialScore = useMemo(
    () => (reports.length ? Math.round(reports.reduce((sum, report) => sum + report.commercial.score, 0) / reports.length) : 0),
    [reports],
  );

  useEffect(() => {
    initialReports.forEach((report) => {
      cacheBrowserReport(report);
    });

    const cachedReports = listBrowserCachedReports();
    if (cachedReports.length > 0) {
      setReports((currentReports) => mergeReportsById(currentReports, cachedReports).slice(0, 25));
    }

    let isActive = true;

    async function refreshHistory() {
      try {
        const response = await fetch('/api/history', {
          cache: 'no-store',
        });

        if (!response.ok || !isActive) {
          return;
        }

        const payload = (await response.json()) as { reports?: AnalysisReport[] };
        const apiReports = Array.isArray(payload.reports) ? payload.reports : [];

        apiReports.forEach((report) => {
          cacheBrowserReport(report);
        });

        setReports(mergeReportsById(apiReports, listBrowserCachedReports()).slice(0, 25));
      } catch {
        if (!isActive) {
          return;
        }

        setReports((currentReports) => mergeReportsById(currentReports, listBrowserCachedReports()).slice(0, 25));
      }
    }

    refreshHistory();

    return () => {
      isActive = false;
    };
  }, [initialReports]);

  return (
    <PageShell
      eyebrow="Stored reports"
      title="Analysis history"
      description="Recent repository intelligence runs are merged from available server storage and this browser's cached analyses."
      actions={<Link className="button button-secondary" href="/">Analyze another repo</Link>}
    >
      <section className="card report-section">
        <div className="metrics-grid">
          <SummaryMetric label="Available reports" value={reports.length} />
          <SummaryMetric label="Average commercial score" value={averageCommercialScore} />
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
