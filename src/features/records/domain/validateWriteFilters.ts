import type { DbFilter } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { DbFailure } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

import { validateFilters } from './validateFilters.js';

/*** Return the first violation of a write's filters, or `undefined`. A write needs at least one filter so that an accidental empty filter list cannot rewrite or wipe the whole table. */
export function validateWriteFilters(
  operation: 'delete' | 'update',
  filters: readonly DbFilter[],
): DbFailure | undefined {
  const invalid = validateFilters(filters);
  if (invalid !== undefined) return invalid;
  if (filters.length === 0) {
    return dbFailure(DB_FS_ERROR_CODES.invalidInput, `${operation} requires at least one filter.`);
  }
  return undefined;
}
