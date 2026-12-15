import type { DbFindByIdInput, DbRecord } from '@ankhorage/contracts/db';
import { readOwnProperty } from '@ankhorage/utility/object';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import { DEFAULT_ID_FIELD } from '../../../constants/limits.js';
import type { TableResult, TableStore } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';
import { projectRecord } from '../domain/projectRecord.js';
import { resolveTableLocation } from '../domain/resolveTableLocation.js';
import { validateSelectOptions } from '../domain/validateSelectOptions.js';

/*** Find the first record whose id field strictly equals the id (`1` and `"1"` differ), or `null`. */
export async function findRecordByIdAsync(
  store: TableStore,
  input: DbFindByIdInput,
): Promise<TableResult<DbRecord | null>> {
  const location = resolveTableLocation(input);
  if (!location.ok) return location;
  const idField = input.idField ?? DEFAULT_ID_FIELD;
  if (typeof idField !== 'string' || idField.length === 0) {
    return dbFailure(DB_FS_ERROR_CODES.invalidInput, 'idField must be a non-empty string.');
  }
  if (typeof input.id !== 'string' && typeof input.id !== 'number') {
    return dbFailure(DB_FS_ERROR_CODES.invalidInput, 'id must be a string or a number.');
  }
  const invalid = validateSelectOptions({ columns: input.columns });
  if (invalid !== undefined) return invalid;

  const table = await store.readTableAsync(location.data);
  if (!table.ok) return table;
  const found = table.data.find((record) => readOwnProperty<unknown>(record, idField) === input.id);
  return { data: found === undefined ? null : projectRecord(found, input.columns), ok: true };
}
