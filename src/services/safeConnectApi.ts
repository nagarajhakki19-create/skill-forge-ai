import {
  storage,
  type AssessmentIntegrityEventItem,
  type IntegrityReviewStatus,
} from './registrationApi';

export interface LinkScan {
  url: string;
  status: 'SAFE' | 'SUSPICIOUS' | 'MALICIOUS';
  reason: string;
}

export interface MessageAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: 'CLEAN' | 'QUARANTINED';
  reason: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  content: string;
  moderationStatus: 'SAFE' | 'WARNING' | 'BLOCKED' | 'PENDING_REVIEW';
  moderationCategory?: string;
  moderationSeverity?: string;
  moderationConfidence?: number | null;
  moderationModel?: string | null;
  moderationReason: string | null;
  appealStatus?: string | null;
  delivered: boolean;
  linkScans: LinkScan[];
  attachment: MessageAttachment | null;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  peer: {
    id: string;
    fullName: string;
    email: string;
    college: string;
    department: string;
  } | null;
  connectionStatus: 'ACCEPTED' | 'PENDING' | 'BLOCKED' | 'NONE';
  blockedBy: string | null;
  lastMessage: string;
  lastMessageAt: string;
}

export interface ModerationIncident {
  id: string;
  message_id: string | null;
  conversation_id: string;
  reporter_id: string;
  recipient_id?: string | null;
  reported_user_id: string;
  category: string;
  ml_category?: string | null;
  severity: string;
  detection_confidence?: number | null;
  urgent?: boolean;
  acknowledged_by_admin?: boolean;
  status: string;
  evidence_preview: string;
  appeal_note: string | null;
  review_notes?: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface UserRestrictionItem {
  id: string;
  userId: string;
  restrictionType: string;
  reason: string;
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
  user?: { id: string; name: string; email: string };
}

export interface ModerationAuditLog {
  id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  target_id: string;
  details: string;
  created_at: string;
}

export interface AdminIntegritySessionSummary {
  assessmentSessionId: string;
  studentId: string;
  studentName: string;
  college: string;
  department: string;
  domains: string[];
  completionStatus: string;
  submittedAssessments: number;
  totalAssessments: number;
  cameraStatus: string;
  infoCount: number;
  warningCount: number;
  reviewRequiredCount: number;
  pendingReviewCount: number;
  totalEvents: number;
  eventTypes?: string[];
  aggregateReviewStatus: IntegrityReviewStatus;
  latestEventAt: string;
}

export interface AdminIntegritySessionDetail {
  session: {
    assessmentSessionId: string;
    studentId: string;
    studentName: string;
    college: string;
    department: string;
    completionStatus: string;
    cameraStatus: string;
    assessments: Array<{
      id: string;
      domain: string;
      assessmentType: string;
      status: string;
      percentage: number | null;
    }>;
  };
  events: AssessmentIntegrityEventItem[];
}

export interface IntegrityAuditLogItem {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetId: string;
  details: string;
  createdAt: string;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('sf_csrf='));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
}

async function authFetch<T>(url: string, options: RequestInit = {}, overrideToken?: string): Promise<T> {
  const token = overrideToken || storage.getAuthToken();
  const method = (options.method ?? 'GET').toUpperCase();
  const csrf = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ? readCsrfCookie() : null;

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawErr = body?.error;
    const message =
      (typeof rawErr === 'string' && rawErr) ||
      (rawErr && typeof rawErr === 'object' && typeof rawErr.message === 'string'
        ? rawErr.details?.[0]?.message
          ? `${rawErr.message}: ${rawErr.details[0].message}`
          : rawErr.message
        : '') ||
      (typeof body?.message === 'string' && body.message) ||
      `Request failed (${res.status})`;
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return body as T;
}

