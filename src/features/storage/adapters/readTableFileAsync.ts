import { readFile } from 'node:fs/promises';

import type { DbRecord } from '@ankhorage/contracts/db';
import { toErrorMessage } from '@ankhorage/utility/error';
import { isMissingPathError } from '@ankhorage/utility/node/fs';
import { isRecord } from '@ankhorage/utility/object';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { TableResult } from '../../../types/storage.js';
import { dbFailure } from '../../../utils/dbFailure.js';

/*** Read a table file as a record list; a missing file is an empty table and bad content is corrupt. */
export async function readTableFileAsync(
  filePath: string,
): Promise<TableResult<readonly DbRecord[]>> {
  const text = await readFile(filePath, 'utf8').then(
    (content) => ({ content, ok: true as const }),
    (error: unknown) => ({ error, ok: false as const }),
  );
  if (!text.ok) {
    return isMissingPathError(text.error)
      ? { data: [], ok: true }
      : dbFailure(
          DB_FS_ERROR_CODES.ioError,
          `Cannot read table file: ${toErrorMessage(text.error)}`,
          text.error,
        );
  }
  return parseTable(text.content);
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
