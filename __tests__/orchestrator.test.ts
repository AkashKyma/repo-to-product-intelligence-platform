import { describe, expect, it } from 'vitest';
import { analyzeFixtureRepository } from '@/src/lib/analysis/orchestrator';

describe('analyzeFixtureRepository', () => {
  it('creates a complete report shape for the demo repository', () => {
    const report = analyzeFixtureRepository('https://github.com/example/repo-intel-sample');

    expect(report.reportId).toContain('example-repo-intel-sample');
    expect(report.technical.stack.frameworks).toContain('Next.js');
    expect(report.commercial.marketCategory).toBe('Analytics or intelligence platform');
    expect(report.recommendations.mvpScope.length).toBeGreaterThan(0);
  });
});
