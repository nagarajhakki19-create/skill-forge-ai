import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  cancelOrRemoveConnection,
  listAcceptedConnections,
  listConnectionRequests,
  respondToConnectionRequest,
  sendConnectionRequest,
} from '../services/connections.service.js';

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const idParamsSchema = z.object({ id: z.string().min(1) });

const requestBodySchema = z
  .object({
    receiverId: z.string().min(1),
    message: z.string().trim().max(400).optional(),
  })
  .strict();

export const connectionsRouter = Router();
connectionsRouter.use(requireAuth);

connectionsRouter.get('/', async (req, res, next) => {
  try {
    const connections = await listAcceptedConnections(req.user!.id);
    res.status(200).json({ success: true, data: { connections } });
  } catch (err) {
    next(err);
  }
});

connectionsRouter.get('/requests', async (req, res, next) => {
  try {
    const data = await listConnectionRequests(req.user!.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

connectionsRouter.post(
  '/request',
  requireCsrf,
  validateRequest({ body: requestBodySchema }),
  async (req, res, next) => {
    try {
      const connection = await sendConnectionRequest(
        req.user!.id,
        req.body.receiverId,
        req.body.message
      );
      res.status(201).json({
        success: true,
        message: 'Connection request sent',
        data: { connection },
      });
    } catch (err) {
      next(err);
    }
  }
);

connectionsRouter.patch(
  '/:id/accept',
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      const connection = await respondToConnectionRequest(
        req.user!.id,
        paramId(req.params.id),
        'ACCEPTED'
      );
      res.status(200).json({
        success: true,
        message: 'Connection request accepted. Messaging is now unlocked.',
        data: { connection },
      });
    } catch (err) {
      next(err);
    }
  }
);

connectionsRouter.patch(
  '/:id/decline',
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      const connection = await respondToConnectionRequest(
        req.user!.id,
        paramId(req.params.id),
        'DECLINED'
      );
      res.status(200).json({
        success: true,
        message: 'Connection request declined.',
        data: { connection },
      });
    } catch (err) {
      next(err);
    }
  }
);

connectionsRouter.delete(
  '/:id',
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await cancelOrRemoveConnection(req.user!.id, paramId(req.params.id));
      res.status(200).json({
        success: true,
        message: 'Connection updated.',
      });
    } catch (err) {
      next(err);
    }
  }
);
