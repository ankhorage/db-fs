import { beforeEach, describe, expect, test } from 'bun:test';

import type { DbAdapter } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';

import {
  codeOf,
  dataOf,
  seedTasks,
  type Task,
  titlesWhere,
  useTestContext,
} from './testKit.test.js';

const ctx = useTestContext();

describe('sort, page and columns', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test('sorts ascending by default with null last', async () => {
    expect(await titlesWhere(ctx.adapter, [], { sort: [{ field: 'priority' }] })).toEqual([
      'Bravo',
      'Alpha',
      'alpha beta',
      'Charlie',
    ]);
  });

  test('sorts descending with null first', async () => {
    expect(
      await titlesWhere(ctx.adapter, [], { sort: [{ direction: 'desc', field: 'priority' }] }),
    ).toEqual(['Charlie', 'alpha beta', 'Alpha', 'Bravo']);
  });

  test('uses later sort keys as tie breaker and stays stable', async () => {
    const sort = [{ field: 'done' }, { direction: 'desc' as const, field: 'id' }];
    expect(await titlesWhere(ctx.adapter, [], { sort })).toEqual([
      'Charlie',
      'Alpha',
      'alpha beta',
      'Bravo',
    ]);
  });

  test('keeps stored order without sort', async () => {
    expect(await titlesWhere(ctx.adapter, [])).toEqual(['Alpha', 'Bravo', 'Charlie', 'alpha beta']);
  });
});

describe('pagination and columns', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test('paginates after sorting', async () => {
    const rows = dataOf(
      await ctx.adapter.select<Task>({
        page: { limit: 2, offset: 1 },
        sort: [{ direction: 'desc', field: 'id' }],
        table: 'tasks',
      }),
    );
    expect(rows.map((row) => row.id)).toEqual([3, 2]);
  });

  test('supports offset-only, limit-only and zero limit', async () => {
    const count = async (page: { limit?: number; offset?: number }): Promise<number> =>
      dataOf(await ctx.adapter.select({ page, table: 'tasks' })).length;
    expect(await count({ offset: 3 })).toBe(1);
    expect(await count({ limit: 3 })).toBe(3);
    expect(await count({ limit: 0 })).toBe(0);
    expect(await count({ offset: 10 })).toBe(0);
  });

  test('projects columns and ignores unknown ones', async () => {
    const rows = dataOf(
      await ctx.adapter.select({
        columns: ['title', 'nope'],
        filters: [{ field: 'id', operator: 'eq', value: 1 }],
        table: 'tasks',
      }),
    );
    expect(rows).toEqual([{ title: 'Alpha' }]);
  });

  test.each<[string, Partial<Parameters<DbAdapter['select']>[0]>]>([
    ['negative limit', { page: { limit: -1 } }],
    ['fractional offset', { page: { offset: 1.5 } }],
    ['empty columns', { columns: [] }],
    ['bad direction', { sort: [{ direction: 'up' as 'asc', field: 'id' }] }],
    ['empty sort field', { sort: [{ field: '' }] }],
  ])('rejects %s', async (_name, extra) => {
    expect(codeOf(await ctx.adapter.select({ table: 'tasks', ...extra }))).toBe(
      DB_FS_ERROR_CODES.invalidInput,
    );
  });
});

describe('findById', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test('finds by the default id field', async () => {
    expect(dataOf(await ctx.adapter.findById<Task>({ id: 3, table: 'tasks' }))?.title).toBe(
      'Charlie',
    );
  });

  test('finds by a custom id field and projects columns', async () => {
    const found = dataOf(
      await ctx.adapter.findById({
        columns: ['id'],
        id: 'Bravo',
        idField: 'title',
        table: 'tasks',
      }),
    );
    expect(found).toEqual({ id: 2 });
  });

  test('returns null for no match, other types and unknown tables', async () => {
    expect(dataOf(await ctx.adapter.findById({ id: 99, table: 'tasks' }))).toBeNull();
    expect(dataOf(await ctx.adapter.findById({ id: '1', table: 'tasks' }))).toBeNull();
    expect(dataOf(await ctx.adapter.findById({ id: 1, table: 'ghosts' }))).toBeNull();
  });

  test('rejects invalid ids and id fields', async () => {
    expect(
      codeOf(await ctx.adapter.findById({ id: true as unknown as number, table: 'tasks' })),
    ).toBe(DB_FS_ERROR_CODES.invalidInput);
    expect(codeOf(await ctx.adapter.findById({ id: 1, idField: '', table: 'tasks' }))).toBe(
      DB_FS_ERROR_CODES.invalidInput,
    );
  });
});
