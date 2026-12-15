import { randomUUID } from 'node:crypto';
import { link, rm, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';

import type { LockOwner } from '../../../types/storage.js';

/*** Create a lock file with this process as owner; return the owner, or `undefined` when the lock already exists. */
export async function createLockFileAsync(lockPath: string): Promise<LockOwner | undefined> {
  const owner: LockOwner = { host: hostname(), pid: process.pid, token: randomUUID() };
  // The complete owner record is written first and then hard-linked into place, so a lock file is
  // never visible without its owner and creation stays exclusive (`link` fails if the lock exists).
  const draftPath = `${lockPath}.${owner.token}.draft`;
  try {
    await writeFile(draftPath, JSON.stringify(owner), { flag: 'wx' });
    await link(draftPath, lockPath);
    return owner;
  } catch (error) {
    if (isExistsError(error)) return undefined;
    throw error;
  } finally {
    await rm(draftPath, { force: true });
  }
}

/*** Return whether an error reports that the file already exists. */
function isExistsError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST';
}
