import type { DbTableInput } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { TableLocation, TableResult } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

/*** Validate table and schema names so they can only ever address one file inside the data directory. */
export function resolveTableLocation(input: DbTableInput): TableResult<TableLocation> {
  if (typeof input.table !== 'string' || !NAME_PATTERN.test(input.table)) {
    return dbFailure(
      DB_FS_ERROR_CODES.invalidInput,
      'Table name must match [A-Za-z0-9][A-Za-z0-9_-]*.',
    );
  }
  if (input.schema === undefined) return { data: { table: input.table }, ok: true };
  if (typeof input.schema !== 'string' || !NAME_PATTERN.test(input.schema)) {
    return dbFailure(
      DB_FS_ERROR_CODES.invalidInput,
      'Schema name must match [A-Za-z0-9][A-Za-z0-9_-]*.',
    );
  }
  return { data: { schema: input.schema, table: input.table }, ok: true };
}
