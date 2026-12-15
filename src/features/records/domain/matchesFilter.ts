import type { DbFilter, DbRecord } from '@ankhorage/contracts/db';
import { isDeepEqual, readOwnProperty } from '@ankhorage/utility/object';

/*** Return whether one record satisfies one filter; a missing field never equals a value. */
export function matchesFilter(record: DbRecord, filter: DbFilter): boolean {
  const actual = readOwnProperty<unknown>(record, filter.field);
  const expected = filter.value;
  switch (filter.operator) {
    case 'eq':
      return isDeepEqual(actual, expected);
    case 'neq':
      return !isDeepEqual(actual, expected);
    case 'gt':
      return compareOrdered(actual, expected, (order) => order > 0);
    case 'gte':
      return compareOrdered(actual, expected, (order) => order >= 0);
    case 'lt':
      return compareOrdered(actual, expected, (order) => order < 0);
    case 'lte':
      return compareOrdered(actual, expected, (order) => order <= 0);
    case 'in':
      return (
        Array.isArray(expected) && expected.some((candidate) => isDeepEqual(actual, candidate))
      );
    case 'contains':
      return containsValue(actual, expected);
    case 'startsWith':
      return (
        typeof actual === 'string' && typeof expected === 'string' && actual.startsWith(expected)
      );
    case 'endsWith':
      return (
        typeof actual === 'string' && typeof expected === 'string' && actual.endsWith(expected)
      );
  }
}

/*** Apply an ordering test only when both sides are numbers or both are strings. */
function compareOrdered(
  actual: unknown,
  expected: unknown,
  test: (order: number) => boolean,
): boolean {
  if (typeof actual === 'number' && typeof expected === 'number') return test(actual - expected);
  if (typeof actual === 'string' && typeof expected === 'string') {
    return test(actual < expected ? -1 : actual > expected ? 1 : 0);
  }
  return false;
}

/*** Match a substring in text fields and an element in array fields. */
function containsValue(actual: unknown, expected: unknown): boolean {
  if (typeof actual === 'string') return typeof expected === 'string' && actual.includes(expected);
  return Array.isArray(actual) && actual.some((item) => isDeepEqual(item, expected));
}
