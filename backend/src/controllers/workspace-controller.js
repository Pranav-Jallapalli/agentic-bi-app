import { randomUUID } from 'node:crypto';
import { normalizeRole, normalizeUserId } from '../middlewares/auth.js';

const omitGeneratedSql = (report) => Object.fromEntries(
  Object.entries(report).filter(([key]) => key !== 'sql'),
);

const filterByUserId = (items, userId) => {
  if (!userId) {
    return items;
  }

  const normalized = normalizeUserId(userId);
  return items.filter((item) => (item?.userId || 'demo-user') === normalized);
};

export const createWorkspaceController = ({
  loadSessions,
  loadReports,
  persistReports,
  loadWorkspaces,
  persistWorkspaces,
  getAuthenticatedUser,
}) => ({
  listSessions: async (req, res) => {
    const sessions = await loadSessions();
    const requestedUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const authUser = await getAuthenticatedUser(req);
    const resolvedUserId = authUser ? authUser.email.toLowerCase() : requestedUserId;
    const visibleSessions = sessions
      .filter((entry) => !resolvedUserId || (entry.userId || 'demo-user') === resolvedUserId)
      .slice()
      .reverse();

    return res.json({ sessions: visibleSessions });
  },

  listWorkspaces: async (req, res) => {
    const workspaces = await loadWorkspaces();
    const requestedUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const authUser = await getAuthenticatedUser(req);
    const effectiveUserId = authUser ? authUser.email.toLowerCase() : requestedUserId;
    const visibleWorkspaces = workspaces
      .filter((workspace) => {
        const workspaceUserId = workspace.userId || 'demo-user';
        return !effectiveUserId || workspaceUserId === effectiveUserId || Boolean(workspace.shared);
      })
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((workspace) => ({
        ...workspace,
        userId: workspace.userId || 'demo-user',
        reports: (workspace.reports || []).map(omitGeneratedSql),
        reportCount: Array.isArray(workspace.reports) ? workspace.reports.length : 0,
        shared: Boolean(workspace.shared),
      }));

    return res.json({ workspaces: visibleWorkspaces });
  },

  createWorkspace: async (req, res) => {
    const authUser = await getAuthenticatedUser(req);
    if (authUser && normalizeRole(authUser.role) === 'viewer') {
      return res.status(403).json({ error: 'Viewer role cannot create or modify workspaces.' });
    }

    const workspaces = await loadWorkspaces();
    const { name, userId, shared } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'A valid workspace name is required.' });
    }

    const resolvedUserId = authUser ? authUser.email.toLowerCase() : normalizeUserId(userId || 'demo-user');
    if (authUser && userId && normalizeUserId(userId) !== resolvedUserId) {
      return res.status(403).json({ error: 'This workspace cannot be created for another user.' });
    }

    const workspace = {
      id: randomUUID(),
      name: name.trim(),
      userId: resolvedUserId,
      shared: Boolean(shared),
      createdAt: new Date().toISOString(),
      reports: [],
    };

    workspaces.unshift(workspace);
    await persistWorkspaces(workspaces);
    return res.json({ workspace });
  },

  getWorkspace: async (req, res) => {
    const workspaces = await loadWorkspaces();
    const requestedUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const authUser = await getAuthenticatedUser(req);
    const effectiveUserId = authUser ? authUser.email.toLowerCase() : requestedUserId;
    const workspace = workspaces.find((item) => item.id === req.params.workspaceId);

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }

    if (effectiveUserId && (workspace.userId || 'demo-user') !== effectiveUserId && !workspace.shared) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }

    return res.json({
      workspace: {
        ...workspace,
        reports: (workspace.reports || []).map(omitGeneratedSql),
      },
    });
  },

  listWorkspaceReports: async (req, res) => {
    const workspaces = await loadWorkspaces();
    const requestedUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const authUser = await getAuthenticatedUser(req);
    const effectiveUserId = authUser ? authUser.email.toLowerCase() : requestedUserId;
    const workspace = workspaces.find((item) => item.id === req.params.workspaceId);

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }

    if (effectiveUserId && (workspace.userId || 'demo-user') !== effectiveUserId && !workspace.shared) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }

    return res.json({ reports: (workspace.reports || []).map(omitGeneratedSql) });
  },

  saveWorkspaceReport: async (req, res) => {
    const workspaces = await loadWorkspaces();
    const workspace = workspaces.find((item) => item.id === req.params.workspaceId);
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }

    const authUser = await getAuthenticatedUser(req);
    const requestedUserId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const workspaceUserId = workspace.userId || 'demo-user';
    const effectiveUserId = authUser
      ? authUser.email.toLowerCase()
      : normalizeUserId(requestedUserId || workspaceUserId);

    if (workspace.shared && !authUser && !requestedUserId) {
      return res.status(403).json({ error: 'Shared workspaces require a user context.' });
    }

    if (authUser && requestedUserId && normalizeUserId(requestedUserId) !== effectiveUserId) {
      return res.status(403).json({ error: 'This workspace is not available for the selected user.' });
    }

    if (!authUser && requestedUserId && requestedUserId !== workspaceUserId && !workspace.shared) {
      return res.status(403).json({ error: 'This workspace is not available for the selected user.' });
    }

    const { question, summary, topProduct, totalRevenue, insight, recommendation } = req.body || {};
    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'A valid report question is required.' });
    }

    const report = {
      id: randomUUID(),
      question: question.trim(),
      summary: summary || 'Saved report',
      topProduct: topProduct || null,
      totalRevenue: Number(totalRevenue) || 0,
      insight: insight || null,
      recommendation: recommendation || null,
      userId: effectiveUserId,
      createdAt: new Date().toISOString(),
    };

    workspace.reports = Array.isArray(workspace.reports) ? workspace.reports : [];
    workspace.reports.unshift(report);
    while (workspace.reports.length > 10) {
      workspace.reports.pop();
    }

    await persistWorkspaces(workspaces);
    return res.json({ report, workspaceId: workspace.id });
  },

  listReports: async (req, res) => {
    const reports = await loadReports();
    const requestedUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const authUser = await getAuthenticatedUser(req);
    const effectiveUserId = authUser ? authUser.email.toLowerCase() : requestedUserId;
    const visibleReports = filterByUserId(reports, effectiveUserId)
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(omitGeneratedSql);

    return res.json({ reports: visibleReports });
  },

  createReport: async (req, res) => {
    const reports = await loadReports();
    const { question, summary, topProduct, totalRevenue, insight, recommendation, userId } = req.body || {};
    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'A valid report question is required.' });
    }

    const authUser = await getAuthenticatedUser(req);
    const resolvedUserId = authUser ? authUser.email.toLowerCase() : normalizeUserId(userId || 'demo-user');
    if (authUser && userId && normalizeUserId(userId) !== resolvedUserId) {
      return res.status(403).json({ error: 'This report cannot be saved for another user.' });
    }

    const report = {
      id: randomUUID(),
      question: question.trim(),
      summary: summary || 'Saved report',
      topProduct: topProduct || null,
      totalRevenue: Number(totalRevenue) || 0,
      insight: insight || null,
      recommendation: recommendation || null,
      userId: resolvedUserId,
      createdAt: new Date().toISOString(),
    };

    reports.unshift(report);
    while (reports.length > 8) {
      reports.pop();
    }

    await persistReports(reports);
    return res.json({ report });
  },
});
