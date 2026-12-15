import type { DbRecord } from '@ankhorage/contracts/db';

/*** Keep only the requested columns that exist on the record; no columns keeps the full record. */
export function projectRecord(record: DbRecord, columns: readonly string[] | undefined): DbRecord {
  if (columns === undefined) return record;
  return Object.fromEntries(Object.entries(record).filter(([key]) => columns.includes(key)));
}
