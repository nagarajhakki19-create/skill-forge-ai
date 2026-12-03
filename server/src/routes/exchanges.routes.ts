import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createSkillExchange,
  deleteSkillExchange,
  getSkillExchangeById,
  listExchangeOpportunities,
  listSkillExchanges,
  updateSkillExchangeStatus,
} from '../services/exchanges.service.js';

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const idParamsSchema = z.object({ id: z.string().min(1) });

const createExchangeSchema = z
  .object({
    recipientId: z.string().min(1),
    offeredSkillId: z.string().min(1),
    requestedSkillId: z.string().min(1),
    sessionFormat: z.enum(['ONLINE', 'IN_PERSON', 'ASYNC']).optional(),
    message: z.string().trim().max(500).optional(),
  })
  .strict();

const statusUpdateSchema = z
  .object({
    status: z.enum(['ACCEPTED', 'DECLINED', 'CANCELLED', 'COMPLETED']),
  })
  .strict();

export const exchangesRouter = Router();
exchangesRouter.use(requireAuth);

exchangesRouter.get('/', async (req, res, next) => {
  try {
    const exchanges = await listSkillExchanges(req.user!.id);
    res.status(200).json({ success: true, data: { exchanges } });
  } catch (err) {
    next(err);
  }
});

exchangesRouter.get('/opportunities', async (req, res, next) => {
  try {
    const data = await listExchangeOpportunities(req.user!.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

exchangesRouter.post(
  '/',
  requireCsrf,
  validateRequest({ body: createExchangeSchema }),
  async (req, res, next) => {
    try {
      const exchange = await createSkillExchange(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Skill exchange request sent',
        data: { exchange },
      });
    } catch (err) {
      next(err);
    }
  }
);

exchangesRouter.get(
  '/:id',
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      const exchange = await getSkillExchangeById(req.user!.id, paramId(req.params.id));
      res.status(200).json({ success: true, data: { exchange } });
    } catch (err) {
      next(err);
    }
  }
);

exchangesRouter.patch(
  '/:id/status',
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: statusUpdateSchema }),
  async (req, res, next) => {
    try {
      const exchange = await updateSkillExchangeStatus(
        req.user!.id,
        paramId(req.params.id),
        req.body.status
      );
      res.status(200).json({
        success: true,
        message: `Skill exchange marked ${exchange.status}`,
        data: { exchange },
      });
    } catch (err) {
      next(err);
    }
  }
);

exchangesRouter.delete(
  '/:id',
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await deleteSkillExchange(req.user!.id, paramId(req.params.id));
      res.status(200).json({ success: true, message: 'Skill exchange removed' });
    } catch (err) {
      next(err);
    }
  }
);
