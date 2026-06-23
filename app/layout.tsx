import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Repo to Product Intelligence Platform',
  description: 'Analyze GitHub repositories for technical architecture, product potential, and MVP recreation guidance.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <div className="app-frame">
          <div className="app-chrome">
            <span className="brand-mark">◌</span>
            <span>Repo to Product Intelligence Platform</span>
          </div>
          {children}
        </div>
      </body>
    </html>
  );
}
