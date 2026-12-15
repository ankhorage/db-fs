/*** Default time in milliseconds to wait for a table lock held by another writer. */
export const DEFAULT_LOCK_TIMEOUT_MS = 5000;

/*** Default age in milliseconds after which an unreleased table lock is considered abandoned. */
export const DEFAULT_LOCK_STALE_MS = 30_000;

/*** Field that identifies a record when no explicit id field is given. */
export const DEFAULT_ID_FIELD = 'id';
