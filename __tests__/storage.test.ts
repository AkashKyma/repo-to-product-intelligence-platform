import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getWritableAppPath, getWritableAppRoot } from '@/src/lib/runtime/storage';

const originalRuntimeStorageDir = process.env.RUNTIME_STORAGE_DIR;

afterEach(() => {
  if (originalRuntimeStorageDir === undefined) {
    delete process.env.RUNTIME_STORAGE_DIR;
    return;
  }

  process.env.RUNTIME_STORAGE_DIR = originalRuntimeStorageDir;
});

describe('runtime storage', () => {
  it('defaults to a writable temp directory instead of the deployment cwd', () => {
    delete process.env.RUNTIME_STORAGE_DIR;

    expect(getWritableAppRoot()).toBe(path.join(os.tmpdir(), 'repo-to-product-intelligence-platform'));
    expect(getWritableAppPath('repos')).toBe(path.join(os.tmpdir(), 'repo-to-product-intelligence-platform', 'repos'));
  });

  it('allows a runtime override for persistent environments', () => {
    process.env.RUNTIME_STORAGE_DIR = './custom-runtime-storage';

    expect(getWritableAppRoot()).toBe(path.resolve('./custom-runtime-storage'));
    expect(getWritableAppPath('reports')).toBe(path.resolve('./custom-runtime-storage', 'reports'));
  });
});
