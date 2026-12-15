import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join } from 'node:path';

import { DB_FS_ERROR_CODES } from '../../../constants/errorCodes.js';
import type { LockOwner } from '../../../types/storage.js';
import { createLockFileAsync } from '../../storage/adapters/createLockFileAsync.js';
import { releaseLockAsync } from '../../storage/adapters/releaseLockAsync.js';
import { removeAbandonedLockAsync } from '../../storage/adapters/removeAbandonedLockAsync.js';

import { createFsDbAdapter } from './createFsDbAdapter.js';
import { codeOf, dataOf, useTestContext } from './testKit.test.js';

const ctx = useTestContext();

/** Write a lock file naming the given owner, as another writer would. */
async function writeLock(owner: Partial<LockOwner>): Promise<string> {
  const lockPath = join(ctx.directory, 'tasks.json.lock');
  const record: LockOwner = { host: hostname(), pid: process.pid, token: 'other', ...owner };
  await writeFile(lockPath, JSON.stringify(record));
  return lockPath;
}

/** Return a pid of a process that has already exited on this host. */
function deadPid(): number {
  const child = spawnSync(process.execPath, ['-e', '0']);
  return child.pid;
}

describe('lock ownership', () => {
  test('a live writer keeps its lock however old the lock file is', async () => {
    const lockPath = await writeLock({ pid: process.pid });
    const past = new Date(Date.now() - 3_600_000);
    await utimes(lockPath, past, past);
    const impatient = createFsDbAdapter({ directory: ctx.directory, lockTimeoutMs: 80 });
    expect(codeOf(await impatient.insert({ table: 'tasks', values: { id: 1 } }))).toBe(
      DB_FS_ERROR_CODES.lockTimeout,
    );
    expect(JSON.parse(await readFile(lockPath, 'utf8'))).toMatchObject({ token: 'other' });
    expect(dataOf(await impatient.select({ table: 'tasks' }))).toEqual([]);
  });

  test('releasing a lock never removes a lock owned by someone else', async () => {
    const lockPath = join(ctx.directory, 'tasks.json.lock');
    const mine = await createLockFileAsync(lockPath);
    if (mine === undefined) throw new Error('Expected to create the lock.');
    await writeLock({ token: 'someone-else' });
    await releaseLockAsync(lockPath, mine);
    expect(JSON.parse(await readFile(lockPath, 'utf8'))).toMatchObject({ token: 'someone-else' });
  });

  test('releasing removes the lock of its own owner', async () => {
    const lockPath = join(ctx.directory, 'tasks.json.lock');
    const mine = await createLockFileAsync(lockPath);
    if (mine === undefined) throw new Error('Expected to create the lock.');
    await releaseLockAsync(lockPath, mine);
    expect(await readdir(ctx.directory)).toEqual([]);
  });

  test('a second lock attempt does not replace an existing lock', async () => {
    const lockPath = join(ctx.directory, 'tasks.json.lock');
    expect(await createLockFileAsync(lockPath)).toBeDefined();
    expect(await createLockFileAsync(lockPath)).toBeUndefined();
    expect(await readdir(ctx.directory)).toEqual(['tasks.json.lock']);
  });
});

describe('abandoned locks', () => {
  test('takes over the lock of a process that provably no longer exists', async () => {
    await writeLock({ pid: deadPid() });
    expect(dataOf(await ctx.adapter.insert({ table: 'tasks', values: { id: 1 } }))).toHaveLength(1);
    expect(await readdir(ctx.directory)).toEqual(['tasks.json']);
  });

  test('does not take over a lock of another host', async () => {
    await writeLock({ host: 'another-host.invalid', pid: deadPid() });
    const impatient = createFsDbAdapter({ directory: ctx.directory, lockTimeoutMs: 80 });
    expect(codeOf(await impatient.insert({ table: 'tasks', values: { id: 1 } }))).toBe(
      DB_FS_ERROR_CODES.lockTimeout,
    );
  });

  test('does not take over a lock without a readable owner', async () => {
    const lockPath = join(ctx.directory, 'tasks.json.lock');
    await writeFile(lockPath, '');
    const past = new Date(Date.now() - 3_600_000);
    await utimes(lockPath, past, past);
    const impatient = createFsDbAdapter({ directory: ctx.directory, lockTimeoutMs: 80 });
    expect(codeOf(await impatient.insert({ table: 'tasks', values: { id: 1 } }))).toBe(
      DB_FS_ERROR_CODES.lockTimeout,
    );
  });

  test('parallel writers racing for an abandoned lock all succeed exactly once', async () => {
    await writeLock({ pid: deadPid() });
    const adapters = Array.from({ length: 4 }, () =>
      createFsDbAdapter({ directory: ctx.directory }),
    );
    const results = await Promise.all(
      adapters.map((adapter, index) => adapter.insert({ table: 'tasks', values: { id: index } })),
    );
    results.forEach((result) => dataOf(result));
    expect(dataOf(await ctx.adapter.select({ table: 'tasks' }))).toHaveLength(4);
    expect(await readdir(ctx.directory)).toEqual(['tasks.json']);
  });
});

describe('abandoned takeover guards', () => {
  const guardName = 'tasks.json.lock.takeover';

  /** Write the guard of a crashed takeover next to a lock whose owner is gone. */
  async function writeAbandonedGuard(): Promise<string> {
    const lockPath = await writeLock({ pid: deadPid() });
    const guardPath = join(ctx.directory, guardName);
    await writeFile(guardPath, JSON.stringify({ host: hostname(), pid: deadPid(), token: 'g' }));
    return lockPath;
  }

  test('removes the guard of a crashed takeover and then takes over the lock', async () => {
    const lockPath = await writeAbandonedGuard();
    expect(await removeAbandonedLockAsync(lockPath)).toBe(false);
    expect(await readdir(ctx.directory)).toEqual(['tasks.json.lock']);
    expect(await removeAbandonedLockAsync(lockPath)).toBe(true);
    expect(await readdir(ctx.directory)).toEqual([]);
  });

  test('never removes an abandoned guard while its removal is claimed by someone else', async () => {
    const lockPath = await writeAbandonedGuard();
    await writeFile(
      join(ctx.directory, `${guardName}.g.reap`),
      JSON.stringify({ host: hostname(), pid: process.pid, token: 'remover' }),
    );
    expect(await removeAbandonedLockAsync(lockPath)).toBe(false);
    expect(await removeAbandonedLockAsync(lockPath)).toBe(false);
    expect(await readdir(ctx.directory)).toContain(guardName);
    expect(await readdir(ctx.directory)).toContain('tasks.json.lock');
  });

  test('never removes a live guard', async () => {
    const lockPath = await writeLock({ pid: deadPid() });
    const guardPath = join(ctx.directory, guardName);
    await writeFile(guardPath, JSON.stringify({ host: hostname(), pid: process.pid, token: 'g' }));
    expect(await removeAbandonedLockAsync(lockPath)).toBe(false);
    expect(JSON.parse(await readFile(guardPath, 'utf8'))).toMatchObject({ token: 'g' });
  });

  test('racing waiters free an abandoned guard and lock without leaving claims behind', async () => {
    const lockPath = await writeAbandonedGuard();
    await Promise.all(Array.from({ length: 6 }, () => removeAbandonedLockAsync(lockPath)));
    expect(await removeAbandonedLockAsync(lockPath)).toBe(true);
    expect(await readdir(ctx.directory)).toEqual([]);
  });
});
