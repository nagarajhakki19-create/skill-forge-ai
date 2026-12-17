import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { listSessionEventsForStudent } from '../services/integrity.service.js';

export const studentRouter = Router();

studentRouter.get('/dashboard-access', optionalAuth, async (req, res, next) => {
  try {
    const regSessionId = req.get('x-registration-session-id');

    if (!req.user) {
      if (regSessionId) {
        const regSession = await prisma.registrationSession.findUnique({
          where: { id: regSessionId },
          select: { id: true, status: true },
        });
        if (regSession && regSession.status !== 'COMPLETED') {
          const isTabLocked = regSession.status === 'TAB_VIOLATION_LOCKED';
          res.status(403).json({
            success: false,
            allowed: false,
            locked: isTabLocked,
            redirectTo: '/register/assessment',
            error: isTabLocked
              ? 'Student Dashboard access is locked: opening another browser tab ended your mandatory assessment.'
              : 'Complete all mandatory domain assessments before accessing your dashboard.',
          });
          return;
        }
      }
      res.status(401).json({
        success: false,
        allowed: false,
        redirectTo: '/login',
        error: 'Authentication required',
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        registrationStatus: true,
        academicYear: true,
        profile: {
          select: { college: true, department: true, profileVisibility: true },
        },
        userSkills: {
          include: { skill: { select: { id: true, name: true, category: true } } },
        },
        learningGoals: {
          include: { skill: { select: { id: true, name: true, category: true } } },
        },
      },
    });

    if (!user) {
      res.status(401).json({
        success: false,
        allowed: false,
        redirectTo: '/login',
        error: 'Account not found',
      });
      return;
    }

    if (user.registrationStatus !== 'COMPLETED') {
      res.status(403).json({
        success: false,
        allowed: false,
        redirectTo: '/register/assessment',
        error: 'Mandatory domain assessments must be completed before accessing dashboard.',
      });
      return;
    }

    const lockedSession = await prisma.registrationSession.findFirst({
      where: {
        OR: [{ activatedUserId: user.id }, { email: user.email }],
        status: 'TAB_VIOLATION_LOCKED',
      },
      select: { id: true },
    });
    if (lockedSession) {
      res.status(403).json({
        success: false,
        allowed: false,
        locked: true,
        redirectTo: '/register/assessment',
        error: 'Student Dashboard access is locked due to a browser tab switch violation during assessment.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      allowed: true,
      student: {
        id: user.id,
        fullName: user.name,
        email: user.email,
        role: user.role,
        college: user.profile?.college ?? '',
        department: user.profile?.department ?? '',
        academicYear: user.academicYear ?? '',
        knownSkills: user.userSkills.filter((s) => s.skillType === 'KNOWN').map((s) => s.skill.name),
        learningGoals: user.learningGoals.map((g) => g.skill.name),
      },
    });
  } catch (err) {
    next(err);
  }
});

studentRouter.use(requireAuth, requireRole('STUDENT', 'ADMIN'));

studentRouter.get('/assessments', async (req, res, next) => {
  try {
    const sessions = await prisma.registrationSession.findMany({
      where: { activatedUserId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        assessments: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            domain: true,
            assessmentType: true,
            questionCount: true,
            status: true,
            score: true,
            maxScore: true,
            percentage: true,
            submittedAt: true,
          },
        },
      },
    });

    const assessments = sessions.flatMap((s) =>
      s.assessments.map((a) => ({
        ...a,
        sessionId: s.id,
        cameraStatus: s.cameraStatus,
        submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
      }))
    );

    res.status(200).json({
      success: true,
      data: { assessments },
    });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/assessments/:sessionId/events', async (req, res, next) => {
  try {
    const rawId = req.params.sessionId;
    const sessionId = Array.isArray(rawId) ? rawId[0] : rawId;
    const events = await listSessionEventsForStudent({
      assessmentSessionId: sessionId,
      requesterUserId: req.user!.id,
      requesterRole: req.user!.role,
    });
    res.status(200).json({
      success: true,
      data: { events },
    });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/overview', async (req, res, next) => {
  try {
    const skillCount = await prisma.userSkill.count({
      where: { userId: req.user!.id },
    });

    res.status(200).json({
      success: true,
      data: {
        userId: req.user!.id,
        role: req.user!.role,
        skillCount,
      },
    });
  } catch (err) {
    next(err);
  }
});
