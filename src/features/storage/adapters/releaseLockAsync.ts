import { rm } from 'node:fs/promises';

import type { LockOwner } from '../../../types/storage.js';

import { readLockOwnerAsync } from './readLockOwnerAsync.js';

/*** Remove a lock file only while it still names the given owner, so a foreign lock is never removed. */
export async function releaseLockAsync(lockPath: string, owner: LockOwner): Promise<void> {
  const current = await readLockOwnerAsync(lockPath);
  if (current?.owner.token !== owner.token) return;
  await rm(lockPath, { force: true });
}
