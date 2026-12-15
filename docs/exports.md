# Public API

## Filesystem DbAdapter

Symbol: `createFsDbAdapter`

Kind: `function`
Module: `src/features/db-adapter/composition/createFsDbAdapter.ts`
Source: `src/features/db-adapter/composition/createFsDbAdapter.ts:29:1`

Create a `DbAdapter` that persists every table as a JSON file inside a directory.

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

### Signatures

- `(options: FsDbAdapterOptions) => DbAdapter`
  - options: `FsDbAdapterOptions`
  - returns: `DbAdapter`

## DB_FS_ERROR_CODES

Kind: `value`
Module: `src/constants/errorCodes.ts`
Source: `src/constants/errorCodes.ts:2:14`

Stable error codes reported in `DbAdapterError.code` by the filesystem adapter.

## FsDbAdapterOptions

Kind: `type`
Module: `src/types/options.ts`
Source: `src/types/options.ts:2:1`

Configuration of the filesystem-backed `DbAdapter`.

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| directory | property | `string` | yes |  |
| lockTimeoutMs | property | `number \| undefined` | no |  |
