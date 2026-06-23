import { ReportPageClient } from '@/components/ReportPageClient';
import { getReport } from '@/src/lib/persistence/reports';

export default async function ReportPage({ params }: { params: Promise<{ reportId: string }> }) {
  const { reportId } = await params;
  const report = await getReport(reportId);

  return <ReportPageClient reportId={reportId} initialReport={report} />;
}
