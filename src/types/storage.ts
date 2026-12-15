import type { DbAdapterError, DbRecord } from '@ankhorage/contracts/db';

/*** Failed outcome of an adapter operation. */
export interface DbFailure {
  readonly error: DbAdapterError;
  readonly ok: false;
}

/*** Outcome of an internal operation that always carries data on success. */
export type TableResult<TData> = DbFailure | { readonly data: TData; readonly ok: true };

/*** Validated location of one table. */
export interface TableLocation {
  readonly table: string;
  readonly schema?: string;
}

/*** Result of a table mutation; omitting `records` leaves the stored table untouched. */
export interface TableMutation<TResult> {
  readonly result: TResult;
  readonly records?: readonly DbRecord[];
}

/*** Outbound port: consistent reads and exclusive read-modify-write access to whole tables. */
export interface TableStore {
  mutateTableAsync<TResult>(
    location: TableLocation,
    mutation: (records: readonly DbRecord[]) => TableResult<TableMutation<TResult>>,
  ): Promise<TableResult<TResult>>;
  readTableAsync(location: TableLocation): Promise<TableResult<readonly DbRecord[]>>;
}

/*** Identity of the process that holds a table lock. */
export interface LockOwner {
  readonly host: string;
  readonly pid: number;
  readonly token: string;
}
