import { Router } from 'express';

export const createKnowledgeRouter = (controller) => {
  const router = Router();

  router.get('/documents', controller.listDocuments);
  router.post('/documents', controller.createDocument);
  router.post('/search', controller.searchDocuments);

  return router;
};

export const createMlRouter = (controller) => {
  const router = Router();

  router.get('/analyze', controller.analyzeDefault);
  router.post('/analyze', controller.analyze);

  return router;
};
