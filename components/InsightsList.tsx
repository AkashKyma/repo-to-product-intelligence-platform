interface InsightsListProps {
  items: string[];
  ordered?: boolean;
}

export function InsightsList({ items, ordered = false }: InsightsListProps) {
  const ListTag = ordered ? 'ol' : 'ul';

  return (
    <ListTag className="insights-list">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ListTag>
  );
}
