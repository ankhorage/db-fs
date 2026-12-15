import type { DbDeleteInput, DbRecord } from '@ankhorage/contracts/db';

import type { TableResult, TableStore } from '../../../types/storage.js';
import { matchesFilters } from '../domain/matchesFilters.js';
import { resolveTableLocation } from '../domain/resolveTableLocation.js';
import { validateWriteFilters } from '../domain/validateWriteFilters.js';

/*** Remove every matching record in one atomic write and return the removed records. */
export async function deleteRecordsAsync(
  store: TableStore,
  input: DbDeleteInput,
): Promise<TableResult<DbRecord[]>> {
  const location = resolveTableLocation(input);
  if (!location.ok) return location;
  const invalid = validateWriteFilters('delete', input.filters);
  if (invalid !== undefined) return invalid;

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
