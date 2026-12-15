/*** Configuration of the filesystem-backed `DbAdapter`. */
export interface FsDbAdapterOptions {
  /** Directory that holds one JSON file per table. Created on first write. */
  readonly directory: string;
  /** Milliseconds after which an unreleased table lock counts as abandoned. Defaults to 30000. */
  readonly lockStaleMs?: number;
  /** Milliseconds to wait for another writer's table lock before failing. Defaults to 5000. */
  readonly lockTimeoutMs?: number;
}
