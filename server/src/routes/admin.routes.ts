import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { updateUserRoleByAdmin } from '../services/auth.service.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const [totalUsers, totalStudents, totalAdmins, totalSkills, activeSessions] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: 'STUDENT' } }),
        prisma.user.count({ where: { role: 'ADMIN' } }),
        prisma.skill.count(),
        prisma.session.count({
          where: {
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
        }),
      ]);

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalStudents,
        totalAdmins,
        totalSkills,
        activeSessions,
      },
    });
  } catch (err) {
    next(err);
  }
});

const roleParamsSchema = z.object({
  id: z.string().min(1),
});

const roleBodySchema = z
  .object({
    role: z.enum(['STUDENT', 'ADMIN']),
  })
  .strict();

adminRouter.patch(
  '/users/:id/role',
  requireCsrf,
  validateRequest({ params: roleParamsSchema, body: roleBodySchema }),
  async (req, res, next) => {
    try {
      const targetUserId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const updatedUser = await updateUserRoleByAdmin(
        targetUserId,
        req.body.role,
        req.user!.id
      );

      res.status(200).json({
        success: true,
        message: 'User role updated successfully',
        data: { user: updatedUser },
      });
    } catch (err) {
      next(err);
    }
  }
);
