import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { beforeEach, describe, expect, test } from 'bun:test';

import type { DbFilter, DbRecord } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';

import { codeOf, dataOf, seedTasks, type Task, TASKS, useTestContext } from './testKit.test.js';

const ctx = useTestContext();

describe('capabilities', () => {
  test('declares only what is supported', () => {
    expect(ctx.adapter.capabilities).toEqual({
      realtime: false,
      returning: true,
      transactions: false,
    });
    expect('transaction' in ctx.adapter).toBe(false);
  });
});

describe('insert and select', () => {
  test('returns inserted records and persists them as a JSON array', async () => {
    const inserted = dataOf(await ctx.adapter.insert<Task>({ table: 'tasks', values: TASKS[0] }));
    expect(inserted).toEqual([TASKS[0]]);
    const file = JSON.parse(await readFile(join(ctx.directory, 'tasks.json'), 'utf8')) as unknown;
    expect(file).toEqual([TASKS[0]]);
  });

  test('rejects sparse arrays instead of persisting holes as null', async () => {
    // eslint-disable-next-line no-sparse-arrays -- the hole is the input under test
    const sparse = [1, , 3];
    expect(
      codeOf(await ctx.adapter.insert({ table: 'tasks', values: { id: 1, tags: sparse } })),
    ).toBe(DB_FS_ERROR_CODES.invalidInput);
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toEqual([]);
  });

  test('returns dense arrays exactly as persisted', async () => {
    const inserted = dataOf(
      await ctx.adapter.insert({ table: 'tasks', values: { id: 1, tags: [1, null, [2]] } }),
    );
    const file: unknown = JSON.parse(await readFile(join(ctx.directory, 'tasks.json'), 'utf8'));
    expect(file).toEqual(inserted);
  });

  test('inserts many records in order and drops undefined fields', async () => {
    const inserted = dataOf(
      await ctx.adapter.insert({ table: 'tasks', values: [{ a: 1, b: undefined }, { a: 2 }] }),
    );
    expect(inserted).toEqual([{ a: 1 }, { a: 2 }]);
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toEqual([{ a: 1 }, { a: 2 }]);
  });

  test('an unknown table is empty and creates no file', async () => {
    expect(dataOf(await ctx.adapter.select({ table: 'ghosts' }))).toEqual([]);
    expect(await readdir(ctx.directory)).toEqual([]);
  });

  test('stores schema tables in a schema subdirectory', async () => {
    dataOf(await ctx.adapter.insert({ schema: 'app', table: 'tasks', values: { id: 1 } }));
    expect(await readdir(join(ctx.directory, 'app'))).toEqual(['tasks.json']);
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toEqual([]);
    expect(dataOf(await ctx.adapter.select({ schema: 'app', table: 'tasks' }))).toEqual([
      { id: 1 },
    ]);
  });
});

describe('insert validation', () => {
  test('rejects duplicate ids without changing the table', async () => {
    await seedTasks(ctx.adapter);
    const result = await ctx.adapter.insert({ table: 'tasks', values: [{ id: 9 }, { id: 2 }] });
    expect(codeOf(result)).toBe(DB_FS_ERROR_CODES.conflict);
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toHaveLength(4);
  });

  test('rejects values that JSON cannot represent', async () => {
    for (const values of [
      { n: Number.NaN },
      { d: new Date() },
      { f: () => 1 },
      'text',
      [[1]],
      { a: [undefined] },
    ]) {
      expect(codeOf(await ctx.adapter.insert({ table: 'tasks', values: values as DbRecord }))).toBe(
        DB_FS_ERROR_CODES.invalidInput,
      );
    }
  });

  test('inserting an empty list succeeds without touching storage', async () => {
    expect(dataOf(await ctx.adapter.insert({ table: 'tasks', values: [] }))).toEqual([]);
    expect(await readdir(ctx.directory)).toEqual([]);
  });
});

