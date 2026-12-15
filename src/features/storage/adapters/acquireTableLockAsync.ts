import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { toErrorMessage } from '@ankhorage/utility/error';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { TableResult } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

import { createLockFileAsync } from './createLockFileAsync.js';
import { releaseLockAsync } from './releaseLockAsync.js';
import { removeAbandonedLockAsync } from './removeAbandonedLockAsync.js';

interface LockOptions {
  readonly timeoutMs: number;
}

/*** Take the exclusive writer lock of a table file, waiting for other writers up to the timeout. A held lock never expires by time alone; only the lock of a provably gone process is taken over. */
export async function acquireTableLockAsync(
  filePath: string,
  options: LockOptions,
): Promise<TableResult<() => Promise<void>>> {
  const lockPath = `${filePath}.lock`;
  try {
    await mkdir(dirname(filePath), { recursive: true });
    return await attemptAsync(lockPath, options, Date.now() + options.timeoutMs);
  } catch (error) {
    return dbFailure(
      DB_FS_ERROR_CODES.ioError,
      `Cannot lock table: ${toErrorMessage(error)}`,
      error,
    );
  }
}

/*** Create the lock file exclusively; on contention take over an abandoned lock, otherwise back off and retry until the deadline. */
async function attemptAsync(
  lockPath: string,
  options: LockOptions,
  deadline: number,
): Promise<TableResult<() => Promise<void>>> {
  const owner = await createLockFileAsync(lockPath);
  if (owner !== undefined) return { data: () => releaseLockAsync(lockPath, owner), ok: true };
  if (await removeAbandonedLockAsync(lockPath)) {
    return await attemptAsync(lockPath, options, deadline);
  }
  if (Date.now() >= deadline) {
    return dbFailure(
      DB_FS_ERROR_CODES.lockTimeout,
      `Timed out after ${options.timeoutMs} ms waiting for table lock.`,
    );
  }
  // Jitter keeps competing writers from retrying in lockstep.
  await delay(5 + Math.random() * 15);
  return await attemptAsync(lockPath, options, deadline);
}
