import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { authController } from '../controllers/authController.js';
import { employeeController } from '../controllers/employeeController.js';
import { settingsController } from '../controllers/settingsController.js';
import { activityController } from '../controllers/activityController.js';
import { aiController } from '../controllers/aiController.js';
import { isDatabaseReady } from '../config/db.js';

export function createApiRouter({ config, limiters, aiService }) {
  const router = Router();
  const auth = requireAuth(config);
  const authC = authController(config);
  const aiC = aiController(aiService);

  // ---- health (no secrets or internals) ----
  router.get('/health', (req, res) => res.json({ status: 'ok' }));
  router.get('/health/ready', (req, res) => {
    const ready = isDatabaseReady();
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable', database: ready ? 'connected' : 'disconnected' });
  });

  // ---- authentication ----
  router.post('/auth/register', limiters.register, authC.register);
  router.post('/auth/login', limiters.login, authC.login);
  router.post('/auth/logout', authC.logout);
  router.get('/auth/me', auth, authC.me);

  // ---- everything below requires a valid session; data is organization-scoped ----
  router.get('/employees', auth, employeeController.list);
  router.post('/employees', auth, employeeController.create);
  router.get('/employees/:employeeId', auth, employeeController.get);
  router.put('/employees/:employeeId', auth, employeeController.update);
  router.delete('/employees/:employeeId', auth, employeeController.remove);
  router.get('/employees/:employeeId/evaluations', auth, employeeController.evaluations);
  router.post('/employees/:employeeId/evaluations', auth, employeeController.addEvaluation);

  router.get('/settings', auth, settingsController.get);
  router.put('/settings', auth, settingsController.update);

  router.get('/activities', auth, activityController.list);
  router.get('/notifications/read-state', auth, activityController.readState);
  router.post('/notifications/read-all', auth, activityController.markAllRead);

  router.get('/ai/status', auth, aiC.status);
  router.post('/ai/feedback', auth, limiters.ai, aiC.feedback);

  return router;
}
