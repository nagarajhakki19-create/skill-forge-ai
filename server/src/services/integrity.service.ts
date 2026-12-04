import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export type IntegrityEventType =
  | 'ASSESSMENT_STARTED'
  | 'CAMERA_PERMISSION'
  | 'CAMERA_DISCONNECTED'
  | 'ZERO_PERSON_WARNING'
  | 'MULTIPLE_PEOPLE_WARNING'
  | 'DETECTION_UNAVAILABLE'
  | 'HEAD_MOVEMENT_PATTERN'
  | 'HEAD_ORIENTATION_REMINDER'
  | 'FACE_DETECTION_UNAVAILABLE'
  | 'VISIBILITY_HIDDEN'
  | 'ASSESSMENT_TAB_HIDDEN'
  | 'ASSESSMENT_TAB_VISIBLE'
  | 'WINDOW_BLUR'
  | 'WINDOW_FOCUS'
  | 'FULLSCREEN_ENTER'
  | 'FULLSCREEN_EXIT'
  | 'ASSESSMENT_SUBMITTED';

export type IntegritySeverity = 'INFO' | 'WARNING' | 'REVIEW_REQUIRED';
export type IntegrityReviewStatus = 'PENDING' | 'REVIEWED' | 'NEEDS_FOLLOW_UP' | 'DISMISSED';

interface EventPolicySpec {
  severity: IntegritySeverity;
  defaultReviewStatus: IntegrityReviewStatus;
  dedupMs: number;
  defaultDescription: string;
}

const EVENT_POLICY_MAP: Record<IntegrityEventType, EventPolicySpec> = {
  ASSESSMENT_STARTED: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 60 * 60 * 1000,
    defaultDescription: 'Mandatory assessment monitoring started.',
  },
  CAMERA_PERMISSION: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 5_000,
    defaultDescription: 'Camera permission status recorded.',
  },
  CAMERA_DISCONNECTED: {
    severity: 'WARNING',
    defaultReviewStatus: 'PENDING',
    dedupMs: 15_000,
    defaultDescription: 'Camera hardware disconnected or stream ended during assessment.',
  },
  ZERO_PERSON_WARNING: {
    severity: 'WARNING',
    defaultReviewStatus: 'PENDING',
    dedupMs: 25_000,
    defaultDescription: 'Advisory check: no person detected in camera frame.',
  },
  MULTIPLE_PEOPLE_WARNING: {
    severity: 'REVIEW_REQUIRED',
    defaultReviewStatus: 'PENDING',
    dedupMs: 25_000,
    defaultDescription:
      'Advisory review signal: multiple people detected in frame (not proof of misconduct).',
  },
  DETECTION_UNAVAILABLE: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 25_000,
    defaultDescription: 'Live AI person detection unavailable; assessment continued.',
  },
  HEAD_MOVEMENT_PATTERN: {
    severity: 'REVIEW_REQUIRED',
    defaultReviewStatus: 'PENDING',
    dedupMs: 25_000,
    defaultDescription:
      'Advisory review signal: repeated head movement pattern observed (not proof of misconduct).',
  },
  HEAD_ORIENTATION_REMINDER: {
    severity: 'WARNING',
    defaultReviewStatus: 'PENDING',
    dedupMs: 20_000,
    defaultDescription:
      'Advisory check: sustained head orientation shift away from camera view observed.',
  },
  FACE_DETECTION_UNAVAILABLE: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 25_000,
    defaultDescription: 'Local face landmark orientation tracking temporarily unavailable.',
  },
  VISIBILITY_HIDDEN: {
    severity: 'WARNING',
    defaultReviewStatus: 'PENDING',
    dedupMs: 15_000,
    defaultDescription: 'Browser tab or window lost visibility focus during assessment.',
  },
  ASSESSMENT_TAB_HIDDEN: {
    severity: 'WARNING',
    defaultReviewStatus: 'PENDING',
    dedupMs: 12_000,
    defaultDescription: 'Assessment browser tab hidden or switched away during active session.',
  },
  ASSESSMENT_TAB_VISIBLE: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 10_000,
    defaultDescription: 'Student returned to active assessment browser tab.',
  },
  WINDOW_BLUR: {
    severity: 'WARNING',
    defaultReviewStatus: 'PENDING',
    dedupMs: 12_000,
    defaultDescription: 'Assessment browser window lost active focus during session.',
  },
  WINDOW_FOCUS: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 10_000,
    defaultDescription: 'Assessment browser window regained active focus.',
  },
  FULLSCREEN_ENTER: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 10_000,
    defaultDescription: 'Student entered fullscreen mode for assessment.',
  },
  FULLSCREEN_EXIT: {
    severity: 'WARNING',
    defaultReviewStatus: 'PENDING',
    dedupMs: 15_000,
    defaultDescription: 'Browser fullscreen mode exited during assessment.',
  },
  ASSESSMENT_SUBMITTED: {
    severity: 'INFO',
    defaultReviewStatus: 'REVIEWED',
    dedupMs: 5_000,
    defaultDescription: 'Domain assessment submitted and graded by server.',
  },
};

