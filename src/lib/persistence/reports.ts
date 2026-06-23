import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { AnalysisReport } from '@/src/types/report';
import { getWritableAppPath } from '@/src/lib/runtime/storage';

const REPORTS_DIR = getWritableAppPath('reports');

async function ensureReportsDirectory() {
  await fs.mkdir(REPORTS_DIR, { recursive: true });
}

function getReportPath(reportId: string) {
  return path.join(REPORTS_DIR, `${reportId}.json`);
}

export async function saveReport(report: AnalysisReport) {
  try {
    await ensureReportsDirectory();
    await fs.writeFile(getReportPath(report.reportId), JSON.stringify(report, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

export async function getReport(reportId: string) {
  try {
    const raw = await fs.readFile(getReportPath(reportId), 'utf8');
    return JSON.parse(raw) as AnalysisReport;
  } catch {
    return null;
  }
}

export async function listReports(limit = 20) {
  try {
    await ensureReportsDirectory();
    const entries = await fs.readdir(REPORTS_DIR);
    const reports = await Promise.all(
      entries
        .filter((entry) => entry.endsWith('.json'))
        .map(async (entry) => {
          const raw = await fs.readFile(path.join(REPORTS_DIR, entry), 'utf8');
          return JSON.parse(raw) as AnalysisReport;
        }),
    );

    return reports
      .sort((a, b) => new Date(b.repo.analyzedAt).getTime() - new Date(a.repo.analyzedAt).getTime())
      .slice(0, limit);
  } catch {
    return [] as AnalysisReport[];
  }
}
