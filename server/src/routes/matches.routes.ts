import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { registerRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import { matchingService } from '../services/matching/matching.service.js';
import type { MatchCategory, ProficiencyLevel } from '../services/matching/types.js';

export const matchesRouter = Router();

matchesRouter.use(requireAuth);

const matchCategoryEnum = z.enum([
  'SKILL_LEARNING',
  'SKILL_EXCHANGE',
  'PROJECT_COLLABORATION',
  'MENTOR',
  'SIMILAR_INTEREST',
]);

const listMatchesQuerySchema = z
  .object({
    category: matchCategoryEnum.optional(),
    search: z.string().trim().max(80).optional(),
    college: z.string().trim().max(120).optional(),
    skillCategory: z.string().trim().max(80).optional(),
    proficiency: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
    minScore: z.coerce.number().int().min(0).max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

const preferencesBodySchema = z
  .object({
    isDiscoverable: z.boolean().optional(),
    preferredCategories: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    openToMentoring: z.boolean().optional(),
    mentoringTopics: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    preferredColleges: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
    minMatchScore: z.coerce.number().int().min(0).max(100).optional(),
    profileVisibility: z.enum(['PUBLIC', 'CONNECTIONS_ONLY', 'PRIVATE']).optional(),
    interests: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
  })
  .strict();

const feedbackBodySchema = z
  .object({
    targetUserId: z.string().min(1),
    matchCategory: matchCategoryEnum,
    helpful: z.boolean(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    reason: z.string().trim().max(400).optional(),
  })
  .strict();

const interactionBodySchema = z
  .object({
    targetUserId: z.string().min(1),
    status: z.enum(['VIEWED', 'SAVED', 'REQUESTED', 'DISMISSED', 'BLOCKED']),
    matchCategory: z.union([matchCategoryEnum, z.literal('ALL')]).optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

const userIdParamsSchema = z.object({
  userId: z.string().min(1),
});

function extractListOptions(query: z.infer<typeof listMatchesQuerySchema>) {
  return {
    category: query.category as MatchCategory | undefined,
    search: query.search,
    college: query.college,
    skillCategory: query.skillCategory,
    proficiency: query.proficiency as ProficiencyLevel | undefined,
    minScore: query.minScore,
    page: query.page,
    limit: query.limit,
  };
}

matchesRouter.get(
  '/',
  validateRequest({ query: listMatchesQuerySchema }),
  async (req, res, next) => {
    try {
      const q = res.locals.validatedQuery as z.infer<typeof listMatchesQuerySchema>;
      const data = await matchingService.getMatchesForUser(req.user!.id, extractListOptions(q));
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.get(
  '/skills',
  validateRequest({ query: listMatchesQuerySchema }),
  async (req, res, next) => {
    try {
      const q = res.locals.validatedQuery as z.infer<typeof listMatchesQuerySchema>;
      const base = await matchingService.getMatchesForUser(req.user!.id, {
        ...extractListOptions(q),
        page: 1,
        limit: 100,
      });

      const skillMatches = base.matches.filter(
        (m) =>
          m.categories.includes('SKILL_LEARNING') ||
          m.categories.includes('SKILL_EXCHANGE') ||
          m.iCanTeach.length > 0 ||
          m.canTeachMe.length > 0
      );

      const start = (q.page - 1) * q.limit;
      const paginated = skillMatches.slice(start, start + q.limit);

      res.status(200).json({
        success: true,
        data: {
          matches: paginated,
          groups: {
            canTeachMe: paginated.filter((m) => m.canTeachMe.length > 0),
            iCanTeach: paginated.filter((m) => m.iCanTeach.length > 0),
            reciprocal: paginated.filter((m) => m.isReciprocal),
          },
          pagination: {
            page: q.page,
            limit: q.limit,
            total: skillMatches.length,
            totalPages: Math.max(1, Math.ceil(skillMatches.length / q.limit)),
          },
          meta: base.meta,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.get(
  '/projects',
  validateRequest({ query: listMatchesQuerySchema }),
  async (req, res, next) => {
    try {
      const q = res.locals.validatedQuery as z.infer<typeof listMatchesQuerySchema>;
      const data = await matchingService.getMatchesForUser(req.user!.id, {
        ...extractListOptions(q),
        category: 'PROJECT_COLLABORATION',
      });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.get(
  '/mentors',
  validateRequest({ query: listMatchesQuerySchema }),
  async (req, res, next) => {
    try {
      const q = res.locals.validatedQuery as z.infer<typeof listMatchesQuerySchema>;
      const data = await matchingService.getMatchesForUser(req.user!.id, {
        ...extractListOptions(q),
        category: 'MENTOR',
      });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.get('/preferences', async (req, res, next) => {
  try {
    const preferences = await matchingService.getPreferences(req.user!.id);
    res.status(200).json({ success: true, data: { preferences } });
  } catch (err) {
    next(err);
  }
});

matchesRouter.put(
  '/preferences',
  requireCsrf,
  validateRequest({ body: preferencesBodySchema }),
  async (req, res, next) => {
    try {
      const preferences = await matchingService.updatePreferences(req.user!.id, req.body);
      res.status(200).json({
        success: true,
        message: 'Match preferences saved',
        data: { preferences },
      });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.post(
  '/feedback',
  registerRateLimiter,
  requireCsrf,
  validateRequest({ body: feedbackBodySchema }),
  async (req, res, next) => {
    try {
      const feedback = await matchingService.submitFeedback(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Match feedback recorded',
        data: { feedback },
      });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.post(
  '/interactions',
  registerRateLimiter,
  requireCsrf,
  validateRequest({ body: interactionBodySchema }),
  async (req, res, next) => {
    try {
      const interaction = await matchingService.recordInteraction(req.user!.id, req.body);
      res.status(200).json({
        success: true,
        message: `Match interaction recorded (${interaction.status})`,
        data: { interaction },
      });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.get('/domain-recommendations', async (req, res, next) => {
  try {
    const rawDomain = req.query.domain;
    const domain =
      typeof rawDomain === 'string' && rawDomain.trim().length > 0
        ? rawDomain.trim()
        : undefined;
    const data = await matchingService.getDomainRecommendationsForUser(req.user!.id, domain);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get(
  '/:userId',
  validateRequest({ params: userIdParamsSchema }),
  async (req, res, next) => {
    try {
      const targetUserId = Array.isArray(req.params.userId)
        ? req.params.userId[0]
        : req.params.userId;
      const match = await matchingService.getMatchDetailForTarget(req.user!.id, targetUserId);
      res.status(200).json({ success: true, data: { match } });
    } catch (err) {
      next(err);
    }
  }
);
