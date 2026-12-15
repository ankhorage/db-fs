/*** Stable error codes reported in `DbAdapterError.code` by the filesystem adapter. */
export const DB_FS_ERROR_CODES = {
  conflict: 'db-fs/conflict',
  corruptData: 'db-fs/corrupt-data',
  invalidInput: 'db-fs/invalid-input',
  ioError: 'db-fs/io-error',
  lockTimeout: 'db-fs/lock-timeout',
} as const;
