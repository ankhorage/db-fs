import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { toErrorMessage } from '@ankhorage/utility/error';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { TableResult } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

interface LockOptions {
  readonly staleMs: number;
  readonly timeoutMs: number;
}

/*** Take the exclusive writer lock of a table file, waiting for other writers up to the timeout. */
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

/*** Create the lock file exclusively; on contention break stale locks, otherwise back off and retry. */
async function attemptAsync(
  lockPath: string,
  options: LockOptions,
  deadline: number,
): Promise<TableResult<() => Promise<void>>> {
  const created = await createLockFileAsync(lockPath);
  if (created) return { data: () => rm(lockPath, { force: true }), ok: true };
  if (await breakStaleLockAsync(lockPath, options.staleMs))
    return await attemptAsync(lockPath, options, deadline);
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

/*** Create the lock file with exclusive semantics; return `false` when another writer holds it. */
async function createLockFileAsync(lockPath: string): Promise<boolean> {
  try {
    const handle = await open(lockPath, 'wx');
    await handle.close();
    return true;
  } catch (error) {
    if (isExistsError(error)) return false;
    throw error;
  }
}

/*** Remove a lock older than the stale threshold; return whether one was removed. */
async function breakStaleLockAsync(lockPath: string, staleMs: number): Promise<boolean> {
  const age = await stat(lockPath).then(
    (info) => Date.now() - info.mtimeMs,
    () => undefined,
  );
  if (age === undefined) return true; // The holder released it between our attempt and the check.
  if (age < staleMs) return false;
  // Renaming first makes sure only one waiter removes the abandoned lock.
  const graveyard = `${lockPath}.stale.${process.pid}.${Date.now()}`;
  return await rename(lockPath, graveyard).then(
    async () => {
      await rm(graveyard, { force: true });
      return true;
    },
    () => true,
  );
}

/*** Return whether an error reports that the file already exists. */
function isExistsError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST';
}
