import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { registerRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createOrGetConversation,
  getConversationMessages,
  listConversations,
  markConversationRead,
  sendMessageToConversation,
} from '../services/messaging.service.js';

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const idParamsSchema = z.object({ id: z.string().min(1) });

const createConversationSchema = z
  .object({
    recipientId: z.string().min(1),
  })
  .strict();

const messagesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .strict();

const sendMessageSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, 'Message cannot be empty')
      .max(2000, 'Message cannot exceed 2000 characters'),
  })
  .strict();

export const conversationsRouter = Router();
conversationsRouter.use(requireAuth);

conversationsRouter.get('/', async (req, res, next) => {
  try {
    const conversations = await listConversations(req.user!.id);
    const totalUnread = conversations.reduce((acc, c) => acc + c.unreadCount, 0);
    res.status(200).json({
      success: true,
      data: { conversations, totalUnread },
    });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post(
  '/',
  requireCsrf,
  validateRequest({ body: createConversationSchema }),
  async (req, res, next) => {
    try {
      const conversation = await createOrGetConversation(req.user!.id, req.body.recipientId);
      res.status(201).json({
        success: true,
        data: { conversation },
      });
    } catch (err) {
      next(err);
    }
  }
);

conversationsRouter.get(
  '/:id/messages',
  validateRequest({ params: idParamsSchema, query: messagesQuerySchema }),
  async (req, res, next) => {
    try {
      const { limit } = res.locals.validatedQuery as z.infer<typeof messagesQuerySchema>;
      const data = await getConversationMessages(req.user!.id, paramId(req.params.id), limit);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

conversationsRouter.post(
  '/:id/messages',
  registerRateLimiter,
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: sendMessageSchema }),
  async (req, res, next) => {
    try {
      const message = await sendMessageToConversation(
        req.user!.id,
        paramStr(req.params.id),
        req.body.body
      );
      res.status(201).json({
        success: true,
        data: { message },
      });
    } catch (err) {
      next(err);
    }
  }
);

conversationsRouter.patch(
  '/:id/read',
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await markConversationRead(req.user!.id, paramId(req.params.id));
      res.status(200).json({
        success: true,
        message: 'Conversation marked as read',
      });
    } catch (err) {
      next(err);
    }
  }
);

function paramStr(raw: string | string[]): string {
  return paramId(raw);
}
