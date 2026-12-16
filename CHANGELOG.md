# Changelog

## 0.2.1

### Patch Changes

- 5c600a1: Open table files without following final symlinks and require a regular file. A symlinked table file, including a dangling one, is rejected with `db-fs/io-error` instead of being read or replaced, and a dangling symlink is no longer treated as a missing table.

## 0.2.0

### Minor Changes

- c6e4aac: Add `createFsDbAdapter`, a JSON filesystem-backed `DbAdapter` for the `@ankhorage/contracts/db` contract. It implements `select`, `findById`, `insert`, `update` and `delete` with contract filters, sorting, pagination, column projection and returned records. Tables are stored as one JSON file each, replaced atomically under an exclusive per-table lock so concurrent writers stay consistent. Only the `returning` capability is declared. A held lock never expires by time alone, release only removes the releasing writer's own lock, and the lock of a crashed process on the same host is taken over only when its exit is certain; otherwise waiting writers fail with `db-fs/lock-timeout`. Sparse arrays are rejected as `db-fs/invalid-input` so persisted and returned values cannot differ.
