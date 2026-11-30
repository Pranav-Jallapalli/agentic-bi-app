import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createJsonArrayStore } from '../src/models/json-array-store.js';

test('JSON array store initializes missing files and persists arrays', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'agentic-bi-store-'));
  const store = createJsonArrayStore({
    filePath: path.join(directory, 'items.json'),
    readErrorMessage: 'Unable to read items.',
    writeErrorMessage: 'Unable to persist items.',
  });

  try {
    assert.deepEqual(await store.load(), []);

    const items = [{ id: 'report-1' }];
    await store.persist(items);
    assert.deepEqual(await store.load(), items);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
