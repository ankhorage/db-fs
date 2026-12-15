import type { DbFailure } from '../types/storage.js';

/*** Build a failed result with a stable code, a message and an optional underlying cause. */
export function dbFailure(code: string, message: string, cause?: unknown): DbFailure {
  return {
    ok: false,
    error: cause === undefined ? { code, message } : { cause, code, message },
  };
}
