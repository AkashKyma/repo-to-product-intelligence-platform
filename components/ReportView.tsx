import Link from 'next/link';
import { InsightsList } from '@/components/InsightsList';
import { PageShell } from '@/components/PageShell';
import { ReportSectionCard } from '@/components/ReportSectionCard';
import { SectionNav } from '@/components/SectionNav';
import { SummaryMetric } from '@/components/SummaryMetric';
import type { AnalysisReport } from '@/src/types/report';

const sections = [
  { id: 'summary', label: 'Summary' },
  { id: 'stack', label: 'Tech stack' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'features', label: 'Features' },
  { id: 'risks', label: 'Risks' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'recommendations', label: 'Recommendations' },
  { id: 'signals', label: 'Raw signals' },
];

interface ReportViewProps {
  report: AnalysisReport;
}

export function ReportView({ report }: ReportViewProps) {
  return (
    <PageShell
      eyebrow="Repository intelligence report"
      title={report.repo.displayName}
      description={report.repoSummary}
      actions={
        <div className="page-actions-inline">
          <Link className="button button-secondary" href="/history">
            View history
          </Link>
          <Link className="button button-secondary" href="/">
            Analyze another repo
          </Link>
        </div>
      }
    >
      <SectionNav sections={sections} />

      <ReportSectionCard id="summary" title="Executive summary" description="High-signal takeaways for technical and product stakeholders.">
        <div className="metrics-grid">
          <SummaryMetric label="Architecture" value={report.technical.architecture.shape} />
          <SummaryMetric
            label="Complexity"
            value={`${report.technical.complexity.level} · ${report.technical.complexity.score}/100`}
            tone={report.technical.complexity.level === 'high' ? 'warning' : 'default'}
          />
          <SummaryMetric
            label="Commercial score"
            value={`${report.commercial.score}/100`}
            tone={report.commercial.score >= 70 ? 'positive' : 'default'}
          />
        </div>
        <p className="lead-copy">{report.technical.summary}</p>
      </ReportSectionCard>

      <ReportSectionCard id="stack" title="Detected tech stack" description="Languages, frameworks, deployment surfaces, and runtime hints.">
        <div className="tag-cluster">
          {report.technical.stack.languages.map((language) => (
            <span key={language.name} className="chip">{language.name} · {language.files} files</span>
          ))}
          {report.technical.stack.frameworks.map((framework) => (
            <span key={framework} className="chip">{framework}</span>
          ))}
          {report.technical.stack.testing.map((tool) => (
            <span key={tool} className="chip">Testing: {tool}</span>
          ))}
          {report.technical.stack.deployment.map((target) => (
            <span key={target} className="chip">Deploy: {target}</span>
          ))}
        </div>
      </ReportSectionCard>

      <ReportSectionCard id="architecture" title="Architecture overview" description="Deterministic inferences from repository layout and dependency signals.">
        <p className="lead-copy">{report.technical.architecture.summary}</p>
        <InsightsList items={report.technical.architecture.evidence} />
      </ReportSectionCard>

      <ReportSectionCard id="features" title="Feature and module breakdown" description="Likely product capabilities inferred from folder structure and docs.">
        <div className="feature-grid">
          {report.technical.features.map((feature) => (
            <article key={feature.name} className="feature-card">
              <div className="feature-header">
                <h3>{feature.name}</h3>
                <span className="chip">{feature.confidence} confidence</span>
              </div>
              <p>{feature.description}</p>
              <InsightsList items={feature.evidence} />
            </article>
          ))}
        </div>
      </ReportSectionCard>

      <ReportSectionCard id="risks" title="Dependency and delivery risks" description="Signals that may affect security, maintainability, or delivery speed.">
        <div className="feature-grid">
          {report.technical.dependencyInsights.map((insight) => (
            <article key={insight.name} className="feature-card">
              <div className="feature-header">
                <h3>{insight.name}</h3>
                <span className="chip">{insight.riskLevel} risk</span>
              </div>
              <p>{insight.summary}</p>
            </article>
          ))}
        </div>
        <div className="note-banner subtle-banner">
          <strong>Manual review notes</strong>
          <InsightsList items={report.manualReview.map((note) => `${note.title}: ${note.detail}`)} />
        </div>
      </ReportSectionCard>

      <ReportSectionCard id="commercial" title="Commercial potential" description="Market shape, buyers, monetization ideas, and positioning angles.">
        <div className="metrics-grid">
          <SummaryMetric label="Market category" value={report.commercial.marketCategory} />
          <SummaryMetric label="Effort estimate" value={report.commercial.effortEstimate} />
          <SummaryMetric label="Maintenance" value={report.commercial.maintenanceComplexity} />
        </div>
        <p className="lead-copy">{report.commercial.summary}</p>
        <div className="two-column-grid">
          <div>
            <h3>Target users</h3>
            <InsightsList items={report.commercial.targetUsers} />
          </div>
          <div>
            <h3>Monetization ideas</h3>
            <InsightsList items={report.commercial.monetizationIdeas} />
          </div>
          <div>
            <h3>Moat signals</h3>
            <InsightsList items={report.commercial.moatSignals} />
          </div>
          <div>
            <h3>Competitive angles</h3>
            <InsightsList items={report.commercial.competitorAngles} />
          </div>
        </div>
      </ReportSectionCard>

      <ReportSectionCard id="recommendations" title="Rebuild recommendations" description="Suggested scope control for an MVP recreation effort.">
        <div className="two-column-grid">
          <div>
            <h3>MVP scope</h3>
            <InsightsList items={report.recommendations.mvpScope} ordered />
          </div>
          <div>
            <h3>Recommended stack</h3>
            <InsightsList items={report.recommendations.recommendedStack} />
          </div>
          <div>
            <h3>Milestones</h3>
            <InsightsList items={report.recommendations.milestones} ordered />
          </div>
          <div>
            <h3>Key risks</h3>
            <InsightsList items={report.recommendations.risks} />
          </div>
        </div>
      </ReportSectionCard>

      <ReportSectionCard id="signals" title="Raw repository signals" description="Evidence captured directly from the repository scan.">
        <div className="metrics-grid">
          <SummaryMetric label="Files scanned" value={report.rawSignals.fileCount} />
          <SummaryMetric label="Top-level directories" value={report.rawSignals.directories.length} />
          <SummaryMetric label="Manifest files" value={report.rawSignals.manifestFiles.length} />
        </div>
        <div className="two-column-grid">
          <div>
            <h3>Manifest files</h3>
            <InsightsList
              items={
                report.rawSignals.manifestFiles.length
                  ? report.rawSignals.manifestFiles
                  : ['No common manifest files detected in the scanned subset.']
              }
            />
          </div>
          <div>
            <h3>Signal files</h3>
            <InsightsList items={report.rawSignals.signalFiles.map((file) => `${file.path} — ${file.reason}`)} />
          </div>
        </div>
        {report.rawSignals.readmeExcerpt ? (
          <div className="readme-preview">
            <h3>README excerpt</h3>
            <pre>{report.rawSignals.readmeExcerpt}</pre>
          </div>
        ) : null}
      </ReportSectionCard>
    </PageShell>
  );
}
