---
'@ankhorage/db-fs': patch
---

Open table files without following final symlinks and require a regular file. A symlinked table file, including a dangling one, is rejected with `db-fs/io-error` instead of being read or replaced, and a dangling symlink is no longer treated as a missing table.
