import { access, rm } from 'node:fs/promises';

import { createLockFileAsync } from './createLockFileAsync.js';
import { isLockOwnerGone } from './isLockOwnerGone.js';
import { readLockOwnerAsync } from './readLockOwnerAsync.js';
import { releaseLockAsync } from './releaseLockAsync.js';

/*** Remove the lock of an owner that is provably gone; return whether the lock is now free to take. */
export async function removeAbandonedLockAsync(lockPath: string): Promise<boolean> {
  const observed = await readLockOwnerAsync(lockPath);
  // A lock without a readable owner is never taken over; a vanished one is simply free.
  if (observed === undefined) return !(await existsAsync(lockPath));
  if (!isLockOwnerGone(observed.owner)) return false;

  // Only one waiter may take over at a time, and the lock is re-checked under that guard so a
  // lock that was meanwhile re-created by a live writer is never removed.
  const guardPath = `${lockPath}.takeover`;
  const guard = await createLockFileAsync(guardPath);
  if (guard === undefined) {
    await removeAbandonedGuardAsync(guardPath);
    return false;
  }
  try {
    const current = await readLockOwnerAsync(lockPath);
    if (current === undefined) return !(await existsAsync(lockPath));
    if (current.content !== observed.content) return false;
    await rm(lockPath, { force: true });
    return true;
  } finally {
    await releaseLockAsync(guardPath, guard);
  }
}

/*** Remove a takeover guard whose owner crashed, so takeovers cannot be blocked forever. */
async function removeAbandonedGuardAsync(guardPath: string): Promise<void> {
  const guard = await readLockOwnerAsync(guardPath);
  if (guard === undefined || !isLockOwnerGone(guard.owner)) return;
  await releaseLockAsync(guardPath, guard.owner);
}

/*** Return whether a path exists. */
async function existsAsync(path: string): Promise<boolean> {
  return await access(path).then(
    () => true,
    () => false,
  );
}
