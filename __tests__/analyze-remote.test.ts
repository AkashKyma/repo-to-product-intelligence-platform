import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('analyzeRepository remote fallback', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('falls back to the GitHub API when git is unavailable', async () => {
    vi.doMock('node:child_process', () => ({
      execFile: (_file: string, _args: string[], _options: unknown, callback: (error: Error) => void) => {
        callback(new Error('spawn git ENOENT'));
      },
    }));

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);

        if (url === 'https://api.github.com/repos/openclaw/openclaw') {
          return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
        }

        if (url === 'https://api.github.com/repos/openclaw/openclaw/git/trees/main?recursive=1') {
          return new Response(
            JSON.stringify({
              tree: [
                { path: 'README.md', type: 'blob' },
                { path: 'app', type: 'tree' },
                { path: 'app/page.tsx', type: 'blob' },
                { path: 'components', type: 'tree' },
                { path: 'components/Hero.tsx', type: 'blob' },
                { path: 'package-lock.json', type: 'blob' },
                { path: 'package.json', type: 'blob' },
                { path: 'src', type: 'tree' },
                { path: 'src/index.ts', type: 'blob' },
              ],
            }),
            { status: 200 },
          );
        }

        if (url === 'https://raw.githubusercontent.com/openclaw/openclaw/main/package.json') {
          return new Response(
            JSON.stringify({
              dependencies: {
                next: '15.0.0',
                react: '19.0.0',
              },
              devDependencies: {
                vitest: '3.2.4',
              },
            }),
            { status: 200 },
          );
        }

        if (url === 'https://raw.githubusercontent.com/openclaw/openclaw/main/README.md') {
          return new Response(
            '# OpenClaw\n\nRepository intelligence and automation platform with dashboard workflows.',
            { status: 200 },
          );
        }

        return new Response('Not found', { status: 404 });
      }),
    );

    const { analyzeRepository } = await import('@/src/lib/analysis/orchestrator');
    const report = await analyzeRepository('https://github.com/openclaw/openclaw');

    expect(report.repo.displayName).toBe('openclaw/openclaw');
    expect(report.rawSignals.manifestFiles).toContain('package.json');
    expect(report.technical.stack.frameworks).toContain('Next.js');
    expect(report.technical.stack.testing).toContain('Vitest');
    expect(report.rawSignals.directories).toContain('app');
  });
});
