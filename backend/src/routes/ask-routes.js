import { Router } from 'express';

export const createAskRouter = (controller) => {
  const router = Router();
  router.post('/', controller);
  return router;
};
