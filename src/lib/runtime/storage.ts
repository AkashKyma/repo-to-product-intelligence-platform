import os from 'node:os';
import path from 'node:path';

const DEFAULT_APP_STORAGE_DIR = path.join(os.tmpdir(), 'repo-to-product-intelligence-platform');

export function getWritableAppRoot() {
  const override = process.env.RUNTIME_STORAGE_DIR?.trim();

  if (override) {
    return path.resolve(override);
  }

  return DEFAULT_APP_STORAGE_DIR;
}

export function getWritableAppPath(...segments: string[]) {
  return path.join(getWritableAppRoot(), ...segments);
}