const ALLOWED_META_KEYS = new Set([
  'cameraStatus',
  'detectionStatus',
  'personCount',
  'domain',
  'questionIndex',
  'visibilityState',
  'headStatus',
  'yawDeg',
  'pitchDeg',
  'rollDeg',
  'patternType',
  'fullscreenActive',
  'reason',
]);

function sanitizeMetadata(raw?: Record<string, unknown>): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object') return {};
  const clean: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_META_KEYS.has(k)) continue;
    if (typeof v === 'string') {
      // Strictly reject any image/video data URIs or large binary strings
      if (/^data:(image|video|application)/i.test(v) || v.length > 160) continue;
      clean[k] = v.trim().slice(0, 120);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      clean[k] = v;
    } else if (typeof v === 'boolean') {
      clean[k] = v;
    }
  }
  return clean;
}

function parseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function formatStudentSafeEvent(row: {
  id: string;
  assessmentSessionId: string;
  assessmentId: string | null;
  eventType: string;
  severity: string;
  description: string;
  metadataJson: string;
  occurredAt: Date;
  reviewStatus: string;
  studentExplanation: string | null;
  reviewedAt: Date | null;
}) {
  return {
    id: row.id,
    assessmentSessionId: row.assessmentSessionId,
    assessmentId: row.assessmentId,
    eventType: row.eventType,
    severity: row.severity,
    description: row.description,
    metadata: parseJsonObject(row.metadataJson),
    occurredAt: row.occurredAt.toISOString(),
    reviewStatus: row.reviewStatus,
    studentExplanation: row.studentExplanation,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

export async function recordIntegrityEvent(params: {
  assessmentSessionId: string;
  assessmentId?: string | null;
  eventType: IntegrityEventType;
  description?: string;
  metadata?: Record<string, unknown>;
  requesterUserId?: string;
  serverTrusted?: boolean;
}) {
  const policy = EVENT_POLICY_MAP[params.eventType];

  const session = await prisma.registrationSession.findUnique({
    where: { id: params.assessmentSessionId },
    select: {
      id: true,
      status: true,
      activatedUserId: true,
      assessments: { select: { id: true } },
    },
  });
  if (!session) {
    throw new NotFoundError('Registration assessment session not found');
  }

  if (!params.serverTrusted) {
    if (session.status === 'COMPLETED') {
      throw new BadRequestError('Cannot log live monitoring events for a completed session');
    }
    if (
      session.activatedUserId &&
      params.requesterUserId &&
      session.activatedUserId !== params.requesterUserId
    ) {
      throw new ForbiddenError('Not authorized for this assessment session');
    }
  }

  if (
    params.assessmentId &&
    !session.assessments.some((a) => a.id === params.assessmentId)
  ) {
    throw new BadRequestError('Assessment does not belong to this session');
  }

  const cleanMeta = sanitizeMetadata(params.metadata);
  const safeDescription = (params.description || policy.defaultDescription)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 280);

  // Deduplicate repeated events of the same type/assessment inside policy cooldown window
  const cutoff = new Date(Date.now() - policy.dedupMs);
  const duplicate = await prisma.assessmentIntegrityEvent.findFirst({
    where: {
      assessmentSessionId: params.assessmentSessionId,
      assessmentId: params.assessmentId ?? null,
      eventType: params.eventType,
      occurredAt: { gte: cutoff },
    },
    orderBy: { occurredAt: 'desc' },
  });

  if (duplicate) {
    return {
      deduplicated: true,
      event: formatStudentSafeEvent(duplicate),
    };
  }

  const created = await prisma.assessmentIntegrityEvent.create({
    data: {
      assessmentSessionId: params.assessmentSessionId,
      assessmentId: params.assessmentId ?? null,
      eventType: params.eventType,
      severity: policy.severity,
      description: safeDescription,
      metadataJson: JSON.stringify(cleanMeta),
      reviewStatus: policy.defaultReviewStatus,
      occurredAt: new Date(),
    },
  });

  return {
    deduplicated: false,
    event: formatStudentSafeEvent(created),
  };
}

export async function listSessionEventsForStudent(params: {
  assessmentSessionId: string;
  requesterUserId?: string;
  requesterRole?: string;
}) {
  const session = await prisma.registrationSession.findUnique({
    where: { id: params.assessmentSessionId },
    select: {
      id: true,
      status: true,
      activatedUserId: true,
    },
  });
  if (!session) {
    throw new NotFoundError('Registration assessment session not found');
  }

  if (session.activatedUserId) {
    const isAdmin = params.requesterRole === 'ADMIN';
    const isOwner = params.requesterUserId && params.requesterUserId === session.activatedUserId;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenError('Not authorized to access events for this assessment');
    }
  }

  const events = await prisma.assessmentIntegrityEvent.findMany({
    where: { assessmentSessionId: params.assessmentSessionId },
    orderBy: { occurredAt: 'asc' },
  });

  return events.map(formatStudentSafeEvent);
}

