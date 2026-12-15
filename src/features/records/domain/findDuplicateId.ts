import type { DbRecord } from '@ankhorage/contracts/db';
import { readOwnProperty } from '@ankhorage/utility/object';

import { DEFAULT_ID_FIELD } from '../../../constants/limits.js';

/*** Return the first `id` value that appears on more than one record, or `undefined` when all are unique. */
export function findDuplicateId(records: readonly DbRecord[]): number | string | undefined {
  const ids = records
    .map((record) => readOwnProperty<unknown>(record, DEFAULT_ID_FIELD))
    .filter((id): id is number | string => typeof id === 'string' || typeof id === 'number');
  // Local, contained mutation keeps the scan linear for large tables.
  const seen = new Set<number | string>();
  return ids.find((id) => {
    if (seen.has(id)) return true;
    seen.add(id);
    return false;
  });
}
