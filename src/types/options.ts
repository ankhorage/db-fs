/*** Configuration of the filesystem-backed `DbAdapter`. */
export interface FsDbAdapterOptions {
  /** Directory that holds one JSON file per table. Created on first write. */
  readonly directory: string;
  /** Milliseconds to wait for another writer's table lock before failing with `db-fs/lock-timeout`. Defaults to 5000. */
  readonly lockTimeoutMs?: number;
}
