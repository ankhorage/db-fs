import { hostname } from 'node:os';

import type { LockOwner } from '../../../types/storage.js';

/*** Return whether the owner is provably gone: same host and no process with its pid exists. Anything uncertain counts as alive. */
export function isLockOwnerGone(owner: LockOwner): boolean {
  if (owner.host !== hostname() || !Number.isInteger(owner.pid) || owner.pid <= 0) return false;
  try {
    process.kill(owner.pid, 0);
    return false;
  } catch (error) {
    // EPERM means the process exists but belongs to another user.
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ESRCH';
  }
}
