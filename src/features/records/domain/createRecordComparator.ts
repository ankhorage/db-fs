import type { DbRecord, DbSort } from '@ankhorage/contracts/db';
import { readOwnProperty } from '@ankhorage/utility/object';
import { chainComparators, type Comparator } from '@ankhorage/utility/sort';

import { compareSortValues } from './compareSortValues.js';

/*** Build a record comparator for prioritized sort fields; descending reverses the whole order. */
export function createRecordComparator(sort: readonly DbSort[]): Comparator<DbRecord> {
  return chainComparators(
    sort.map(({ direction, field }): Comparator<DbRecord> => {
      const sign = direction === 'desc' ? -1 : 1;
      return (left, right) =>
        sign *
        compareSortValues(
          readOwnProperty<unknown>(left, field),
          readOwnProperty<unknown>(right, field),
        );
    }),
  );
}
