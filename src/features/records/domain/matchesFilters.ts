import type { DbFilter, DbRecord } from '@ankhorage/contracts/db';

import { matchesFilter } from './matchesFilter.js';

/*** Return whether a record satisfies every filter; an empty list matches all records. */
export function matchesFilters(record: DbRecord, filters: readonly DbFilter[]): boolean {
  return filters.every((filter) => matchesFilter(record, filter));
}
