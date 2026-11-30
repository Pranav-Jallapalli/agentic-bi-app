import { Router } from 'express';

export const createAuthRouter = (controller) => {
  const router = Router();

  router.post('/register', controller.register);
  router.post('/login', controller.login);
  router.get('/me', controller.me);

  return router;
};
