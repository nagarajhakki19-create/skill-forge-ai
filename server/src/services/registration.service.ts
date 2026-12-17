import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  generateCsrfToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
} from '../lib/security.js';
import {
  type BankQuestion,
  sanitizeQuestionsForClient,
  selectQuestionsForDomain,
} from '../data/questionBank.js';
import { recordIntegrityEvent } from './integrity.service.js';

export type RegistrationStatus =
  | 'DRAFT'
  | 'ASSESSMENT_PENDING'
  | 'ASSESSMENT_IN_PROGRESS'
  | 'ASSESSMENT_COMPLETED'
  | 'TAB_VIOLATION_LOCKED'
  | 'COMPLETED';

export type CameraStatus =
  | 'PENDING'
  | 'GRANTED'
  | 'DENIED_ALTERNATIVE'
  | 'UNAVAILABLE_ALTERNATIVE';

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function parseQuestions(raw: string): BankQuestion[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BankQuestion[]) : [];
  } catch {
    return [];
  }
}

function parseAnswers(raw: string): Record<string, number> {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isInteger(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function formatSessionBundle(
  session: {
    id: string;
    fullName: string;
    email: string;
    college: string;
    department: string;
    academicYear: string;
    knownSkills: string;
    learningGoals: string;
    questionCount: number;
    status: string;
    cameraRequired: boolean;
    cameraStatus: string;
  },
  assessments: Array<{
    id: string;
    sessionId: string;
    domain: string;
    assessmentType: string;
    questionCount: number;
    status: string;
    score: number | null;
    maxScore: number;
    percentage: number | null;
    submittedAt: Date | null;
    answersJson: string;
    questionsJson: string;
  }>
) {
  return {
    session: {
      id: session.id,
      fullName: session.fullName,
      email: session.email,
      college: session.college,
      department: session.department,
      academicYear: session.academicYear,
      knownSkills: parseStringArray(session.knownSkills),
      learningGoals: parseStringArray(session.learningGoals),
      questionCount: session.questionCount,
      status: session.status as RegistrationStatus,
      cameraRequired: session.cameraRequired,
      cameraStatus: session.cameraStatus as CameraStatus,
    },
    assessments: assessments.map((a) => ({
      id: a.id,
      sessionId: a.sessionId,
      domain: a.domain,
      assessmentType: a.assessmentType as 'KNOWN_SKILL' | 'LEARNING_GOAL_BASELINE',
      questionCount: a.questionCount,
      status: a.status as 'PENDING' | 'IN_PROGRESS' | 'SUBMITTED',
      score: a.score,
      maxScore: a.maxScore,
      percentage: a.percentage,
      submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
      answers: parseAnswers(a.answersJson),
      questions: sanitizeQuestionsForClient(parseQuestions(a.questionsJson)),
    })),
  };
}

export async function createRegistrationSession(input: {
  fullName: string;
  email: string;
  password: string;
  college: string;
  department: string;
  academicYear: string;
  knownSkills: string[];
  learningGoals: string[];
  questionCount?: number;
  termsAccepted: boolean;
}) {
  if (!input.termsAccepted) {
    throw new BadRequestError('You must accept the terms and academic integrity policy');
  }

  const email = input.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) {
    throw new ConflictError('An account with this email already exists');
  }

  const knownSkills = Array.from(new Set(input.knownSkills.map((s) => s.trim()).filter(Boolean)));
  const learningGoals = Array.from(
    new Set(input.learningGoals.map((s) => s.trim()).filter(Boolean))
  );

  if (knownSkills.length === 0 && learningGoals.length === 0) {
    throw new BadRequestError('Select at least one known skill or learning goal');
  }

  const questionCount = Math.max(5, Math.min(10, Number(input.questionCount ?? 10)));
  const passwordHash = await hashPassword(input.password);

  const assessmentSpecs: Array<{
    domain: string;
    assessmentType: 'KNOWN_SKILL' | 'LEARNING_GOAL_BASELINE';
  }> = [
    ...knownSkills.map((domain) => ({ domain, assessmentType: 'KNOWN_SKILL' as const })),
    ...learningGoals.map((domain) => ({
      domain,
      assessmentType: 'LEARNING_GOAL_BASELINE' as const,
    })),
  ];

  const created = await prisma.$transaction(async (tx) => {
    const session = await tx.registrationSession.create({
      data: {
        fullName: input.fullName.trim(),
        email,
        passwordHash,
        college: input.college.trim(),
        department: input.department.trim(),
        academicYear: input.academicYear.trim(),
        knownSkills: JSON.stringify(knownSkills),
        learningGoals: JSON.stringify(learningGoals),
        questionCount,
        status: 'ASSESSMENT_PENDING',
        cameraRequired: true,
        cameraStatus: 'PENDING',
        termsAccepted: true,
      },
    });

    const assessments = [];
    for (const spec of assessmentSpecs) {
      const questions = selectQuestionsForDomain(spec.domain, questionCount, spec.assessmentType);
      const assessment = await tx.registrationAssessment.create({
        data: {
          sessionId: session.id,
          domain: spec.domain,
          assessmentType: spec.assessmentType,
          questionCount: questions.length,
          status: 'PENDING',
          questionsJson: JSON.stringify(questions),
          answersJson: '{}',
          maxScore: questions.length,
        },
      });
      assessments.push(assessment);
    }

    return { session, assessments };
  });

  return formatSessionBundle(created.session, created.assessments);
}

export async function getRegistrationSessionBundle(sessionId: string) {
  const session = await prisma.registrationSession.findUnique({
    where: { id: sessionId },
    include: {
      assessments: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!session) {
    throw new NotFoundError('Registration session not found');
  }
  return formatSessionBundle(session, session.assessments);
}

export async function updateCameraStatus(
  sessionId: string,
  cameraStatus: 'GRANTED' | 'DENIED_ALTERNATIVE' | 'UNAVAILABLE_ALTERNATIVE'
) {
  const session = await prisma.registrationSession.findUnique({
    where: { id: sessionId },
    select: { id: true, status: true },
  });
  if (!session) {
    throw new NotFoundError('Registration session not found');
  }

  const updated = await prisma.registrationSession.update({
    where: { id: sessionId },
    data: { cameraStatus },
    select: { cameraStatus: true },
  });

  await recordIntegrityEvent({
    assessmentSessionId: sessionId,
    eventType: 'CAMERA_PERMISSION',
    description: `Camera presence check set to ${cameraStatus}.`,
    metadata: { cameraStatus },
    serverTrusted: true,
  });

  return { ok: true, cameraStatus: updated.cameraStatus as CameraStatus };
}

export async function saveAssessmentProgress(
  sessionId: string,
  assessmentId: string,
  answers: Record<string, number>
) {
  const assessment = await prisma.registrationAssessment.findFirst({
    where: { id: assessmentId, sessionId },
    include: { session: { select: { id: true, status: true } } },
  });
  if (!assessment) {
    throw new NotFoundError('Assessment not found for this registration session');
  }
  if (assessment.session.status === 'TAB_VIOLATION_LOCKED') {
    throw new ForbiddenError(
      'Assessment session is locked because another browser tab was opened during the test.'
    );
  }
  if (assessment.status === 'SUBMITTED') {
    throw new BadRequestError('Submitted assessments cannot be modified');
  }

  const questions = parseQuestions(assessment.questionsJson);
  const validIds = new Set(questions.map((q) => q.id));
  const sanitizedAnswers: Record<string, number> = {};
  for (const [qId, choice] of Object.entries(answers)) {
    if (validIds.has(qId) && Number.isInteger(choice) && choice >= 0 && choice < 10) {
      sanitizedAnswers[qId] = choice;
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.registrationAssessment.update({
      where: { id: assessmentId },
      data: {
        answersJson: JSON.stringify(sanitizedAnswers),
        status: 'IN_PROGRESS',
      },
    });
    if (assessment.session.status === 'ASSESSMENT_PENDING') {
      await tx.registrationSession.update({
        where: { id: sessionId },
        data: { status: 'ASSESSMENT_IN_PROGRESS' },
      });
    }
  });

  return { ok: true, status: 'IN_PROGRESS' };
}

export async function submitDomainAssessment(
  sessionId: string,
  assessmentId: string,
  answers: Record<string, number>
) {
  const assessment = await prisma.registrationAssessment.findFirst({
    where: { id: assessmentId, sessionId },
    include: {
      session: {
        include: { assessments: { select: { id: true, status: true } } },
      },
    },
  });
  if (!assessment) {
    throw new NotFoundError('Assessment not found for this registration session');
  }
  if (assessment.session.status === 'TAB_VIOLATION_LOCKED') {
    throw new ForbiddenError(
      'Assessment session is locked because another browser tab was opened during the test.'
    );
  }
  if (assessment.status === 'SUBMITTED') {
    throw new BadRequestError('This domain assessment has already been submitted');
  }

  const questions = parseQuestions(assessment.questionsJson);
  if (questions.length < 5) {
    throw new BadRequestError('Assessment does not meet minimum 5-question requirement');
  }

  // Validate every required question has a valid option index
  const missing: string[] = [];
  const cleanAnswers: Record<string, number> = {};
  let score = 0;

  for (const q of questions) {
    const chosen = answers[q.id];
    if (
      typeof chosen !== 'number' ||
      !Number.isInteger(chosen) ||
      chosen < 0 ||
      chosen >= q.options.length
    ) {
      missing.push(q.id);
    } else {
      cleanAnswers[q.id] = chosen;
      if (chosen === q.correctIndex) {
        score += 1;
      }
    }
  }

  if (missing.length > 0) {
    throw new BadRequestError(
      `All required questions must be answered before submitting (${missing.length} unanswered)`
    );
  }

  const maxScore = questions.length;
  const percentage = Math.round((score / maxScore) * 100);
  const submittedAt = new Date();

  const allOthersSubmitted = assessment.session.assessments
    .filter((a) => a.id !== assessmentId)
    .every((a) => a.status === 'SUBMITTED');
  const nextSessionStatus: RegistrationStatus = allOthersSubmitted
    ? 'ASSESSMENT_COMPLETED'
    : 'ASSESSMENT_IN_PROGRESS';

  await prisma.$transaction(async (tx) => {
    await tx.registrationAssessment.update({
      where: { id: assessmentId },
      data: {
        answersJson: JSON.stringify(cleanAnswers),
        status: 'SUBMITTED',
        score,
        maxScore,
        percentage,
        submittedAt,
      },
    });
    await tx.registrationSession.update({
      where: { id: sessionId },
      data: { status: nextSessionStatus },
    });
  });

  await recordIntegrityEvent({
    assessmentSessionId: sessionId,
    assessmentId,
    eventType: 'ASSESSMENT_SUBMITTED',
    description: `${assessment.domain} assessment submitted and scored (${score}/${maxScore}).`,
    metadata: { domain: assessment.domain },
    serverTrusted: true,
  });

  return {
    ok: true,
    assessment: {
      id: assessment.id,
      domain: assessment.domain,
      status: 'SUBMITTED' as const,
      score,
      maxScore,
      percentage,
      submittedAt: submittedAt.toISOString(),
    },
    sessionStatus: nextSessionStatus,
  };
}

export async function autoEndAssessmentSession(
  sessionId: string,
  reason: string,
  answersByAssessmentId?: Record<string, Record<string, number>>
) {
  const session = await prisma.registrationSession.findUnique({
    where: { id: sessionId },
    include: {
      assessments: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!session) {
    throw new NotFoundError('Registration session not found');
  }
  if (session.status === 'TAB_VIOLATION_LOCKED') {
    const bundle = formatSessionBundle(session, session.assessments);
    return {
      ok: true,
      autoEnded: true,
      locked: true,
      sessionStatus: 'TAB_VIOLATION_LOCKED' as RegistrationStatus,
      assessments: bundle.assessments,
    };
  }
  if (session.status === 'COMPLETED' || session.status === 'ASSESSMENT_COMPLETED') {
    const bundle = formatSessionBundle(session, session.assessments);
    return {
      ok: true,
      autoEnded: true,
      locked: false,
      sessionStatus: session.status as RegistrationStatus,
      assessments: bundle.assessments,
    };
  }

  const submittedAt = new Date();

  await prisma.$transaction(async (tx) => {
    for (const assessment of session.assessments) {
      if (assessment.status === 'SUBMITTED') continue;

      const questions = parseQuestions(assessment.questionsJson);
      const savedAnswers = parseAnswers(assessment.answersJson);
      const clientAnswers = answersByAssessmentId?.[assessment.id] ?? {};
      const mergedAnswers = { ...savedAnswers, ...clientAnswers };

      const cleanAnswers: Record<string, number> = {};
      let score = 0;

      for (const q of questions) {
        const chosen = mergedAnswers[q.id];
        if (
          typeof chosen === 'number' &&
          Number.isInteger(chosen) &&
          chosen >= 0 &&
          chosen < q.options.length
        ) {
          cleanAnswers[q.id] = chosen;
          if (chosen === q.correctIndex) {
            score += 1;
          }
        }
      }

      const maxScore = Math.max(1, questions.length);
      const percentage = Math.round((score / maxScore) * 100);

      await tx.registrationAssessment.update({
        where: { id: assessment.id },
        data: {
          answersJson: JSON.stringify(cleanAnswers),
          status: 'SUBMITTED',
          score,
          maxScore,
          percentage,
          submittedAt,
        },
      });
    }

    await tx.registrationSession.update({
      where: { id: sessionId },
      data: { status: 'TAB_VIOLATION_LOCKED' },
    });
  });

  await recordIntegrityEvent({
    assessmentSessionId: sessionId,
    eventType: 'ASSESSMENT_TAB_HIDDEN',
    description:
      reason ||
      'Assessment terminated and dashboard access locked because another browser tab was opened during the test.',
    metadata: { visibilityState: 'hidden', reason: 'tab_switch_auto_end_locked' },
    serverTrusted: true,
  });

  const updated = await getRegistrationSessionBundle(sessionId);
  return {
    ok: true,
    autoEnded: true,
    locked: true,
    sessionStatus: updated.session.status,
    assessments: updated.assessments,
  };
}

export async function completeRegistrationSession(
  sessionId: string,
  meta: { ipAddress?: string; userAgent?: string }
) {
  const session = await prisma.registrationSession.findUnique({
    where: { id: sessionId },
    include: { assessments: true },
  });
  if (!session) {
    throw new NotFoundError('Registration session not found');
  }
  if (session.status === 'TAB_VIOLATION_LOCKED') {
    throw new ForbiddenError(
      'Student Dashboard access and account activation are locked because another browser tab was opened during the mandatory assessment.'
    );
  }
  if (session.status === 'COMPLETED' && session.activatedUserId) {
    throw new ConflictError('Registration has already been completed for this session');
  }

  const incomplete = session.assessments.filter((a) => a.status !== 'SUBMITTED');
  if (session.assessments.length === 0 || incomplete.length > 0) {
    throw new BadRequestError(
      `Complete all required domain assessments before activating your account (${incomplete.length} remaining)`
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: session.email },
    select: { id: true },
  });
  if (existingUser) {
    throw new ConflictError('An account with this email already exists');
  }

  const knownSkills = parseStringArray(session.knownSkills);
  const learningGoals = parseStringArray(session.learningGoals);

  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const csrfToken = generateCsrfToken();
  const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + maxAgeMs);

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        name: session.fullName,
        email: session.email,
        passwordHash: session.passwordHash,
        role: 'STUDENT',
        registrationStatus: 'COMPLETED',
        academicYear: session.academicYear,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    await tx.profile.create({
      data: {
        userId: createdUser.id,
        college: session.college,
        department: session.department,
        interests: JSON.stringify(learningGoals),
        profileVisibility: 'PUBLIC',
      },
    });

    // Attach assessed KNOWN skills with proficiency derived from server score
    for (const skillName of knownSkills) {
      let skill = await tx.skill.findFirst({
        where: { name: skillName },
        select: { id: true },
      });
      if (!skill) {
        skill = await tx.skill.create({
          data: { name: skillName, category: 'Domain Skill' },
          select: { id: true },
        });
      }
      const matchingAssessment = session.assessments.find(
        (a) => a.domain === skillName && a.assessmentType === 'KNOWN_SKILL'
      );
      const pct = matchingAssessment?.percentage ?? 0;
      const proficiencyLevel =
        pct >= 80 ? 'ADVANCED' : pct >= 50 ? 'INTERMEDIATE' : 'BEGINNER';

      await tx.userSkill.upsert({
        where: { userId_skillId: { userId: createdUser.id, skillId: skill.id } },
        update: { proficiencyLevel, skillType: 'KNOWN' },
        create: {
          userId: createdUser.id,
          skillId: skill.id,
          proficiencyLevel,
          skillType: 'KNOWN',
        },
      });
    }

    // Attach LEARNING goals separately
    for (const goalName of learningGoals) {
      let skill = await tx.skill.findFirst({
        where: { name: goalName },
        select: { id: true },
      });
      if (!skill) {
        skill = await tx.skill.create({
          data: { name: goalName, category: 'Domain Skill' },
          select: { id: true },
        });
      }
      await tx.learningGoal.upsert({
        where: { userId_skillId: { userId: createdUser.id, skillId: skill.id } },
        update: {},
        create: {
          userId: createdUser.id,
          skillId: skill.id,
          targetLevel: 'INTERMEDIATE',
          description: `Baseline assessed during registration (${session.academicYear})`,
        },
      });
    }

    await tx.session.create({
      data: {
        tokenHash,
        csrfToken,
        userId: createdUser.id,
        ipAddress: meta.ipAddress?.slice(0, 64),
        userAgent: meta.userAgent?.slice(0, 255),
        expiresAt,
      },
    });

    await tx.registrationSession.update({
      where: { id: session.id },
      data: {
        status: 'COMPLETED',
        activatedUserId: createdUser.id,
      },
    });

    return createdUser;
  });

  if (process.env.NODE_ENV !== 'test') {
    try {
      const starterMentors = await prisma.user.findMany({
        where: {
          email: {
            in: [
              'ananya.sharma.mentor@skillforge.edu',
              'rohan.kulkarni.mentor@skillforge.edu',
            ],
          },
          registrationStatus: 'COMPLETED',
        },
        select: { id: true, name: true },
      });

      for (const mentor of starterMentors) {
        const connection = await prisma.connection.create({
          data: {
            requesterId: mentor.id,
            receiverId: user.id,
            status: 'ACCEPTED',
            message: 'Welcome to SkillForge AI! Connected automatically to help you get started.',
            respondedAt: new Date(),
          },
          select: { id: true },
        });
        await prisma.conversation.create({
          data: {
            relationshipType: 'CONNECTION',
            connectionId: connection.id,
            lastMessageAt: new Date(),
            participants: {
              create: [{ userId: mentor.id }, { userId: user.id }],
            },
            messages: {
              create: {
                senderId: mentor.id,
                body: `Hi ${user.name}! Welcome to SkillForge AI. Feel free to message me here about projects or mentorship.`,
                moderationStatus: 'SAFE',
                delivered: true,
              },
            },
          },
        });
      }
    } catch {
      // Non-fatal starter connection seeding should never fail registration.
    }
  }

  return {
    status: 'COMPLETED' as const,
    token: rawSessionToken,
    csrfToken,
    maxAgeMs,
    student: {
      id: user.id,
      fullName: user.name,
      email: user.email,
      role: user.role,
      college: session.college,
      department: session.department,
      academicYear: session.academicYear,
      knownSkills,
      learningGoals,
      canAccessAdmin: false,
    },
  };
}
