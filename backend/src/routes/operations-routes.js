import { Router } from 'express';

export const createOperationsRouter = (controller) => {
  const router = Router();

  router.get('/health', controller.health);
  router.get('/metrics', controller.metrics);
  router.get('/forecast', controller.forecast);

  return router;
};
