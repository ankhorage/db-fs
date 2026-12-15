import type { DbFilter, DbFilterOperator } from '@ankhorage/contracts/db';
import { isRecord } from '@ankhorage/utility/object';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { DbFailure } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

const OPERATORS: ReadonlySet<string> = new Set<DbFilterOperator>([
  'contains',
  'endsWith',
  'eq',
  'gt',
  'gte',
  'in',
  'lt',
  'lte',
  'neq',
  'startsWith',
]);
const ORDERING_OPERATORS: ReadonlySet<string> = new Set<DbFilterOperator>([
  'gt',
  'gte',
  'lt',
  'lte',
]);
const TEXT_OPERATORS: ReadonlySet<string> = new Set<DbFilterOperator>(['endsWith', 'startsWith']);

/*** Return the first contract violation in a filter list, or `undefined` when every filter is valid. */
export function validateFilters(filters: readonly DbFilter[]): DbFailure | undefined {
  if (!Array.isArray(filters)) return invalid('Filters must be an array.');
  const message = filters.map(describeFilterProblem).find((problem) => problem !== undefined);
  return message === undefined ? undefined : invalid(message);
}

/*** Describe why one filter is invalid, or return `undefined` when it is valid. */
function describeFilterProblem(filter: unknown): string | undefined {
  if (!isRecord(filter)) return 'Each filter must be an object.';
  const { field, operator, value } = filter;
  if (typeof field !== 'string' || field.length === 0)
    return 'Filter field must be a non-empty string.';
  if (typeof operator !== 'string' || !OPERATORS.has(operator)) {
    return `Unsupported filter operator "${String(operator)}".`;
  }
  if (operator === 'in' && !Array.isArray(value)) return 'Operator "in" requires an array value.';
  if (ORDERING_OPERATORS.has(operator) && typeof value !== 'string' && !Number.isFinite(value)) {
    return `Operator "${operator}" requires a string or finite number value.`;
  }
  if (TEXT_OPERATORS.has(operator) && typeof value !== 'string') {
    return `Operator "${operator}" requires a string value.`;
  }
  return undefined;
}

/*** Wrap a validation message as an invalid-input failure. */
function invalid(message: string): DbFailure {
  return dbFailure(DB_FS_ERROR_CODES.invalidInput, message);
}
