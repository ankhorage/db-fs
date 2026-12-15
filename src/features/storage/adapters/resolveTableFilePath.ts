import { join } from 'node:path';

import type { TableLocation } from '../../../types/storage.js';

/*** Map a validated table location to its JSON file below the data directory. */
export function resolveTableFilePath(directory: string, location: TableLocation): string {
  return join(
    directory,
    ...(location.schema === undefined ? [] : [location.schema]),
    `${location.table}.json`,
  );
}