describe('update', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test('merges values into matching records and returns them', async () => {
    const updated = dataOf(
      await ctx.adapter.update<Task>({
        filters: [{ field: 'done', operator: 'eq', value: false }],
        table: 'tasks',
        values: { done: true, priority: 9 },
      }),
    );
    expect(updated.map((row) => row.id)).toEqual([1, 3]);
    expect(updated.every((row) => row.done && row.priority === 9)).toBe(true);
    const stored = dataOf(await ctx.adapter.select<Task>({ table: 'tasks' }));
    expect(stored.map((row) => row.priority)).toEqual([9, 1, 9, 3]);
    expect(stored[0]?.title).toBe('Alpha');
  });

  test('matching nothing returns an empty list and writes nothing', async () => {
    const before = await readFile(join(ctx.directory, 'tasks.json'), 'utf8');
    const result = await ctx.adapter.update({
      filters: [{ field: 'id', operator: 'eq', value: 99 }],
      table: 'tasks',
      values: { done: true },
    });
    expect(dataOf(result)).toEqual([]);
    expect(await readFile(join(ctx.directory, 'tasks.json'), 'utf8')).toBe(before);
  });

  test('rejects an id change that collides', async () => {
    const result = await ctx.adapter.update({
      filters: [{ field: 'id', operator: 'eq', value: 1 }],
      table: 'tasks',
      values: { id: 2 },
    });
    expect(codeOf(result)).toBe(DB_FS_ERROR_CODES.conflict);
    expect(dataOf(await ctx.adapter.findById<Task>({ id: 1, table: 'tasks' }))?.title).toBe(
      'Alpha',
    );
  });

  test('requires a filter and valid values', async () => {
    expect(
      codeOf(await ctx.adapter.update({ filters: [], table: 'tasks', values: { done: true } })),
    ).toBe(DB_FS_ERROR_CODES.invalidInput);
    const filters: DbFilter[] = [{ field: 'id', operator: 'eq', value: 1 }];
    expect(
      codeOf(await ctx.adapter.update({ filters, table: 'tasks', values: { x: Number.NaN } })),
    ).toBe(DB_FS_ERROR_CODES.invalidInput);
  });
});

describe('delete', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test('removes matching records and returns them', async () => {
    const removed = dataOf(
      await ctx.adapter.delete<Task>({
        filters: [{ field: 'done', operator: 'eq', value: true }],
        table: 'tasks',
      }),
    );
    expect(removed.map((row) => row.id)).toEqual([2, 4]);
    expect(dataOf(await ctx.adapter.select<Task>({ table: 'tasks' })).map((row) => row.id)).toEqual(
      [1, 3],
    );
  });

  test('matching nothing returns an empty list', async () => {
    expect(
      dataOf(
        await ctx.adapter.delete({
          filters: [{ field: 'id', operator: 'eq', value: 99 }],
          table: 'tasks',
        }),
      ),
    ).toEqual([]);
    expect(
      dataOf(
        await ctx.adapter.delete({
          filters: [{ field: 'id', operator: 'eq', value: 1 }],
          table: 'ghosts',
        }),
      ),
    ).toEqual([]);
  });

  test('requires a filter', async () => {
    expect(codeOf(await ctx.adapter.delete({ filters: [], table: 'tasks' }))).toBe(
      DB_FS_ERROR_CODES.invalidInput,
    );
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toHaveLength(4);
  });
});

describe('table names', () => {
  test.each(['../escape', 'a/b', '', '.hidden', 'a.json', 'x'.repeat(200)])(
    'rejects table %p',
    async (table) => {
      expect(codeOf(await ctx.adapter.select({ table }))).toBe(DB_FS_ERROR_CODES.invalidInput);
      expect(codeOf(await ctx.adapter.insert({ table, values: { id: 1 } }))).toBe(
        DB_FS_ERROR_CODES.invalidInput,
      );
    },
  );

  test('rejects an unsafe schema', async () => {
    expect(codeOf(await ctx.adapter.select({ schema: '..', table: 'tasks' }))).toBe(
      DB_FS_ERROR_CODES.invalidInput,
    );
  });
});
