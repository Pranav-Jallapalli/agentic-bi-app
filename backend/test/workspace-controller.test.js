import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceController } from '../src/controllers/workspace-controller.js';

const createResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('workspace controller preserves user-scoped workspace visibility', async () => {
  let workspaces = [];
  const controller = createWorkspaceController({
    loadSessions: async () => [],
    loadReports: async () => [],
    persistReports: async () => {},
    loadWorkspaces: async () => workspaces,
    persistWorkspaces: async (nextWorkspaces) => {
      workspaces = nextWorkspaces;
    },
    getAuthenticatedUser: async () => null,
  });

  const createAliceResponse = createResponse();
  await controller.createWorkspace({
    body: { name: 'Alice Workspace', userId: 'alice' },
  }, createAliceResponse);

  const createBobResponse = createResponse();
  await controller.createWorkspace({
    body: { name: 'Bob Workspace', userId: 'bob' },
  }, createBobResponse);

  const listAliceResponse = createResponse();
  await controller.listWorkspaces({ query: { userId: 'alice' } }, listAliceResponse);

  assert.equal(createAliceResponse.statusCode, 200);
  assert.equal(createBobResponse.statusCode, 200);
  assert.deepEqual(listAliceResponse.body.workspaces.map((workspace) => workspace.name), ['Alice Workspace']);
});
