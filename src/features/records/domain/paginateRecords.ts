import type { DbPage, DbRecord } from '@ankhorage/contracts/db';

/*** Skip `offset` records, then keep at most `limit` records when a limit is given. */
export function paginateRecords(
  records: readonly DbRecord[],
  page: DbPage | undefined,
): readonly DbRecord[] {
  const offset = page?.offset ?? 0;
  return page?.limit === undefined
    ? records.slice(offset)
    : records.slice(offset, offset + page.limit);
}
