import { beforeEach, describe, expect, test } from 'bun:test';

import type { DbFilter } from '@ankhorage/contracts/db';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';

import { codeOf, dataOf, seedTasks, titlesWhere, useTestContext } from './testKit.test.js';

const ctx = useTestContext();

describe('filters', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test.each<[string, DbFilter, string[]]>([
    ['eq', { field: 'done', operator: 'eq', value: true }, ['Bravo', 'alpha beta']],
    ['eq null', { field: 'priority', operator: 'eq', value: null }, ['Charlie']],
    ['neq', { field: 'done', operator: 'neq', value: true }, ['Alpha', 'Charlie']],
    ['gt', { field: 'priority', operator: 'gt', value: 1 }, ['Alpha', 'alpha beta']],
    ['gte', { field: 'priority', operator: 'gte', value: 2 }, ['Alpha', 'alpha beta']],
    ['lt', { field: 'priority', operator: 'lt', value: 3 }, ['Alpha', 'Bravo']],
    ['lte', { field: 'priority', operator: 'lte', value: 2 }, ['Alpha', 'Bravo']],
    [
      'string gt',
      { field: 'title', operator: 'gt', value: 'B' },
      ['Bravo', 'Charlie', 'alpha beta'],
    ],
    ['in', { field: 'id', operator: 'in', value: [2, 4, 99] }, ['Bravo', 'alpha beta']],
    ['contains', { field: 'title', operator: 'contains', value: 'lph' }, ['Alpha', 'alpha beta']],
    ['startsWith', { field: 'title', operator: 'startsWith', value: 'alpha' }, ['alpha beta']],
    ['endsWith', { field: 'title', operator: 'endsWith', value: 'lie' }, ['Charlie']],
    ['missing field never matches eq', { field: 'nope', operator: 'eq', value: 1 }, []],
    [
      'missing field matches neq',
      { field: 'nope', operator: 'neq', value: 1 },
      ['Alpha', 'Bravo', 'Charlie', 'alpha beta'],
    ],
    ['type mismatch never orders', { field: 'title', operator: 'gt', value: 1 }, []],
  ])('%s', async (_name, filter, expected) => {
    expect(await titlesWhere(ctx.adapter, [filter])).toEqual(expected);
  });
});

describe('filter composition', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test('combines filters with AND', async () => {
    const filters: DbFilter[] = [
      { field: 'done', operator: 'eq', value: true },
      { field: 'priority', operator: 'gt', value: 1 },
    ];
    expect(await titlesWhere(ctx.adapter, filters)).toEqual(['alpha beta']);
  });

  test('contains matches array elements and eq compares structurally', async () => {
    dataOf(
      await ctx.adapter.insert({
        table: 'docs',
        values: { id: 'a', meta: { k: [1] }, tags: ['x', 'y'] },
      }),
    );
    const byTag = dataOf(
      await ctx.adapter.select({
        filters: [{ field: 'tags', operator: 'contains', value: 'y' }],
        table: 'docs',
      }),
    );
    const byMeta = dataOf(
      await ctx.adapter.select({
        filters: [{ field: 'meta', operator: 'eq', value: { k: [1] } }],
        table: 'docs',
      }),
    );
    expect(byTag).toHaveLength(1);
    expect(byMeta).toHaveLength(1);
  });

  test('does not read inherited properties', async () => {
    expect(
      await titlesWhere(ctx.adapter, [{ field: 'constructor', operator: 'neq', value: 1 }]),
    ).toHaveLength(4);
    expect(
      await titlesWhere(ctx.adapter, [{ field: '__proto__', operator: 'eq', value: {} }]),
    ).toEqual([]);
  });
});

describe('filter validation', () => {
  beforeEach(() => seedTasks(ctx.adapter));

  test.each<[string, unknown]>([
    ['unknown operator', { field: 'id', operator: 'like', value: 1 }],
    ['empty field', { field: '', operator: 'eq', value: 1 }],
    ['in without array', { field: 'id', operator: 'in', value: 1 }],
    ['gt with boolean', { field: 'id', operator: 'gt', value: true }],
    ['startsWith with number', { field: 'title', operator: 'startsWith', value: 1 }],
    ['not an object', 'id'],
  ])('rejects %s', async (_name, filter) => {
    const result = await ctx.adapter.select({ filters: [filter as DbFilter], table: 'tasks' });
    expect(codeOf(result)).toBe(DB_FS_ERROR_CODES.invalidInput);
  });
});
