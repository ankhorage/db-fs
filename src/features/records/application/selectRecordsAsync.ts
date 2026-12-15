import type { DbRecord, DbSelectInput } from '@ankhorage/contracts/db';

import type { TableResult, TableStore } from '../../../types/storage.js';
import { createRecordComparator } from '../domain/createRecordComparator.js';
import { matchesFilters } from '../domain/matchesFilters.js';
import { paginateRecords } from '../domain/paginateRecords.js';
import { projectRecord } from '../domain/projectRecord.js';
import { resolveTableLocation } from '../domain/resolveTableLocation.js';
import { validateFilters } from '../domain/validateFilters.js';
import { validateSelectOptions } from '../domain/validateSelectOptions.js';

/*** Select records of a table: filter, then sort, then paginate, then project columns. */
export async function selectRecordsAsync(
  store: TableStore,
  input: DbSelectInput,
): Promise<TableResult<DbRecord[]>> {
  const location = resolveTableLocation(input);
  if (!location.ok) return location;
  const filters = input.filters ?? [];
  const invalid = validateFilters(filters) ?? validateSelectOptions(input);
  if (invalid !== undefined) return invalid;

  const table = await store.readTableAsync(location.data);
  if (!table.ok) return table;

  const matching = table.data.filter((record) => matchesFilters(record, filters));
  // Array#sort is stable, so records with equal sort keys keep their stored order.
  const sorted =
    input.sort === undefined ? matching : [...matching].sort(createRecordComparator(input.sort));
  return {
    data: paginateRecords(sorted, input.page).map((record) => projectRecord(record, input.columns)),
    ok: true,
  };
}
