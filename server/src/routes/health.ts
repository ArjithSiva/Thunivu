import { Router } from 'express';
import type { ServiceRegistry } from '../services/index.js';

export function createHealthRouter(registry: ServiceRegistry): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const health = await registry.getHealth();
      res.status(health.status === 'ok' ? 200 : 503).json(health);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
