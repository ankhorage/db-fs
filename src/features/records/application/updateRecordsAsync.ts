import type { DbRecord, DbUpdateInput } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import { DEFAULT_ID_FIELD } from '../../../constants/limits.js';
import type { TableResult, TableStore } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';
import { findDuplicateId } from '../domain/findDuplicateId.js';
import { matchesFilters } from '../domain/matchesFilters.js';
import { normalizeRecord } from '../domain/normalizeRecord.js';
import { resolveTableLocation } from '../domain/resolveTableLocation.js';
import { validateFilters } from '../domain/validateFilters.js';

/*** Merge values into every matching record in one atomic write and return the updated records. */
export async function updateRecordsAsync(
  store: TableStore,
  input: DbUpdateInput<object>,
): Promise<TableResult<DbRecord[]>> {
  const location = resolveTableLocation(input);
  if (!location.ok) return location;
  const invalid = validateFilters(input.filters);
  if (invalid !== undefined) return invalid;
  // A scope is mandatory so that an accidental empty filter list cannot rewrite the whole table.
  if (input.filters.length === 0) {
    return dbFailure(DB_FS_ERROR_CODES.invalidInput, 'update requires at least one filter.');
  }
  const values = normalizeRecord(input.values);
  if (!values.ok) return values;

  return await store.mutateTableAsync(location.data, (records) => {
    const entries = records.map((record) =>
      matchesFilters(record, input.filters)
        ? { matched: true, record: { ...record, ...values.data } }
        : { matched: false, record },
    );
    const updated = entries.filter((entry) => entry.matched).map((entry) => entry.record);
    if (updated.length === 0) return { data: { result: [] }, ok: true };

    const next = entries.map((entry) => entry.record);
    const duplicate = Object.hasOwn(values.data, DEFAULT_ID_FIELD)
      ? findDuplicateId(next)
      : undefined;
    if (duplicate !== undefined) {
      return dbFailure(
        DB_FS_ERROR_CODES.conflict,
        `A record with ${DEFAULT_ID_FIELD} ${JSON.stringify(duplicate)} already exists.`,
      );
    }
    return { data: { records: next, result: updated }, ok: true };
  });
}
