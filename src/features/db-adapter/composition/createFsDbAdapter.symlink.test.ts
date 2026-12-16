import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { lstat, mkdir, readFile, readlink, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';

import { codeOf, dataOf, seedTasks, useTestContext } from './testKit.test.js';

const ctx = useTestContext();

const FILTER_ID_1 = [{ field: 'id', operator: 'eq', value: 1 }] as const;

/** Point `tasks.json` at a real file holding valid records. */
async function linkToValidTable(): Promise<{ readonly content: string; readonly target: string }> {
  const target = join(ctx.directory, 'target.json');
  const content = JSON.stringify([{ id: 1, title: 'Linked' }]);
  await writeFile(target, content, 'utf8');
  await symlink(target, join(ctx.directory, 'tasks.json'));
  return { content, target };
}

/** Point `tasks.json` at a path that does not exist. */
async function linkToMissingTarget(): Promise<string> {
  const target = join(ctx.directory, 'missing.json');
  await symlink(target, join(ctx.directory, 'tasks.json'));
  return target;
}

describe('symlinked table files', () => {
  test('rejects reads through a symlink to a valid table', async () => {
    await linkToValidTable();
    expect(codeOf(await ctx.adapter.select({ table: 'tasks' }))).toBe(DB_FS_ERROR_CODES.ioError);
    expect(codeOf(await ctx.adapter.findById({ id: 1, table: 'tasks' }))).toBe(
      DB_FS_ERROR_CODES.ioError,
    );
  });

  test('rejects a dangling symlink instead of reading an empty table', async () => {
    const target = await linkToMissingTarget();
    expect(codeOf(await ctx.adapter.select({ table: 'tasks' }))).toBe(DB_FS_ERROR_CODES.ioError);
    expect(codeOf(await ctx.adapter.insert({ table: 'tasks', values: { id: 1 } }))).toBe(
      DB_FS_ERROR_CODES.ioError,
    );
    expect((await lstat(join(ctx.directory, 'tasks.json'))).isSymbolicLink()).toBe(true);
    expect(await readlink(join(ctx.directory, 'tasks.json'))).toBe(target);
    expect(existsSync(target)).toBe(false);
  });

  test('rejects mutations through a symlink and leaves link and target untouched', async () => {
    const { content, target } = await linkToValidTable();
    expect(codeOf(await ctx.adapter.insert({ table: 'tasks', values: { id: 2 } }))).toBe(
      DB_FS_ERROR_CODES.ioError,
    );
    expect(
      codeOf(
        await ctx.adapter.update({ filters: FILTER_ID_1, table: 'tasks', values: { title: 'X' } }),
      ),
    ).toBe(DB_FS_ERROR_CODES.ioError);
    expect(codeOf(await ctx.adapter.delete({ filters: FILTER_ID_1, table: 'tasks' }))).toBe(
      DB_FS_ERROR_CODES.ioError,
    );
    expect((await lstat(join(ctx.directory, 'tasks.json'))).isSymbolicLink()).toBe(true);
    expect(await readFile(target, 'utf8')).toBe(content);
  });

  test('rejects a table path that is not a regular file', async () => {
    await mkdir(join(ctx.directory, 'tasks.json'));
    expect(codeOf(await ctx.adapter.select({ table: 'tasks' }))).toBe(DB_FS_ERROR_CODES.ioError);
  });

  test('keeps reading and writing regular table files', async () => {
    await seedTasks(ctx.adapter);
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toHaveLength(4);
    expect(
      dataOf(
        await ctx.adapter.update({ filters: FILTER_ID_1, table: 'tasks', values: { done: true } }),
      ),
    ).toHaveLength(1);
  });
});
