'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useMemo, useState } from 'react';
import { ExampleRepoButtons } from '@/components/ExampleRepoButtons';
import { cacheBrowserReport } from '@/src/lib/persistence/report-cache';
import type { AnalysisReport } from '@/src/types/report';

const statusCopy: Record<string, string> = {
  idle: 'Paste a public GitHub URL to generate a technical and commercial intelligence report.',
  validating: 'Validating the repository URL…',
  analyzing: 'Fetching and analyzing the repository…',
  redirecting: 'Report ready. Redirecting…',
};

export function RepoUrlForm() {
  const router = useRouter();
  const [repoUrl, setRepoUrl] = useState('https://github.com/example/repo-intel-sample');
  const [status, setStatus] = useState<keyof typeof statusCopy>('idle');
  const [error, setError] = useState('');

  const helper = useMemo(() => statusCopy[status], [status]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setStatus('validating');

    const trimmed = repoUrl.trim();
    if (!trimmed) {
      setError('Repository URL is required.');
      setStatus('idle');
      return;
    }

    setStatus('analyzing');

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ repoUrl: trimmed }),
      });

      const payload = (await response.json()) as {
        error?: string;
        reportId?: string;
        report?: AnalysisReport;
      };

      if (!response.ok || !payload.reportId || !payload.report) {
        throw new Error(payload.error ?? 'Analysis failed.');
      }

      cacheBrowserReport(payload.report);
      setStatus('redirecting');
      router.push(`/reports/${payload.reportId}`);
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : 'Analysis failed.');
      setStatus('idle');
    }
  }

  return (
    <div className="card form-card">
      <form className="repo-form" onSubmit={handleSubmit}>
        <label className="label" htmlFor="repoUrl">
          GitHub repository URL
        </label>
        <div className="form-row">
          <input
            id="repoUrl"
            name="repoUrl"
            className="input"
            value={repoUrl}
            onChange={(event) => setRepoUrl(event.target.value)}
            placeholder="https://github.com/owner/repo"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="button" type="submit" disabled={status !== 'idle'}>
            {status === 'idle' ? 'Analyze repository' : 'Working…'}
          </button>
        </div>
        <p className="muted">{helper}</p>
        {error ? <p className="error-text">{error}</p> : null}
      </form>

      <div className="form-divider" />
      <div>
        <h2 className="subheading">Try an example</h2>
        <ExampleRepoButtons onSelect={setRepoUrl} />
      </div>
    </div>
  );
}
