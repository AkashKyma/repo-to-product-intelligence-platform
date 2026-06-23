import type { AnalysisReport } from '@/src/types/report';

const REPORT_CACHE_KEY_PREFIX = 'repo-intel:report:';
const REPORT_INDEX_KEY = 'repo-intel:report-index';
const MAX_CACHED_REPORTS = 25;

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function safeParseJson<T>(raw: string | null) {
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function getStorages() {
  if (typeof window === 'undefined') {
    return [] as StorageLike[];
  }

  return [window.sessionStorage, window.localStorage];
}

export function getReportCacheKey(reportId: string) {
  return `${REPORT_CACHE_KEY_PREFIX}${reportId}`;
}

export function readCachedReportFromStorage(reportId: string, storage: StorageLike | null | undefined) {
  if (!storage) {
    return null;
  }

  return safeParseJson<AnalysisReport>(storage.getItem(getReportCacheKey(reportId)));
}

export function readCachedReportIndex(storage: StorageLike | null | undefined) {
  if (!storage) {
    return [] as string[];
  }

  const reportIds = safeParseJson<string[]>(storage.getItem(REPORT_INDEX_KEY));
  return Array.isArray(reportIds) ? reportIds.filter((reportId) => typeof reportId === 'string' && reportId.length > 0) : [];
}

function writeCachedReportIndex(reportIds: string[], storage: StorageLike | null | undefined) {
  if (!storage) {
    return false;
  }

  storage.setItem(REPORT_INDEX_KEY, JSON.stringify(reportIds.slice(0, MAX_CACHED_REPORTS)));
  return true;
}

export function cacheReportInStorage(report: AnalysisReport, storage: StorageLike | null | undefined) {
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(getReportCacheKey(report.reportId), JSON.stringify(report));
    const nextReportIds = [report.reportId, ...readCachedReportIndex(storage).filter((reportId) => reportId !== report.reportId)];
    writeCachedReportIndex(nextReportIds, storage);
    return true;
  } catch {
    return false;
  }
}

export function listCachedReportsFromStorage(storage: StorageLike | null | undefined) {
  return readCachedReportIndex(storage)
    .map((reportId) => readCachedReportFromStorage(reportId, storage))
    .filter((report): report is AnalysisReport => Boolean(report))
    .sort((left, right) => new Date(right.repo.analyzedAt).getTime() - new Date(left.repo.analyzedAt).getTime());
}

export function mergeReportsById(...groups: AnalysisReport[][]) {
  const reportsById = new Map<string, AnalysisReport>();

  for (const group of groups) {
    for (const report of group) {
      const current = reportsById.get(report.reportId);
      if (!current || new Date(report.repo.analyzedAt).getTime() >= new Date(current.repo.analyzedAt).getTime()) {
        reportsById.set(report.reportId, report);
      }
    }
  }

  return Array.from(reportsById.values()).sort(
    (left, right) => new Date(right.repo.analyzedAt).getTime() - new Date(left.repo.analyzedAt).getTime(),
  );
}

export function cacheBrowserReport(report: AnalysisReport) {
  let stored = false;

  for (const storage of getStorages()) {
    stored = cacheReportInStorage(report, storage) || stored;
  }

  return stored;
}

export function getBrowserCachedReport(reportId: string) {
  for (const storage of getStorages()) {
    const cachedReport = readCachedReportFromStorage(reportId, storage);
    if (cachedReport) {
      return cachedReport;
    }
  }

  return null;
}

export function listBrowserCachedReports() {
  return mergeReportsById(...getStorages().map((storage) => listCachedReportsFromStorage(storage)));
}