export const safeConnectApi = {
  ensureDemoSession: async () => {
    const existing = storage.getAuthToken();
    if (existing) return existing;
    const res = await authFetch<{ token: string }>('/api/messaging/demo-session', { method: 'POST' });
    storage.setAuthToken(res.token);
    return res.token;
  },

  getConversations: () =>
    authFetch<{
      user: { id: string; fullName: string; role: string };
      conversations: ConversationSummary[];
    }>('/api/messaging/conversations'),

  getMessages: (conversationId: string) =>
    authFetch<{
      conversationId: string;
      connectionStatus: 'ACCEPTED' | 'PENDING' | 'BLOCKED' | 'NONE';
      blockedBy: string | null;
      messages: ChatMessage[];
    }>(`/api/messaging/conversations/${encodeURIComponent(conversationId)}/messages`),

  getModerationStatus: () =>
    authFetch<{
      available: boolean;
      modelLoaded: boolean;
      modelId: string;
      error: string | null;
    }>('/api/messaging/moderation-status'),

  sendMessage: (
    conversationId: string,
    payload: {
      content: string;
      attachment?: { name: string; mimeType: string; sizeBytes: number; sampleText?: string } | null;
      confirmWarning?: boolean;
      clientNonce?: string;
    }
  ) =>
    authFetch<{
      outcome: 'SAFE' | 'WARNING' | 'BLOCKED' | 'PENDING_REVIEW';
      category?: string;
      severity?: string;
      confidence?: number | null;
      serviceUnavailable?: boolean;
      urgent?: boolean;
      temporaryRestrictionApplied?: boolean;
      profileBlocked?: boolean;
      reportedToAdmin?: boolean;
      reason?: string;
      message?: ChatMessage;
    }>(`/api/messaging/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  retryMessageModeration: (messageId: string) =>
    authFetch<{
      outcome: 'SAFE' | 'WARNING' | 'BLOCKED' | 'PENDING_REVIEW';
      serviceUnavailable: boolean;
      reason?: string;
      message: ChatMessage;
    }>(`/api/messaging/messages/${encodeURIComponent(messageId)}/retry-moderation`, {
      method: 'POST',
    }),

  reportConversation: (conversationId: string, reason: string, messageId?: string) =>
    authFetch<{ ok: boolean; incidentId: string }>(
      `/api/messaging/conversations/${encodeURIComponent(conversationId)}/report`,
      {
        method: 'POST',
        body: JSON.stringify({ reason, messageId }),
      }
    ),

  blockUser: (conversationId: string) =>
    authFetch<{ ok: boolean; connectionStatus: 'BLOCKED'; blockedBy: string }>(
      `/api/messaging/conversations/${encodeURIComponent(conversationId)}/block`,
      { method: 'POST' }
    ),

  unblockUser: (conversationId: string) =>
    authFetch<{ ok: boolean; connectionStatus: 'ACCEPTED' }>(
      `/api/messaging/conversations/${encodeURIComponent(conversationId)}/unblock`,
      { method: 'POST' }
    ),

  appealMessage: (messageId: string, appealNote: string) =>
    authFetch<{ ok: boolean; status: string }>(
      `/api/messaging/messages/${encodeURIComponent(messageId)}/appeal`,
      {
        method: 'POST',
        body: JSON.stringify({ appealNote }),
      }
    ),

  getAdminIncidents: (adminToken: string) =>
    authFetch<{
      urgentCount?: number;
      mlServiceHealth?: { available: boolean; modelLoaded: boolean; modelId: string; error: string | null };
      incidents: ModerationIncident[];
    }>('/api/admin/moderation/incidents', {}, adminToken),

  decideIncident: (
    adminToken: string,
    incidentId: string,
    decision:
      | 'APPROVE_RELEASE'
      | 'KEEP_BLOCKED'
      | 'MARK_REVIEWED'
      | 'DISMISS_FALSE_POSITIVE'
      | 'CONFIRM_VIOLATION',
    notes: string
  ) =>
    authFetch<{ ok: boolean; status: string }>(
      `/api/admin/moderation/incidents/${encodeURIComponent(incidentId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      },
      adminToken
    ),

  getAdminRestrictions: (adminToken: string) =>
    authFetch<{ restrictions: UserRestrictionItem[] }>(
      '/api/admin/moderation/restrictions',
      {},
      adminToken
    ),

  applyTemporaryRestriction: (
    adminToken: string,
    userId: string,
    payload: {
      restrictionType: 'MESSAGING_SUSPENDED' | 'ACCOUNT_RESTRICTED' | 'WARNING_ISSUED';
      reason: string;
      durationHours: number;
    }
  ) =>
    authFetch<{ restriction: UserRestrictionItem }>(
      `/api/admin/moderation/users/${encodeURIComponent(userId)}/restrict`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      adminToken
    ),

  revokeRestriction: (adminToken: string, restrictionId: string) =>
    authFetch<{ restriction: UserRestrictionItem }>(
      `/api/admin/moderation/restrictions/${encodeURIComponent(restrictionId)}/revoke`,
      { method: 'POST' },
      adminToken
    ),

  getAdminAuditLogs: (adminToken: string) =>
    authFetch<{ logs: ModerationAuditLog[] }>('/api/admin/moderation/audit-logs', {}, adminToken),

  getAdminIntegritySummary: (adminToken: string) =>
    authFetch<{ data: { sessions: AdminIntegritySessionSummary[] } }>(
      '/api/admin/integrity/summary',
      {},
      adminToken
    ),

  getAdminIntegritySessionEvents: (adminToken: string, sessionId: string) =>
    authFetch<{ data: AdminIntegritySessionDetail }>(
      `/api/admin/integrity/sessions/${encodeURIComponent(sessionId)}/events`,
      {},
      adminToken
    ),

  reviewIntegrityEvent: (
    adminToken: string,
    eventId: string,
    reviewStatus: IntegrityReviewStatus,
    reviewerNotes?: string
  ) =>
    authFetch<{ data: { event: AssessmentIntegrityEventItem } }>(
      `/api/admin/integrity/events/${encodeURIComponent(eventId)}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify({ reviewStatus, reviewerNotes }),
      },
      adminToken
    ),

  getAdminIntegrityAuditLogs: (adminToken: string) =>
    authFetch<{ data: { logs: IntegrityAuditLogItem[] } }>(
      '/api/admin/integrity/audit-logs',
      {},
      adminToken
    ),
};
