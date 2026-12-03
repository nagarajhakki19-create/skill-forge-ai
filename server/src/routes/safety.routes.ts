import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { registerRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  blockUser,
  createSafetyReport,
  listMyBlockedUsers,
  listMyReports,
  unblockUser,
} from '../services/safety.service.js';

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const idParamsSchema = z.object({ id: z.string().min(1) });

const blockBodySchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
  })
  .strict()
  .optional();

const reportBodySchema = z
  .object({
    reportedUserId: z.string().min(1).optional(),
    conversationId: z.string().min(1).optional(),
    messageId: z.string().min(1).optional(),
    reason: z.string().trim().min(3, 'Reason is required').max(120),
    details: z.string().trim().max(1000).optional(),
  })
  .strict();

export const safetyUsersRouter = Router();

safetyUsersRouter.get('/me/blocks', requireAuth, async (req, res, next) => {
  try {
    const blocks = await listMyBlockedUsers(req.user!.id);
    res.status(200).json({ success: true, data: { blocks } });
  } catch (err) {
    next(err);
  }
});

safetyUsersRouter.post(
  '/:id/block',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: blockBodySchema }),
  async (req, res, next) => {
    try {
      const block = await blockUser(
        req.user!.id,
        paramId(req.params.id),
        req.body?.reason
      );
      res.status(201).json({
        success: true,
        message: 'User blocked. Messaging and discovery interactions are disabled.',
        data: { block },
      });
    } catch (err) {
      next(err);
    }
  }
);

safetyUsersRouter.delete(
  '/:id/block',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await unblockUser(req.user!.id, paramId(req.params.id));
      res.status(200).json({
        success: true,
        message: 'User unblocked.',
      });
    } catch (err) {
      next(err);
    }
  }
);

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get('/me', async (req, res, next) => {
  try {
    const reports = await listMyReports(req.user!.id);
    res.status(200).json({ success: true, data: { reports } });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post(
  '/',
  registerRateLimiter,
  requireCsrf,
  validateRequest({ body: reportBodySchema }),
  async (req, res, next) => {
    try {
      const report = await createSafetyReport(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Report submitted for safety review.',
        data: { report },
      });
    } catch (err) {
      next(err);
    }
  }
);
