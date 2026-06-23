import { z } from 'zod';
import type { RepositoryInput, RepositoryMetadata } from '@/src/types/report';

const inputSchema = z.object({
  repoUrl: z.string().trim().min(1, 'Repository URL is required.'),
});

const httpsPattern = /^https?:\/\/github\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?\/?(?:[#?].*)?$/i;
const sshPattern = /^git@github\.com:([^/]+)\/([^/#?]+?)(?:\.git)?$/i;

export function validateRepositoryInput(payload: unknown): RepositoryInput {
  return inputSchema.parse(payload);
}

export function parseGitHubRepositoryUrl(repoUrl: string) {
  const trimmed = repoUrl.trim();
  const httpsMatch = trimmed.match(httpsPattern);
  const sshMatch = trimmed.match(sshPattern);
  const match = httpsMatch ?? sshMatch;

  if (!match) {
    throw new Error('Enter a valid public GitHub repository URL.');
  }

  const owner = match[1];
  const rawName = match[2].replace(/\.git$/i, '');

  return {
    owner,
    name: rawName,
    cloneUrl: `https://github.com/${owner}/${rawName}.git`,
    normalizedUrl: `https://github.com/${owner}/${rawName}`,
    displayName: `${owner}/${rawName}`,
  };
}

export function buildRepositoryMetadata(repoUrl: string): RepositoryMetadata {
  const parsed = parseGitHubRepositoryUrl(repoUrl);

  return {
    url: parsed.normalizedUrl,
    owner: parsed.owner,
    name: parsed.name,
    cloneUrl: parsed.cloneUrl,
    displayName: parsed.displayName,
    analyzedAt: new Date().toISOString(),
  };
}
