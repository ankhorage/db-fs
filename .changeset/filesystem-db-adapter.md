---
'@ankhorage/db-fs': minor
---

Add `createFsDbAdapter`, a JSON filesystem-backed `DbAdapter` for the `@ankhorage/contracts/db` contract. It implements `select`, `findById`, `insert`, `update` and `delete` with contract filters, sorting, pagination, column projection and returned records. Tables are stored as one JSON file each, replaced atomically under an exclusive per-table lock so concurrent writers stay consistent. Only the `returning` capability is declared.
