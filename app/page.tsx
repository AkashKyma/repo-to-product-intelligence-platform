import Link from 'next/link';
import { PageShell } from '@/components/PageShell';
import { RepoUrlForm } from '@/components/RepoUrlForm';

const capabilities = [
  'Clone and scan a public GitHub repository.',
  'Detect languages, frameworks, architecture patterns, and operational signals.',
  'Estimate product potential, monetization paths, and rebuild effort.',
  'Keep recent reports available through server storage plus browser cache fallback.',
];

export default function HomePage() {
  return (
    <PageShell
      eyebrow="Phase 1 · Analyzer MVP"
      title="Turn repositories into product intelligence"
      description="Paste a repository URL and get a structured technical + commercial report you can use for due diligence, roadmap planning, or MVP recreation."
      actions={<Link className="button button-secondary" href="/history">View report history</Link>}
    >
      <div className="hero-grid">
        <RepoUrlForm />
        <aside className="card sidebar-card">
          <h2>What this MVP delivers</h2>
          <ul className="insights-list">
            {capabilities.map((capability) => (
              <li key={capability}>{capability}</li>
            ))}
          </ul>
          <div className="note-banner">
            <strong>Manual review still matters.</strong>
            <p>
              This first release emphasizes deterministic evidence over opaque LLM output, so each recommendation stays explainable.
            </p>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
