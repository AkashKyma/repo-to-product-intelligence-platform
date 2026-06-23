import { describe, expect, it } from 'vitest';
import { buildRepositoryMetadata, parseGitHubRepositoryUrl } from '@/src/lib/analysis/github';

describe('parseGitHubRepositoryUrl', () => {
  it('normalizes valid HTTPS GitHub URLs', () => {
    expect(parseGitHubRepositoryUrl('https://github.com/openclaw/openclaw')).toEqual({
      owner: 'openclaw',
      name: 'openclaw',
      cloneUrl: 'https://github.com/openclaw/openclaw.git',
      normalizedUrl: 'https://github.com/openclaw/openclaw',
      displayName: 'openclaw/openclaw',
    });
  });

  it('builds repository metadata with timestamps', () => {
    const metadata = buildRepositoryMetadata('https://github.com/vercel/next.js');
    expect(metadata.displayName).toBe('vercel/next.js');
    expect(metadata.cloneUrl).toBe('https://github.com/vercel/next.js.git');
    expect(new Date(metadata.analyzedAt).toString()).not.toBe('Invalid Date');
  });
});
