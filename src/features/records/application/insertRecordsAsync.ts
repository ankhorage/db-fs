import type { DbInsertInput, DbRecord } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import { DEFAULT_ID_FIELD } from '../../../constants/limits.js';
import type { TableResult, TableStore } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';
import { findDuplicateId } from '../domain/findDuplicateId.js';
import { normalizeRecord } from '../domain/normalizeRecord.js';
import { resolveTableLocation } from '../domain/resolveTableLocation.js';

/*** Append one or many records in a single atomic write and return them as stored. */
export async function insertRecordsAsync(
  store: TableStore,
  input: DbInsertInput<object>,
): Promise<TableResult<DbRecord[]>> {
  const location = resolveTableLocation(input);
  if (!location.ok) return location;

  const values: readonly unknown[] = Array.isArray(input.values) ? input.values : [input.values];
  const normalized = values.map(normalizeRecord);
  const rejected = normalized.find((entry) => !entry.ok);
  if (rejected !== undefined) return rejected;
  const inserted = normalized.flatMap((entry) => (entry.ok ? [entry.data] : []));
  if (inserted.length === 0) return { data: [], ok: true };

  return await store.mutateTableAsync(location.data, (records) => {
    const next = [...records, ...inserted];
    const duplicate = findDuplicateId(next);
    if (duplicate !== undefined) {
      return dbFailure(
        DB_FS_ERROR_CODES.conflict,
        `A record with ${DEFAULT_ID_FIELD} ${JSON.stringify(duplicate)} already exists.`,
      );
    }
    return { data: { records: next, result: inserted }, ok: true };
  });
}
