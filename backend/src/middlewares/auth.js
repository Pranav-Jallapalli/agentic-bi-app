import jwt from 'jsonwebtoken';

const allowedRoles = new Set(['admin', 'analyst', 'viewer', 'member']);

export const normalizeUserId = (value) => {
  if (typeof value !== 'string') {
    return 'demo-user';
  }

  const trimmed = value.trim();
  return trimmed || 'demo-user';
};

export const normalizeRole = (value) => {
  if (typeof value !== 'string') {
    return 'member';
  }

  const role = value.trim().toLowerCase();
  return allowedRoles.has(role) ? role : 'member';
};

export const createAuthMiddleware = ({ loadUsers, jwtSecret }) => {
  const createUserToken = (user) => jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role || 'member',
    },
    jwtSecret,
    { expiresIn: '7d' },
  );

  const sanitizeUser = (user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: normalizeRole(user.role),
    createdAt: user.createdAt,
  });

  const getAuthenticatedUser = async (req) => {
    const users = await loadUsers();
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return null;
    }

    try {
      const payload = jwt.verify(token, jwtSecret);
      return users.find((user) => (
        user.id === payload.sub
        || user.email.toLowerCase() === (payload.email || '').toLowerCase()
      )) || null;
    } catch (_error) {
      return null;
    }
  };

  const requireRole = (...roles) => async (req, res, next) => {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!roles.length || roles.includes(normalizeRole(user.role))) {
      req.authUser = user;
      return next();
    }

    return res.status(403).json({ error: 'You do not have permission to perform this action.' });
  };

  const resolveRequestUserId = async (req, explicitUserId) => {
    const authenticatedUser = await getAuthenticatedUser(req);

    if (authenticatedUser) {
      const authenticatedEmail = normalizeUserId(authenticatedUser.email);
      if (explicitUserId && normalizeUserId(explicitUserId) !== authenticatedEmail) {
        return { userId: authenticatedEmail, mismatch: true };
      }

      return { userId: authenticatedEmail, mismatch: false };
    }

    return { userId: normalizeUserId(explicitUserId || 'demo-user'), mismatch: false };
  };

  return {
    createUserToken,
    sanitizeUser,
    getAuthenticatedUser,
    requireRole,
    resolveRequestUserId,
  };
};
