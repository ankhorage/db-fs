import type { DbRecord } from '@ankhorage/contracts/db';
import { isRecord } from '@ankhorage/utility/object';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { TableResult } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

/** Marks a value that JSON cannot represent faithfully. */
const NOT_JSON = Symbol('not-json');

/*** Validate that a value is a JSON-representable record and return it without `undefined` fields. */
export function normalizeRecord(value: unknown): TableResult<DbRecord> {
  const normalized = isPlainObject(value) ? toJsonObject(value) : NOT_JSON;
  if (normalized === NOT_JSON) {
    return dbFailure(
      DB_FS_ERROR_CODES.invalidInput,
      'A record must be a plain object with JSON-serializable values (no NaN, Infinity, functions or class instances).',
    );
  }
  return { data: normalized, ok: true };
}

/*** Convert a plain object's defined fields to JSON form, or report that one of them is not JSON. */
function toJsonObject(value: Record<string, unknown>): DbRecord | typeof NOT_JSON {
  const entries = Object.entries(value)
    .filter(([, field]) => field !== undefined)
    .map(([key, field]) => [key, toJsonValue(field)] as const);
  return entries.some(([, field]) => field === NOT_JSON) ? NOT_JSON : Object.fromEntries(entries);
}

/*** Convert a nested value to its JSON form; nested `undefined` is not representable in arrays. */
function toJsonValue(value: unknown): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : NOT_JSON;
  if (Array.isArray(value)) {
    // `Array.from` visits holes of sparse arrays as `undefined`, so they are rejected like explicit
    // `undefined` instead of persisting as `null` while the caller's value keeps the hole.
    const items = Array.from(value, toJsonValue);
    return items.includes(NOT_JSON) ? NOT_JSON : items;
  }
  return isPlainObject(value) ? toJsonObject(value) : NOT_JSON;
}

/*** Return whether a value is an object literal or null-prototype object. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
