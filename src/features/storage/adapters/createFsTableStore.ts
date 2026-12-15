import { resolve } from 'node:path';

import { toErrorMessage } from '@ankhorage/utility/error';
import { writeJsonFileAtomic } from '@ankhorage/utility/node/fs';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import { DEFAULT_LOCK_STALE_MS, DEFAULT_LOCK_TIMEOUT_MS } from '../../../constants/limits.js';
import type { FsDbAdapterOptions } from '../../../types/options.js';
import type {
  TableLocation,
  TableMutation,
  TableResult,
  TableStore,
} from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

import { acquireTableLockAsync } from './acquireTableLockAsync.js';
import { readTableFileAsync } from './readTableFileAsync.js';
import { resolveTableFilePath } from './resolveTableFilePath.js';

/*** Create the filesystem table store: one JSON file per table, replaced atomically under a writer lock. */
export function createFsTableStore(options: FsDbAdapterOptions): TableStore {
  const directory = resolve(options.directory);
  const lock = {
    staleMs: options.lockStaleMs ?? DEFAULT_LOCK_STALE_MS,
    timeoutMs: options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS,
  };

  return {
    // Writers replace the file by rename, so a reader sees either the old or the new table, never a mix.
    readTableAsync: (location) => readTableFileAsync(resolveTableFilePath(directory, location)),
    mutateTableAsync: async <TResult>(
      location: TableLocation,
      mutation: (
        records: Parameters<Parameters<TableStore['mutateTableAsync']>[1]>[0],
      ) => TableResult<TableMutation<TResult>>,
    ): Promise<TableResult<TResult>> => {
      const filePath = resolveTableFilePath(directory, location);
      const lockResult = await acquireTableLockAsync(filePath, lock);
      if (!lockResult.ok) return lockResult;
      try {
        const table = await readTableFileAsync(filePath);
        if (!table.ok) return table;
        const outcome = mutation(table.data);
        if (!outcome.ok) return outcome;
        if (outcome.data.records !== undefined)
          await writeJsonFileAtomic(filePath, outcome.data.records);
        return { data: outcome.data.result, ok: true };
      } catch (error) {
        return dbFailure(
          DB_FS_ERROR_CODES.ioError,
          `Cannot write table file: ${toErrorMessage(error)}`,
          error,
        );
      } finally {
        await lockResult.data();
      }
    },
  };
}
