import { Router } from 'express';
import { z } from 'zod';
import { ConflictError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';

export const skillsRouter = Router();

const listSkillsQuerySchema = z
  .object({
    category: z.string().trim().min(1).max(80).optional(),
    search: z.string().trim().min(1).max(80).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

const createSkillBodySchema = z
  .object({
    name: z.string().trim().min(2, 'Skill name must be at least 2 characters').max(80),
    category: z.string().trim().min(2, 'Category is required').max(80),
    description: z.string().trim().max(300).optional(),
  })
  .strict();

skillsRouter.get(
  '/',
  validateRequest({ query: listSkillsQuerySchema }),
  async (_req, res, next) => {
    try {
      const { category, search, limit } = res.locals.validatedQuery as z.infer<
        typeof listSkillsQuerySchema
      >;

      const skills = await prisma.skill.findMany({
        where: {
          ...(category ? { category } : {}),
          ...(search ? { name: { contains: search } } : {}),
        },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
        take: limit,
        select: {
          id: true,
          name: true,
          category: true,
          description: true,
          createdAt: true,
        },
      });

      res.status(200).json({
        success: true,
        data: {
          skills,
          total: skills.length,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

skillsRouter.get('/categories', async (_req, res, next) => {
  try {
    const grouped = await prisma.skill.groupBy({
      by: ['category'],
      _count: {
        id: true,
      },
      orderBy: {
        category: 'asc',
      },
    });

    const categories = grouped.map((item) => ({
      name: item.category,
      skillCount: item._count.id,
    }));

    res.status(200).json({
      success: true,
      data: {
        categories,
        total: categories.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Only authorized administrators can add global skill catalog entries
skillsRouter.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  requireCsrf,
  validateRequest({ body: createSkillBodySchema }),
  async (req, res, next) => {
    try {
      const existing = await prisma.skill.findFirst({
        where: { name: req.body.name },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictError('A skill with this name already exists in the catalogue');
      }

      const skill = await prisma.skill.create({
        data: {
          name: req.body.name,
          category: req.body.category,
          description: req.body.description ?? null,
        },
        select: {
          id: true,
          name: true,
          category: true,
          description: true,
          createdAt: true,
        },
      });

      res.status(201).json({
        success: true,
        message: 'Skill added to global catalogue',
        data: { skill },
      });
    } catch (err) {
      next(err);
    }
  }
);
