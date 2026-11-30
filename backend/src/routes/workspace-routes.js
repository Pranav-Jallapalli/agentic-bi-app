import { Router } from 'express';

export const createWorkspaceRouter = (controller) => {
  const router = Router();

  router.get('/sessions', controller.listSessions);
  router.get('/workspaces', controller.listWorkspaces);
  router.post('/workspaces', controller.createWorkspace);
  router.get('/workspaces/:workspaceId/reports', controller.listWorkspaceReports);
  router.post('/workspaces/:workspaceId/reports', controller.saveWorkspaceReport);
  router.get('/workspaces/:workspaceId', controller.getWorkspace);
  router.get('/reports', controller.listReports);
  router.post('/reports', controller.createReport);

  return router;
};
