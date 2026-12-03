import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  addMentorshipGoal,
  createMentorshipRequest,
  listAvailableMentors,
  listMentorshipGoals,
  listMentorshipsForUser,
  updateMentorshipGoal,
  updateMentorshipStatus,
} from '../services/mentorship.service.js';

function paramStr(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const idParamsSchema = z.object({ id: z.string().min(1) });
const goalParamsSchema = z.object({ id: z.string().min(1), goalId: z.string().min(1) });

const createRequestSchema = z
  .object({
    mentorId: z.string().min(1),
    topic: z.string().trim().min(2, 'Topic is required').max(140),
    learningSummary: z
      .string()
      .trim()
      .min(5, 'Please explain what guidance you are looking for')
      .max(1000),
    preferredMethod: z.enum(['ONLINE_CALL', 'ASYNC_REVIEW', 'IN_PERSON']).optional(),
    availability: z.string().trim().max(200).optional(),
    initialGoalTitle: z.string().trim().max(140).optional(),
  })
  .strict();

const updateStatusSchema = z
  .object({
    status: z.enum(['ACCEPTED', 'DECLINED', 'ACTIVE', 'COMPLETED', 'CANCELLED']),
    mentorFeedback: z.string().trim().max(1000).optional(),
    availability: z.string().trim().max(200).optional(),
  })
  .strict();

const addGoalSchema = z
  .object({
    title: z.string().trim().min(2, 'Goal title is required').max(160),
    description: z.string().trim().max(600).optional(),
    progressNote: z.string().trim().max(600).optional(),
  })
  .strict();

const updateGoalSchema = z
  .object({
    status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED']).optional(),
    progressNote: z.string().trim().max(600).optional(),
  })
  .strict();

export const mentorshipRouter = Router();
mentorshipRouter.use(requireAuth);

mentorshipRouter.get('/mentors', async (req, res, next) => {
  try {
    const mentors = await listAvailableMentors(req.user!.id);
    res.status(200).json({ success: true, data: { mentors } });
  } catch (err) {
    next(err);
  }
});

mentorshipRouter.get('/', async (req, res, next) => {
  try {
    const mentorships = await listMentorshipsForUser(req.user!.id);
    res.status(200).json({ success: true, data: { mentorships } });
  } catch (err) {
    next(err);
  }
});

mentorshipRouter.get('/requests', async (req, res, next) => {
  try {
    const all = await listMentorshipsForUser(req.user!.id);
    res.status(200).json({
      success: true,
      data: {
        received: all.filter((m) => m.myRole === 'MENTOR' && m.status === 'PENDING'),
        sent: all.filter((m) => m.myRole === 'MENTEE' && m.status === 'PENDING'),
        active: all.filter((m) => ['ACCEPTED', 'ACTIVE'].includes(m.status)),
        completed: all.filter((m) => m.status === 'COMPLETED'),
        declined: all.filter((m) => ['DECLINED', 'CANCELLED'].includes(m.status)),
      },
    });
  } catch (err) {
    next(err);
  }
});

mentorshipRouter.post(
  '/requests',
  requireCsrf,
  validateRequest({ body: createRequestSchema }),
  async (req, res, next) => {
    try {
      const mentorship = await createMentorshipRequest(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Mentorship request sent',
        data: { mentorship },
      });
    } catch (err) {
      next(err);
    }
  }
);

mentorshipRouter.patch(
  '/:id/status',
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: updateStatusSchema }),
  async (req, res, next) => {
    try {
      const mentorship = await updateMentorshipStatus(
        req.user!.id,
        paramStr(req.params.id),
        req.body
      );
      res.status(200).json({
        success: true,
        message: `Mentorship updated (${mentorship.status})`,
        data: { mentorship },
      });
    } catch (err) {
      next(err);
    }
  }
);

mentorshipRouter.get(
  '/:id/goals',
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      const goals = await listMentorshipGoals(req.user!.id, paramStr(req.params.id));
      res.status(200).json({ success: true, data: { goals } });
    } catch (err) {
      next(err);
    }
  }
);

mentorshipRouter.post(
  '/:id/goals',
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: addGoalSchema }),
  async (req, res, next) => {
    try {
      const goal = await addMentorshipGoal(req.user!.id, paramStr(req.params.id), req.body);
      res.status(201).json({
        success: true,
        message: 'Mentorship goal added',
        data: { goal },
      });
    } catch (err) {
      next(err);
    }
  }
);

mentorshipRouter.patch(
  '/:id/goals/:goalId',
  requireCsrf,
  validateRequest({ params: goalParamsSchema, body: updateGoalSchema }),
  async (req, res, next) => {
    try {
      const goal = await updateMentorshipGoal(
        req.user!.id,
        paramStr(req.params.id),
        paramStr(req.params.goalId),
        req.body
      );
      res.status(200).json({
        success: true,
        message: 'Mentorship goal updated',
        data: { goal },
      });
    } catch (err) {
      next(err);
    }
  }
);
