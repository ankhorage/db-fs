import type { DbPage, DbSort } from '@ankhorage/contracts/db';
import { isRecord } from '@ankhorage/utility/object';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { DbFailure } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

interface SelectOptions {
  readonly columns?: readonly string[];
  readonly page?: DbPage;
  readonly sort?: readonly DbSort[];
}

/*** Return the first contract violation in columns, sort or page, or `undefined` when all are valid. */
export function validateSelectOptions(options: SelectOptions): DbFailure | undefined {
  const message =
    describeColumnsProblem(options.columns) ??
    describeSortProblem(options.sort) ??
    describePageProblem(options.page);
  return message === undefined ? undefined : dbFailure(DB_FS_ERROR_CODES.invalidInput, message);
}

/*** Describe why a column selection is invalid, or return `undefined`. */
function describeColumnsProblem(columns: readonly string[] | undefined): string | undefined {
  if (columns === undefined) return undefined;
  if (!Array.isArray(columns) || columns.length === 0) return 'Columns must be a non-empty array.';
  return columns.every((column) => typeof column === 'string' && column.length > 0)
    ? undefined
    : 'Columns must be non-empty strings.';
}

/*** Describe why a sort list is invalid, or return `undefined`. */
function describeSortProblem(sort: readonly DbSort[] | undefined): string | undefined {
  if (sort === undefined) return undefined;
  if (!Array.isArray(sort)) return 'Sort must be an array.';
  const valid = sort.every(
    (entry) =>
      isRecord(entry) &&
      typeof entry.field === 'string' &&
      entry.field.length > 0 &&
      (entry.direction === undefined || entry.direction === 'asc' || entry.direction === 'desc'),
  );
  return valid
    ? undefined
    : 'Each sort needs a non-empty field and a direction of "asc" or "desc".';
}

/*** Describe why a page is invalid, or return `undefined`. */
function describePageProblem(page: DbPage | undefined): string | undefined {
  if (page === undefined) return undefined;
  if (!isRecord(page)) return 'Page must be an object.';
  const valid = [page.limit, page.offset].every(
    (value) => value === undefined || (Number.isInteger(value) && Number(value) >= 0),
  );
  return valid ? undefined : 'Page limit and offset must be non-negative integers.';
}
