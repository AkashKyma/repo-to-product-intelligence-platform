import { HistoryPageClient } from '@/components/HistoryPageClient';
import { listReports } from '@/src/lib/persistence/reports';

export default async function HistoryPage() {
  const reports = await listReports(25);

  return <HistoryPageClient initialReports={reports} />;
}
