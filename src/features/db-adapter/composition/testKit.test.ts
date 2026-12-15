import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach } from 'bun:test';

import type { DbAdapter, DbFilter, DbResult, DbSelectInput } from '@ankhorage/contracts/db';

import { createFsDbAdapter } from './createFsDbAdapter.js';

export interface Task {
  done: boolean;
  id: number;
  priority: null | number;
  title: string;
}

export const TASKS: readonly Task[] = [
  { done: false, id: 1, priority: 2, title: 'Alpha' },
  { done: true, id: 2, priority: 1, title: 'Bravo' },
  { done: false, id: 3, priority: null, title: 'Charlie' },
  { done: true, id: 4, priority: 3, title: 'alpha beta' },
];

export interface TestContext {
  readonly adapter: DbAdapter;
  readonly directory: string;
}

/** Register hooks that give every test a fresh data directory and adapter. */
export function useTestContext(): TestContext {
  const state: { adapter?: DbAdapter; directory?: string } = {};
  beforeEach(async () => {
    state.directory = await mkdtemp(join(tmpdir(), 'db-fs-test-'));
    state.adapter = createFsDbAdapter({ directory: state.directory });
  });
  afterEach(async () => {
    if (state.directory !== undefined) await rm(state.directory, { force: true, recursive: true });
  });
  return {
    get adapter() {
      if (state.adapter === undefined) throw new Error('Test context is not initialized.');
      return state.adapter;
    },
    get directory() {
      if (state.directory === undefined) throw new Error('Test context is not initialized.');
      return state.directory;
    },
  };
}

/** Unwrap a successful result or fail the test with the reported error. */
export function dataOf<TData>(result: DbResult<TData>): TData {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return (result as { data: TData }).data;
}

/** Return the error code of a failed result or fail the test when it succeeded. */
export function codeOf(result: DbResult<unknown>): string {
  if (result.ok) throw new Error('Expected a failure.');
  return result.error.code;
}

/** Insert the shared task fixtures. */
export async function seedTasks(adapter: DbAdapter): Promise<void> {
  dataOf(await adapter.insert<Task>({ table: 'tasks', values: [...TASKS] }));
}

/** Select task titles for filters and optional sorting. */
export async function titlesWhere(
  adapter: DbAdapter,
  filters: readonly DbFilter[],
  extra: Pick<DbSelectInput, 'sort'> = {},
): Promise<string[]> {
  const rows = dataOf(await adapter.select<Task>({ filters, table: 'tasks', ...extra }));
  return rows.map((row) => row.title);
}
