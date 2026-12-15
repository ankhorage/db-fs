import { expect, test } from 'bun:test';

import * as entrypoint from './index.js';

test('loads the package entrypoint', () => {
  expect(entrypoint).toBeDefined();
});
