import { readdir } from 'node:fs/promises';

import { describe, expect, test } from 'bun:test';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';

import { createFsDbAdapter } from './createFsDbAdapter.js';
import { codeOf, dataOf, useTestContext } from './testKit.test.js';

const ctx = useTestContext();

describe('concurrent writers', () => {
  test('parallel inserts through several adapter instances lose nothing', async () => {
    const adapters = [
      ctx.adapter,
      createFsDbAdapter({ directory: ctx.directory }),
      createFsDbAdapter({ directory: ctx.directory }),
    ];
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        adapters[index % adapters.length].insert({
          table: 'tasks',
          values: { id: index, worker: index % 3 },
        }),
      ),
    );
    results.forEach((result) => dataOf(result));
    const stored = dataOf(await ctx.adapter.select<{ id: number }>({ table: 'tasks' }));
    expect(stored.map((row) => row.id).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 30 }, (_, index) => index),
    );
    expect(await readdir(ctx.directory)).toEqual(['tasks.json']);
  });

  test('parallel inserts of the same id let exactly one win', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        ctx.adapter.insert({ table: 'tasks', values: { id: 'same' } }),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(
      results
        .filter((result) => !result.ok)
        .every((result) => codeOf(result) === DB_FS_ERROR_CODES.conflict),
    ).toBe(true);
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toHaveLength(1);
  });
});

describe('concurrent mixed operations', () => {
  test('parallel updates, deletes and inserts keep the table consistent', async () => {
    dataOf(
      await ctx.adapter.insert({
        table: 'tasks',
        values: Array.from({ length: 10 }, (_, index) => ({ hits: 0, id: index })),
      }),
    );
    await Promise.all([
      ...Array.from({ length: 10 }, (_, index) =>
        ctx.adapter.update({
          filters: [{ field: 'id', operator: 'eq', value: index }],
          table: 'tasks',
          values: { hits: 1 },
        }),
      ),
      ctx.adapter.delete({
        filters: [{ field: 'id', operator: 'in', value: [8, 9] }],
        table: 'tasks',
      }),
      ctx.adapter.insert({ table: 'tasks', values: { hits: 0, id: 100 } }),
    ]);
    const stored = dataOf(
      await ctx.adapter.select<{ hits: number; id: number }>({
        sort: [{ field: 'id' }],
        table: 'tasks',
      }),
    );
    expect(stored.map((row) => row.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 100]);
    expect(stored.filter((row) => row.id < 8).every((row) => row.hits === 1)).toBe(true);
  });

  test('reads during writes always see a complete table', async () => {
    dataOf(await ctx.adapter.insert({ table: 'tasks', values: [{ id: 0 }] }));
    const writes = Array.from({ length: 20 }, (_, index) =>
      ctx.adapter.insert({ table: 'tasks', values: { id: index + 1 } }),
    );
    const reads = Array.from({ length: 40 }, () => ctx.adapter.select({ table: 'tasks' }));
    const snapshots = await Promise.all(reads);
    await Promise.all(writes);
    snapshots.forEach((snapshot) => expect(dataOf(snapshot).length).toBeGreaterThanOrEqual(1));
  });
});
