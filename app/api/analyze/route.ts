import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { analyzeFixtureRepository, analyzeRepository } from '@/src/lib/analysis/orchestrator';
import { parseGitHubRepositoryUrl, validateRepositoryInput } from '@/src/lib/analysis/github';
import { saveReport } from '@/src/lib/persistence/reports';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { repoUrl } = validateRepositoryInput(body);
    const parsed = parseGitHubRepositoryUrl(repoUrl);
    const report = parsed.owner.toLowerCase() === 'example'
      ? analyzeFixtureRepository(repoUrl)
      : await analyzeRepository(repoUrl);

    await saveReport(report);

    return NextResponse.json({
      status: 'completed',
      reportId: report.reportId,
      report,
    });
  } catch (error) {
    const message =
      error instanceof ZodError
        ? error.issues[0]?.message ?? 'Invalid request payload.'
        : error instanceof Error
          ? error.message
          : 'Analysis failed.';

    return NextResponse.json({ error: message }, { status: 400 });
  }
}
