interface SummaryMetricProps {
  label: string;
  value: string | number;
  tone?: 'default' | 'positive' | 'warning';
}

export function SummaryMetric({ label, value, tone = 'default' }: SummaryMetricProps) {
  return (
    <div className={`metric metric-${tone}`}>
      <span className="muted metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
    </div>
  );
}
