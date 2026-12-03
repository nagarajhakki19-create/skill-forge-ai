import { Router } from 'express';
import { z } from 'zod';
import { ForbiddenError } from '../lib/errors.js';
import { optionalAuth, requireAuth, requireCsrf } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  addLearningGoal,
  addSkillToMyProfile,
  createAchievement,
  createPortfolioProject,
  deleteAchievement,
  deletePortfolioProject,
  getMyFullProfile,
  getScopedUserProfile,
  listMyAchievements,
  listMyLearningGoals,
  listMyProjects,
  listMySkills,
  removeLearningGoal,
  removeMySkill,
  updateAchievement,
  updateLearningGoal,
  updateMyProfile,
  updateMySkill,
  updatePortfolioProject,
} from '../services/profile.service.js';

function paramId(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const optionalHttpUrl = z
  .union([
    z.literal(''),
    z
      .string()
      .trim()
      .url('Must be a valid URL')
      .refine(
        (val) => val.startsWith('https://') || val.startsWith('http://'),
        'URL must start with http:// or https://'
      ),
  ])
  .optional()
  .nullable();

const idParamsSchema = z.object({ id: z.string().min(1) });

const updateProfileBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    college: z.string().trim().min(2, 'College is required').max(160),
    department: z.string().trim().min(2, 'Department is required').max(120),
    bio: z.string().trim().max(1000).optional().nullable(),
    interests: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
    profileVisibility: z.enum(['PUBLIC', 'CONNECTIONS_ONLY', 'PRIVATE']).optional(),
  })
  .strict();

const addSkillBodySchema = z
  .object({
    skillId: z.string().min(1, 'Skill selection is required'),
    proficiencyLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('INTERMEDIATE'),
    skillType: z.enum(['KNOWN', 'LEARNING']).default('KNOWN'),
  })
  .strict();

const updateSkillBodySchema = z
  .object({
    proficiencyLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
    skillType: z.enum(['KNOWN', 'LEARNING']).optional(),
  })
  .strict();

