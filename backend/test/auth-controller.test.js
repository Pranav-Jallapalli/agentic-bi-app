import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthController } from '../src/controllers/auth-controller.js';
import { createAuthMiddleware } from '../src/middlewares/auth.js';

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

test('auth controller registers and authenticates users through injected persistence', async () => {
  let users = [];
  const loadUsers = async () => users;
  const persistUsers = async (nextUsers) => {
    users = nextUsers;
  };
  const auth = createAuthMiddleware({ loadUsers, jwtSecret: 'unit-test-secret' });
  const controller = createAuthController({
    loadUsers,
    persistUsers,
    createUserToken: auth.createUserToken,
    sanitizeUser: auth.sanitizeUser,
    getAuthenticatedUser: auth.getAuthenticatedUser,
    normalizeRole: (role) => role || 'member',
  });
  const registerResponse = createResponse();

  await controller.register({
    body: { name: 'Test User', email: 'test@example.com', password: 'secure-password' },
  }, registerResponse);

  assert.equal(registerResponse.statusCode, 201);
  assert.equal(registerResponse.body.user.email, 'test@example.com');
  assert.equal(Object.hasOwn(registerResponse.body.user, 'passwordHash'), false);

  const loginResponse = createResponse();
  await controller.login({
    body: { email: 'TEST@example.com', password: 'secure-password' },
  }, loginResponse);

  assert.equal(loginResponse.statusCode, 200);
  const authenticatedUser = await auth.getAuthenticatedUser({
    headers: { authorization: `Bearer ${loginResponse.body.token}` },
  });
  assert.equal(authenticatedUser.email, 'test@example.com');
});

test('auth controller rejects duplicate user registration', async () => {
  const users = [{ email: 'existing@example.com' }];
  const controller = createAuthController({
    loadUsers: async () => users,
    persistUsers: async () => {},
    createUserToken: () => 'token',
    sanitizeUser: (user) => user,
    getAuthenticatedUser: async () => null,
    normalizeRole: (role) => role || 'member',
  });
  const response = createResponse();

  await controller.register({
    body: { name: 'Existing User', email: 'EXISTING@example.com', password: 'secure-password' },
  }, response);

  assert.equal(response.statusCode, 409);
  assert.equal(response.body.error, 'An account with this email already exists.');
});
