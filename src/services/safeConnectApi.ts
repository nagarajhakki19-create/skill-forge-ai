import { storage } from './registrationApi';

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
  moderationReason: string | null;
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
  reported_user_id: string;
  category: string;
  severity: string;
  status: string;
  evidence_preview: string;
  appeal_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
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

async function authFetch<T>(url: string, options: RequestInit = {}, overrideToken?: string): Promise<T> {
  const token = overrideToken || storage.getAuthToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error || `Request failed (${res.status})`) as Error & { status?: number };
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
      profileBlocked?: boolean;
      reportedToAdmin?: boolean;
      reason?: string;
      message?: ChatMessage;
    }>(`/api/messaging/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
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
    authFetch<{ incidents: ModerationIncident[] }>('/api/admin/moderation/incidents', {}, adminToken),

  decideIncident: (
    adminToken: string,
    incidentId: string,
    decision: 'APPROVE_RELEASE' | 'KEEP_BLOCKED',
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

  getAdminAuditLogs: (adminToken: string) =>
    authFetch<{ logs: ModerationAuditLog[] }>('/api/admin/moderation/audit-logs', {}, adminToken),
};
