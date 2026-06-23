import { NextResponse } from 'next/server';
import { listReports } from '@/src/lib/persistence/reports';

export async function GET() {
  const reports = await listReports(25);
  return NextResponse.json({ reports });
}
