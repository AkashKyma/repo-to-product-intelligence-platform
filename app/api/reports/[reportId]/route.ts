import { NextResponse } from 'next/server';
import { getReport } from '@/src/lib/persistence/reports';

export async function GET(_: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const { reportId } = await params;
  const report = await getReport(reportId);

  if (!report) {
    return NextResponse.json({ error: 'Report not found.' }, { status: 404 });
  }

  return NextResponse.json(report);
}
