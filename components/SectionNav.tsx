interface SectionNavProps {
  sections: Array<{ id: string; label: string }>;
}

export function SectionNav({ sections }: SectionNavProps) {
  return (
    <nav className="section-nav card" aria-label="Report sections">
      {sections.map((section) => (
        <a key={section.id} href={`#${section.id}`} className="chip chip-link">
          {section.label}
        </a>
      ))}
    </nav>
  );
}
