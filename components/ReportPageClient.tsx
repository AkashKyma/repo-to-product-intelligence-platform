'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageShell } from '@/components/PageShell';
import { ReportView } from '@/components/ReportView';
import { cacheBrowserReport, getBrowserCachedReport } from '@/src/lib/persistence/report-cache';
import type { AnalysisReport } from '@/src/types/report';

interface ReportPageClientProps {
  reportId: string;
  initialReport: AnalysisReport | null;
}

export function ReportPageClient({ reportId, initialReport }: ReportPageClientProps) {
  const [report, setReport] = useState<AnalysisReport | null>(initialReport);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>(initialReport ? 'ready' : 'loading');

  useEffect(() => {
    if (initialReport) {
      cacheBrowserReport(initialReport);
    }
  }, [initialReport]);

  useEffect(() => {
    let isActive = true;
    const cachedReport = getBrowserCachedReport(reportId);

    if (cachedReport) {
      setReport(cachedReport);
      setStatus('ready');
    }

    async function loadReport() {
      try {
        const response = await fetch(`/api/reports/${reportId}`, {
          cache: 'no-store',
        });

        if (!isActive) {
          return;
        }

        if (response.ok) {
          const nextReport = (await response.json()) as AnalysisReport;
          cacheBrowserReport(nextReport);
          setReport(nextReport);
          setStatus('ready');
          return;
        }

        if (response.status === 404 && !cachedReport && !initialReport) {
          setStatus('missing');
        }
      } catch {
        if (!cachedReport && !initialReport && isActive) {
          setStatus('missing');
        }
      }
    }

    loadReport();

    return () => {
      isActive = false;
    };
  }, [initialReport, reportId]);

  if (report) {
    return <ReportView report={report} />;
  }

  if (status === 'missing') {
    return (
      <PageShell
        eyebrow="Report lookup"
        title="Report not found"
        description="This report is not available from server storage or your browser cache anymore. Run the analyzer again to regenerate it."
        actions={
          <div className="page-actions-inline">
            <Link className="button button-secondary" href="/">
              Analyze another repo
            </Link>
            <Link className="button button-secondary" href="/history">
              View history
            </Link>
          </div>
        }
      >
        <section className="card report-section">
          <h2>Why this happens</h2>
          <p className="muted">
            Local deployment storage can be instance-specific. If the server copy disappears between requests and no browser-cached copy exists,
            the report can no longer be restored.
          </p>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell
      eyebrow="Report lookup"
      title="Loading report"
      description="Trying your browser cache first, then checking the server for the latest saved analysis."
      actions={
        <Link className="button button-secondary" href="/history">
          View history
        </Link>
      }
    >
      <section className="card report-section">
        <h2>Retrieving analysis</h2>
        <p className="muted">If the report was just generated in this browser, it should appear in a moment.</p>
      </section>
    </PageShell>
  );
}