export async function submitStudentEventExplanation(params: {
  assessmentSessionId: string;
  eventId: string;
  explanation: string;
  requesterUserId?: string;
  requesterRole?: string;
}) {
  const session = await prisma.registrationSession.findUnique({
    where: { id: params.assessmentSessionId },
    select: { id: true, activatedUserId: true },
  });
  if (!session) {
    throw new NotFoundError('Registration assessment session not found');
  }
  if (session.activatedUserId) {
    const isOwner = params.requesterUserId === session.activatedUserId;
    if (!isOwner && params.requesterRole !== 'ADMIN') {
      throw new ForbiddenError('Only the assessment owner can submit an explanation');
    }
  }

  const event = await prisma.assessmentIntegrityEvent.findFirst({
    where: { id: params.eventId, assessmentSessionId: params.assessmentSessionId },
  });
  if (!event) {
    throw new NotFoundError('Integrity event not found');
  }

  const updated = await prisma.assessmentIntegrityEvent.update({
    where: { id: event.id },
    data: {
      studentExplanation: params.explanation.trim().slice(0, 600),
      reviewStatus:
        event.reviewStatus === 'DISMISSED' ? 'DISMISSED' : 'PENDING',
    },
  });

  return formatStudentSafeEvent(updated);
}

export async function listAdminIntegritySummary() {
  const sessions = await prisma.registrationSession.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 100,
    include: {
      assessments: {
        select: { id: true, domain: true, status: true },
      },
      integrityEvents: {
        orderBy: { occurredAt: 'desc' },
        include: {
          reviewer: { select: { id: true, name: true } },
        },
      },
    },
  });

  return sessions.map((s) => {
    const events = s.integrityEvents;
    const infoCount = events.filter((e) => e.severity === 'INFO').length;
    const warningCount = events.filter((e) => e.severity === 'WARNING').length;
    const reviewRequiredCount = events.filter((e) => e.severity === 'REVIEW_REQUIRED').length;
    const pendingReviewCount = events.filter(
      (e) => e.reviewStatus === 'PENDING' || e.reviewStatus === 'NEEDS_FOLLOW_UP'
    ).length;

    let aggregateReviewStatus: IntegrityReviewStatus = 'REVIEWED';
    if (events.some((e) => e.reviewStatus === 'NEEDS_FOLLOW_UP')) {
      aggregateReviewStatus = 'NEEDS_FOLLOW_UP';
    } else if (events.some((e) => e.reviewStatus === 'PENDING')) {
      aggregateReviewStatus = 'PENDING';
    } else if (events.length > 0 && events.every((e) => e.reviewStatus === 'DISMISSED')) {
      aggregateReviewStatus = 'DISMISSED';
    }

    return {
      assessmentSessionId: s.id,
      studentId: s.activatedUserId ?? s.id,
      studentName: s.fullName,
      college: s.college,
      department: s.department,
      domains: s.assessments.map((a) => a.domain),
      completionStatus: s.status,
      submittedAssessments: s.assessments.filter((a) => a.status === 'SUBMITTED').length,
      totalAssessments: s.assessments.length,
      cameraStatus: s.cameraStatus,
      infoCount,
      warningCount,
      reviewRequiredCount,
      pendingReviewCount,
      totalEvents: events.length,
      eventTypes: Array.from(new Set(events.map((e) => e.eventType))),
      aggregateReviewStatus,
      latestEventAt: events[0] ? events[0].occurredAt.toISOString() : s.updatedAt.toISOString(),
    };
  });
}

