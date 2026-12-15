import type { DbDeleteInput, DbRecord } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { TableResult, TableStore } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';
import { matchesFilters } from '../domain/matchesFilters.js';
import { resolveTableLocation } from '../domain/resolveTableLocation.js';
import { validateFilters } from '../domain/validateFilters.js';

/*** Remove every matching record in one atomic write and return the removed records. */
export async function deleteRecordsAsync(
  store: TableStore,
  input: DbDeleteInput,
): Promise<TableResult<DbRecord[]>> {
  const location = resolveTableLocation(input);
  if (!location.ok) return location;
  const invalid = validateFilters(input.filters);
  if (invalid !== undefined) return invalid;
  // A scope is mandatory so that an accidental empty filter list cannot wipe the whole table.
  if (input.filters.length === 0) {
    return dbFailure(DB_FS_ERROR_CODES.invalidInput, 'delete requires at least one filter.');
  }

  return await store.mutateTableAsync(location.data, (records) => {
    const entries = records.map((record) => ({
      matched: matchesFilters(record, input.filters),
      record,
    }));
    const removed = entries.filter((entry) => entry.matched).map((entry) => entry.record);
    if (removed.length === 0) return { data: { result: [] }, ok: true };
    const kept = entries.filter((entry) => !entry.matched).map((entry) => entry.record);
    return { data: { records: kept, result: removed }, ok: true };
  });
}
