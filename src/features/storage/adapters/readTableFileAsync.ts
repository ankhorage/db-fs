import { constants } from 'node:fs';
import { open } from 'node:fs/promises';

import type { DbRecord } from '@ankhorage/contracts/db';
import { toErrorMessage } from '@ankhorage/utility/error';
import { isMissingPathError } from '@ankhorage/utility/node/fs';
import { isRecord } from '@ankhorage/utility/object';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { TableResult } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

/*** Read a table file as a record list; a missing file is an empty table, a symlink or non-regular file is refused and bad content is corrupt. */
export async function readTableFileAsync(
  filePath: string,
): Promise<TableResult<readonly DbRecord[]>> {
  const text = await readRegularFileAsync(filePath).then(
    (content) => ({ content, ok: true as const }),
    (error: unknown) => ({ error, ok: false as const }),
  );
  if (!text.ok) {
    if (text.error instanceof NotRegularFileError) {
      return dbFailure(DB_FS_ERROR_CODES.ioError, text.error.message);
    }
    return isMissingPathError(text.error)
      ? { data: [], ok: true }
      : dbFailure(
          DB_FS_ERROR_CODES.ioError,
          isSymlinkError(text.error)
            ? 'Cannot read table file: symbolic links are not allowed.'
            : `Cannot read table file: ${toErrorMessage(text.error)}`,
          text.error,
        );
  }
  return parseTable(text.content);
}

/*** Signals that the opened table path is not a regular file. */
class NotRegularFileError extends Error {}

/*** Open the path without following a final symlink, require a regular file and read its text. */
async function readRegularFileAsync(filePath: string): Promise<string> {
  // `O_NOFOLLOW` fails with `ELOOP` for any final symlink, dangling or not, so the opened handle is the entry itself.
  const handle = await open(filePath, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    if (!(await handle.stat()).isFile()) {
      throw new NotRegularFileError('Cannot read table file: path is not a regular file.');
    }
    return await handle.readFile('utf8');
  } finally {
    await handle.close();
  }
}

/*** Whether the error reports a refused symlink (`ELOOP`; some platforms report `EMLINK`). */
function isSymlinkError(error: unknown): boolean {
  const code = (error as null | { code?: unknown })?.code;
  return code === 'ELOOP' || code === 'EMLINK';
}

/*** Parse the file content, which must be a JSON array of records. */
function parseTable(content: string): TableResult<readonly DbRecord[]> {
  const parsed = parseJson(content);
  if (!Array.isArray(parsed) || !parsed.every(isRecord)) {
    return dbFailure(
      DB_FS_ERROR_CODES.corruptData,
      'Table file must contain a JSON array of records.',
    );
  }
  return { data: parsed, ok: true };
}

/*** Parse JSON text, returning `undefined` for invalid JSON. */
function parseJson(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return undefined;
  }
}