export async function listAdminSessionEvents(sessionId: string) {
  const session = await prisma.registrationSession.findUnique({
    where: { id: sessionId },
    include: {
      assessments: {
        select: { id: true, domain: true, assessmentType: true, status: true, percentage: true },
      },
      integrityEvents: {
        orderBy: { occurredAt: 'desc' },
        include: {
          reviewer: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!session) {
    throw new NotFoundError('Assessment session not found');
  }

  return {
    session: {
      assessmentSessionId: session.id,
      studentId: session.activatedUserId ?? session.id,
      studentName: session.fullName,
      college: session.college,
      department: session.department,
      completionStatus: session.status,
      cameraStatus: session.cameraStatus,
      assessments: session.assessments,
    },
    events: session.integrityEvents.map((e) => ({
      ...formatStudentSafeEvent(e),
      reviewerId: e.reviewerId,
      reviewerName: e.reviewer?.name ?? null,
      reviewerNotes: e.reviewerNotes,
    })),
  };
}

export async function reviewIntegrityEvent(params: {
  eventId: string;
  reviewerId: string;
  reviewerRole: string;
  reviewStatus: IntegrityReviewStatus;
  reviewerNotes?: string;
}) {
  const existing = await prisma.assessmentIntegrityEvent.findUnique({
    where: { id: params.eventId },
  });
  if (!existing) {
    throw new NotFoundError('Assessment integrity event not found');
  }

  const reviewedAt = new Date();
  const cleanNotes = params.reviewerNotes?.trim().slice(0, 600) || null;

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.assessmentIntegrityEvent.update({
      where: { id: params.eventId },
      data: {
        reviewStatus: params.reviewStatus,
        reviewerNotes: cleanNotes,
        reviewerId: params.reviewerId,
        reviewedAt,
      },
      include: {
        reviewer: { select: { id: true, name: true } },
      },
    });

    await tx.moderationAuditLog.create({
      data: {
        actorId: params.reviewerId,
        actorRole: params.reviewerRole,
        action: `INTEGRITY_EVENT_${params.reviewStatus}`,
        targetId: params.eventId,
        details: `Session ${existing.assessmentSessionId} (${existing.eventType}) -> ${params.reviewStatus}${
          cleanNotes ? `: ${cleanNotes}` : ''
        }`,
      },
    });

    return saved;
  });

  return {
    ...formatStudentSafeEvent(updated),
    reviewerId: updated.reviewerId,
    reviewerName: updated.reviewer?.name ?? null,
    reviewerNotes: updated.reviewerNotes,
  };
}

export async function purgeResolvedEventsOlderThan(retentionDays = 90) {
  const cutoff = new Date(Date.now() - Math.max(1, retentionDays) * 24 * 60 * 60 * 1000);
  const result = await prisma.assessmentIntegrityEvent.deleteMany({
    where: {
      reviewStatus: { in: ['DISMISSED', 'REVIEWED'] },
      occurredAt: { lt: cutoff },
    },
  });
  return { deletedCount: result.count, cutoffIso: cutoff.toISOString() };
}
