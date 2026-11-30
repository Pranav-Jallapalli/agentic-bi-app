import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';

export const createAuthController = ({
  loadUsers,
  persistUsers,
  createUserToken,
  sanitizeUser,
  getAuthenticatedUser,
  normalizeRole,
}) => ({
  register: async (req, res) => {
    const { name, email, password, role } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'A valid name is required.' });
    }

    if (!email || typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }

    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const existingUsers = await loadUsers();
    if (existingUsers.some((user) => user.email.toLowerCase() === trimmedEmail)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const newUser = {
      id: randomUUID(),
      name: trimmedName,
      email: trimmedEmail,
      passwordHash: await bcrypt.hash(password, 10),
      role: normalizeRole(role),
      createdAt: new Date().toISOString(),
    };

    existingUsers.unshift(newUser);
    await persistUsers(existingUsers);

    return res.status(201).json({
      token: createUserToken(newUser),
      user: sanitizeUser(newUser),
    });
  },

  login: async (req, res) => {
    const { email, password } = req.body || {};

    if (!email || typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }

    if (!password || typeof password !== 'string' || !password.trim()) {
      return res.status(400).json({ error: 'A valid password is required.' });
    }

    const users = await loadUsers();
    const user = users.find((entry) => entry.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    return res.json({
      token: createUserToken(user),
      user: sanitizeUser(user),
    });
  },

  me: async (req, res) => {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    return res.json({ user: sanitizeUser(user) });
  },

  listUsers: async (_req, res) => {
    const users = await loadUsers();
    return res.json({ users: users.map((user) => sanitizeUser(user)) });
  },
});