const addGoalBodySchema = z
  .object({
    skillId: z.string().min(1, 'Skill selection is required'),
    targetLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('INTERMEDIATE'),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

const updateGoalBodySchema = z
  .object({
    targetLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
    description: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

const createProjectBodySchema = z
  .object({
    title: z.string().trim().min(2, 'Project title is required').max(120),
    description: z.string().trim().min(5, 'Project description is required').max(1500),
    technologies: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
    projectUrl: optionalHttpUrl,
    repositoryUrl: optionalHttpUrl,
  })
  .strict();

const updateProjectBodySchema = createProjectBodySchema.partial().strict();

const createAchievementBodySchema = z
  .object({
    title: z.string().trim().min(2, 'Achievement title is required').max(140),
    description: z.string().trim().min(3, 'Description is required').max(1000),
    achievementType: z.enum([
      'HACKATHON',
      'CERTIFICATION',
      'COMPETITION',
      'PUBLICATION',
      'MILESTONE',
    ]),
    evidenceUrl: optionalHttpUrl,
  })
  .strict();

const updateAchievementBodySchema = createAchievementBodySchema.partial().strict();

export const profileRouter = Router();

profileRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const data = await getMyFullProfile(req.user!.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

profileRouter.put(
  '/me',
  requireAuth,
  requireCsrf,
  validateRequest({ body: updateProfileBodySchema }),
  async (req, res, next) => {
    try {
      const data = await updateMyProfile(req.user!.id, req.body);
      res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Skills
profileRouter.get('/me/skills', requireAuth, async (req, res, next) => {
  try {
    const skills = await listMySkills(req.user!.id);
    res.status(200).json({ success: true, data: { skills } });
  } catch (err) {
    next(err);
  }
});

profileRouter.post(
  '/me/skills',
  requireAuth,
  requireCsrf,
  validateRequest({ body: addSkillBodySchema }),
  async (req, res, next) => {
    try {
      const skill = await addSkillToMyProfile(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Skill added to profile',
        data: { skill },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.patch(
  '/me/skills/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: updateSkillBodySchema }),
  async (req, res, next) => {
    try {
      const skill = await updateMySkill(req.user!.id, paramId(req.params.id), req.body);
      res.status(200).json({
        success: true,
        message: 'Skill updated',
        data: { skill },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.delete(
  '/me/skills/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await removeMySkill(req.user!.id, paramId(req.params.id));
      res.status(200).json({ success: true, message: 'Skill removed from profile' });
    } catch (err) {
      next(err);
    }
  }
);

// Learning Goals
profileRouter.get('/me/learning-goals', requireAuth, async (req, res, next) => {
  try {
    const learningGoals = await listMyLearningGoals(req.user!.id);
    res.status(200).json({ success: true, data: { learningGoals } });
  } catch (err) {
    next(err);
  }
});

profileRouter.post(
  '/me/learning-goals',
  requireAuth,
  requireCsrf,
  validateRequest({ body: addGoalBodySchema }),
  async (req, res, next) => {
    try {
      const learningGoal = await addLearningGoal(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Learning goal added',
        data: { learningGoal },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.put(
  '/me/learning-goals/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: updateGoalBodySchema }),
  async (req, res, next) => {
    try {
      const learningGoal = await updateLearningGoal(
        req.user!.id,
        paramId(req.params.id),
        req.body
      );
      res.status(200).json({
        success: true,
        message: 'Learning goal updated',
        data: { learningGoal },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.delete(
  '/me/learning-goals/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await removeLearningGoal(req.user!.id, paramId(req.params.id));
      res.status(200).json({ success: true, message: 'Learning goal removed' });
    } catch (err) {
      next(err);
    }
  }
);

// Portfolio Projects
profileRouter.get('/me/projects', requireAuth, async (req, res, next) => {
  try {
    const projects = await listMyProjects(req.user!.id);
    res.status(200).json({ success: true, data: { projects } });
  } catch (err) {
    next(err);
  }
});

profileRouter.post(
  '/me/projects',
  requireAuth,
  requireCsrf,
  validateRequest({ body: createProjectBodySchema }),
  async (req, res, next) => {
    try {
      const project = await createPortfolioProject(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Portfolio project added',
        data: { project },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.put(
  '/me/projects/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: updateProjectBodySchema }),
  async (req, res, next) => {
    try {
      const project = await updatePortfolioProject(
        req.user!.id,
        paramId(req.params.id),
        req.body
      );
      res.status(200).json({
        success: true,
        message: 'Portfolio project updated',
        data: { project },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.delete(
  '/me/projects/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await deletePortfolioProject(req.user!.id, paramId(req.params.id));
      res.status(200).json({ success: true, message: 'Portfolio project deleted' });
    } catch (err) {
      next(err);
    }
  }
);

// Achievements
profileRouter.get('/me/achievements', requireAuth, async (req, res, next) => {
  try {
    const achievements = await listMyAchievements(req.user!.id);
    res.status(200).json({ success: true, data: { achievements } });
  } catch (err) {
    next(err);
  }
});

profileRouter.post(
  '/me/achievements',
  requireAuth,
  requireCsrf,
  validateRequest({ body: createAchievementBodySchema }),
  async (req, res, next) => {
    try {
      const achievement = await createAchievement(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Achievement added (Self-Reported)',
        data: { achievement },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.put(
  '/me/achievements/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: updateAchievementBodySchema }),
  async (req, res, next) => {
    try {
      const achievement = await updateAchievement(
        req.user!.id,
        paramId(req.params.id),
        req.body
      );
      res.status(200).json({
        success: true,
        message: 'Achievement updated',
        data: { achievement },
      });
    } catch (err) {
      next(err);
    }
  }
);

profileRouter.delete(
  '/me/achievements/:id',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      await deleteAchievement(req.user!.id, paramId(req.params.id));
      res.status(200).json({ success: true, message: 'Achievement deleted' });
    } catch (err) {
      next(err);
    }
  }
);

// Scoped User Profile Routes (/api/users/:id/profile)
export const usersProfileRouter = Router();

usersProfileRouter.get(
  '/:id/profile',
  optionalAuth,
  validateRequest({ params: idParamsSchema }),
  async (req, res, next) => {
    try {
      const data = await getScopedUserProfile(paramId(req.params.id), req.user);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

usersProfileRouter.put(
  '/:id/profile',
  requireAuth,
  requireCsrf,
  validateRequest({ params: idParamsSchema, body: updateProfileBodySchema }),
  async (req, res, next) => {
    try {
      if (paramId(req.params.id) !== req.user!.id) {
        throw new ForbiddenError('You can only edit your own profile');
      }
      const data = await updateMyProfile(req.user!.id, req.body);
      res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);
