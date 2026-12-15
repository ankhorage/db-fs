import type { DbAdapter, DbRecord, DbResult } from '@ankhorage/contracts/db';

import type { FsDbAdapterOptions } from '../../../types/options.js';
import type { TableResult } from '../../../types/storage.js';
import { deleteRecordsAsync } from '../../records/application/deleteRecordsAsync.js';
import { findRecordByIdAsync } from '../../records/application/findRecordByIdAsync.js';
import { insertRecordsAsync } from '../../records/application/insertRecordsAsync.js';
import { selectRecordsAsync } from '../../records/application/selectRecordsAsync.js';
import { updateRecordsAsync } from '../../records/application/updateRecordsAsync.js';
import { createFsTableStore } from '../../storage/adapters/createFsTableStore.js';

/*** Create a `DbAdapter` that persists every table as a JSON file inside a directory.

Reads see a consistent snapshot. Every write holds an exclusive per-table lock, applies its
change to the freshly read table and replaces the file atomically, so concurrent writers from
this or other processes never lose each other's updates. A held lock never expires by time alone and is released only by
its owner; the lock of a crashed process on the same host is taken over only when the process is
provably gone, otherwise waiting writers fail with `db-fs/lock-timeout`.

Capabilities: `returning` is supported because every write returns the affected records.
`transactions` and `realtime` are not supported and are therefore not declared.

Contract decisions: filters are combined with AND on top-level fields; `update` and `delete`
require at least one filter; `insert` rejects a record whose `id` already exists; ordering by
nulls and missing fields places them last in ascending order. 
@readme
@title Filesystem DbAdapter
*/
export function createFsDbAdapter(options: FsDbAdapterOptions): DbAdapter {
  const store = createFsTableStore(options);
  return {
    capabilities: { realtime: false, returning: true, transactions: false },
    delete: async <TRecord extends object = DbRecord>(input: Parameters<DbAdapter['delete']>[0]) =>
      toRecordsResult<TRecord>(await deleteRecordsAsync(store, input)),
    findById: async <TRecord extends object = DbRecord>(
      input: Parameters<DbAdapter['findById']>[0],
    ) => toRecordResult<TRecord>(await findRecordByIdAsync(store, input)),
    insert: async <TRecord extends object = DbRecord>(input: Parameters<DbAdapter['insert']>[0]) =>
      toRecordsResult<TRecord>(await insertRecordsAsync(store, input)),
    select: async <TRecord extends object = DbRecord>(input: Parameters<DbAdapter['select']>[0]) =>
      toRecordsResult<TRecord>(await selectRecordsAsync(store, input)),
    update: async <TRecord extends object = DbRecord>(input: Parameters<DbAdapter['update']>[0]) =>
      toRecordsResult<TRecord>(await updateRecordsAsync(store, input)),
  };
}

/*** Expose stored JSON records as the record type the caller chose; the file holds no type information. */
function toRecordsResult<TRecord extends object>(
  result: TableResult<unknown>,
): DbResult<TRecord[]> {
  return result.ok ? { data: result.data as TRecord[], ok: true } : result;
}

/*** Expose one stored JSON record, or `null`, as the record type the caller chose. */
function toRecordResult<TRecord extends object>(
  result: TableResult<unknown>,
): DbResult<null | TRecord> {
  return result.ok ? ({ data: result.data, ok: true } as DbResult<null | TRecord>) : result;
}
