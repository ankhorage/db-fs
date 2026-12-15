import { readFile } from 'node:fs/promises';

import { isRecord } from '@ankhorage/utility/object';

import type { LockOwner } from '../../../types/storage.js';

/*** Read the owner record of a lock file; `undefined` when the file is missing or not a valid owner record. */
export async function readLockOwnerAsync(
  lockPath: string,
): Promise<undefined | { readonly content: string; readonly owner: LockOwner }> {
  const content = await readFile(lockPath, 'utf8').catch(() => undefined);
  if (content === undefined) return undefined;
  const parsed = parseJson(content);
  if (
    !isRecord(parsed) ||
    typeof parsed.host !== 'string' ||
    typeof parsed.pid !== 'number' ||
    typeof parsed.token !== 'string'
  ) {
    return undefined;
  }
  return { content, owner: { host: parsed.host, pid: parsed.pid, token: parsed.token } };
}

/*** Parse JSON text, returning `undefined` for invalid JSON. */
function parseJson(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return undefined;
  }
}
