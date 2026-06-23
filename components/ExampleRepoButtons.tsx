interface ExampleRepoButtonsProps {
  onSelect: (value: string) => void;
}

const examples = [
  {
    label: 'Built-in demo report',
    value: 'https://github.com/example/repo-intel-sample',
    hint: 'Runs without cloning so the UI is always explorable.',
  },
  {
    label: 'OpenClaw source',
    value: 'https://github.com/openclaw/openclaw',
    hint: 'Real-world automation platform repository.',
  },
  {
    label: 'Next.js',
    value: 'https://github.com/vercel/next.js',
    hint: 'Large frontend framework with strong architecture signals.',
  },
];

export function ExampleRepoButtons({ onSelect }: ExampleRepoButtonsProps) {
  return (
    <div className="example-grid">
      {examples.map((example) => (
        <button key={example.value} className="example-card" type="button" onClick={() => onSelect(example.value)}>
          <span className="example-title">{example.label}</span>
          <span className="muted">{example.hint}</span>
        </button>
      ))}
    </div>
  );
}
