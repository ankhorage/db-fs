import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, test } from 'bun:test';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';

import { codeOf, dataOf, seedTasks, useTestContext } from './testKit.test.js';

const ctx = useTestContext();

describe('storage integrity', () => {
  test('reports corrupt table files without overwriting them', async () => {
    await writeFile(join(ctx.directory, 'tasks.json'), '{ not json', 'utf8');
    expect(codeOf(await ctx.adapter.select({ table: 'tasks' }))).toBe(
      DB_FS_ERROR_CODES.corruptData,
    );
    expect(codeOf(await ctx.adapter.insert({ table: 'tasks', values: { id: 1 } }))).toBe(
      DB_FS_ERROR_CODES.corruptData,
    );
    expect(await readFile(join(ctx.directory, 'tasks.json'), 'utf8')).toBe('{ not json');
    await writeFile(join(ctx.directory, 'tasks.json'), '[1]', 'utf8');
    expect(codeOf(await ctx.adapter.select({ table: 'tasks' }))).toBe(
      DB_FS_ERROR_CODES.corruptData,
    );
  });

  test('leaves no temporary or lock files behind', async () => {
    await seedTasks(ctx.adapter);
    dataOf(
      await ctx.adapter.update({
        filters: [{ field: 'id', operator: 'eq', value: 1 }],
        table: 'tasks',
        values: { done: true },
      }),
    );
    expect(await readdir(ctx.directory)).toEqual(['tasks.json']);
  });
});

describe('table locking', () => {
  test('releases the lock after a failed write so later writes succeed', async () => {
    await seedTasks(ctx.adapter);
    expect(codeOf(await ctx.adapter.insert({ table: 'tasks', values: { id: 1 } }))).toBe(
      DB_FS_ERROR_CODES.conflict,
    );
    expect(dataOf(await ctx.adapter.insert({ table: 'tasks', values: { id: 10 } }))).toHaveLength(
      1,
    );
  });
});
