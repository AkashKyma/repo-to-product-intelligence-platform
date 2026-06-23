import { describe, expect, it } from 'vitest';
import { cacheReportInStorage, listCachedReportsFromStorage, mergeReportsById, readCachedReportFromStorage } from '@/src/lib/persistence/report-cache';
import type { AnalysisReport } from '@/src/types/report';

class MemoryStorage {
  private readonly store = new Map<string, string>();

  getItem(key: string) {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.store.set(key, value);
  }

  removeItem(key: string) {
    this.store.delete(key);
  }
}

function createReport(reportId: string, analyzedAt: string): AnalysisReport {
  return {
    reportId,
    repo: {
      url: `https://github.com/example/${reportId}`,
      owner: 'example',
      name: reportId,
      cloneUrl: `https://github.com/example/${reportId}.git`,
      displayName: `example/${reportId}`,
      analyzedAt,
    },
    repoSummary: `${reportId} summary`,
    technical: {
      summary: 'Technical summary',
      stack: {
        languages: [{ name: 'TypeScript', files: 5 }],
        frameworks: ['Next.js'],
        runtimes: ['Node.js'],
        packageManagers: ['npm'],
        testing: ['Vitest'],
        deployment: ['Vercel'],
        data: [],
        infra: [],
      },
      architecture: {
        shape: 'Server-rendered web application',
        confidence: 'high',
        summary: 'Architecture summary',
        evidence: ['Evidence'],
      },
      features: [
        {
          name: 'Feature',
          description: 'Feature description',
          confidence: 'medium',
          evidence: ['Feature evidence'],
        },
      ],
      dependencyInsights: [
        {
          name: 'Dependency insight',
          kind: 'dependency',
          riskLevel: 'low',
          summary: 'Dependency summary',
        },
      ],
      complexity: {
        level: 'moderate',
        score: 52,
        summary: 'Complexity summary',
        drivers: ['Driver'],
      },
    },
    commercial: {
      marketCategory: 'Analytics or intelligence platform',
      targetUsers: ['Product teams'],
      monetizationIdeas: ['Subscription'],
      moatSignals: ['Signal'],
      maintenanceComplexity: 'Moderate',
      effortEstimate: '4-8 weeks',
      score: 72,
      summary: 'Commercial summary',
      competitorAngles: ['Angle'],
    },
    recommendations: {
      mvpScope: ['Scope'],
      recommendedStack: ['Next.js'],
      milestones: ['Milestone'],
      risks: ['Risk'],
    },
    manualReview: [{ title: 'Note', detail: 'Detail' }],
    rawSignals: {
      fileCount: 10,
      directories: ['app'],
      manifestFiles: ['package.json'],
      signalFiles: [{ path: 'package.json', reason: 'Manifest' }],
      readmeExcerpt: 'README',
    },
  };
}

describe('report cache helpers', () => {
  it('stores and retrieves reports from a provided storage implementation', () => {
    const storage = new MemoryStorage();
    const report = createReport('report-a', '2026-06-23T09:00:00.000Z');

    expect(cacheReportInStorage(report, storage)).toBe(true);
    expect(readCachedReportFromStorage('report-a', storage)?.reportId).toBe('report-a');
    expect(listCachedReportsFromStorage(storage)).toHaveLength(1);
  });

  it('keeps the newest reports first and de-duplicates by report id', () => {
    const storage = new MemoryStorage();
    const older = createReport('report-a', '2026-06-23T09:00:00.000Z');
    const newer = createReport('report-b', '2026-06-23T10:00:00.000Z');
    const refreshed = createReport('report-a', '2026-06-23T11:00:00.000Z');

    cacheReportInStorage(older, storage);
    cacheReportInStorage(newer, storage);
    cacheReportInStorage(refreshed, storage);

    const reports = listCachedReportsFromStorage(storage);
    expect(reports.map((report) => report.reportId)).toEqual(['report-a', 'report-b']);
    expect(reports[0]?.repo.analyzedAt).toBe('2026-06-23T11:00:00.000Z');
  });

  it('merges server and browser reports without duplicates', () => {
    const serverReport = createReport('report-a', '2026-06-23T09:00:00.000Z');
    const cachedReport = createReport('report-a', '2026-06-23T10:00:00.000Z');
    const secondCachedReport = createReport('report-b', '2026-06-23T08:00:00.000Z');

    const reports = mergeReportsById([serverReport], [cachedReport, secondCachedReport]);

    expect(reports.map((report) => report.reportId)).toEqual(['report-a', 'report-b']);
    expect(reports[0]?.repo.analyzedAt).toBe('2026-06-23T10:00:00.000Z');
  });
});
