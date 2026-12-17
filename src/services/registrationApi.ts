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

export interface AssessmentQuestion {
  id: string;
  domain: string;
  type: 'multiple_choice' | 'code_output' | 'conceptual' | 'practical';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  prompt: string;
  codeSnippet?: string;
  options: string[];
}

export interface AssessmentItem {
  id: string;
  sessionId: string;
  domain: string;
  assessmentType: 'KNOWN_SKILL' | 'LEARNING_GOAL_BASELINE';
  questionCount: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'SUBMITTED';
  score: number | null;
  maxScore: number;
  percentage: number | null;
  submittedAt: string | null;
  answers: Record<string, number>;
  questions: AssessmentQuestion[];
}

export interface RegistrationSession {
  id: string;
  fullName: string;
  email: string;
  college: string;
  department: string;
  academicYear: string;
  knownSkills: string[];
  learningGoals: string[];
  questionCount: number;
  status: RegistrationStatus;
  cameraRequired: boolean;
  cameraStatus: CameraStatus;
}

export interface SessionBundle {
  session: RegistrationSession;
  assessments: AssessmentItem[];
}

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

export interface AssessmentIntegrityEventItem {
  id: string;
  assessmentSessionId: string;
  assessmentId: string | null;
  eventType: IntegrityEventType;
  severity: IntegritySeverity;
  description: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
  reviewStatus: IntegrityReviewStatus;
  studentExplanation: string | null;
  reviewedAt: string | null;
  reviewerId?: string | null;
  reviewerName?: string | null;
  reviewerNotes?: string | null;
}

const REG_SESSION_KEY = 'sf_reg_session_id';
const AUTH_TOKEN_KEY = 'sf_auth_token';

export const storage = {
  getRegSessionId: () => localStorage.getItem(REG_SESSION_KEY),
  setRegSessionId: (id: string) => localStorage.setItem(REG_SESSION_KEY, id),
  clearRegSessionId: () => localStorage.removeItem(REG_SESSION_KEY),
  getAuthToken: () => localStorage.getItem(AUTH_TOKEN_KEY),
  setAuthToken: (token: string) => localStorage.setItem(AUTH_TOKEN_KEY, token),
  clearAuthToken: () => localStorage.removeItem(AUTH_TOKEN_KEY),
};

async function apiJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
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
    const err = new Error(message) as Error & {
      status?: number;
      data?: Record<string, unknown>;
    };
    err.status = res.status;
    err.data = body;
    throw err;
  }
  return body as T;
}

export const registrationApi = {
  createSession: (payload: {
    fullName: string;
    email: string;
    password: string;
    college: string;
    department: string;
    academicYear: string;
    knownSkills: string[];
    learningGoals: string[];
    questionCount: number;
    termsAccepted: boolean;
  }) =>
    apiJson<SessionBundle>('/api/registration/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSession: (sessionId: string) =>
    apiJson<SessionBundle>(`/api/registration/sessions/${encodeURIComponent(sessionId)}`),

  setCameraStatus: (
    sessionId: string,
    cameraStatus: 'GRANTED' | 'DENIED_ALTERNATIVE' | 'UNAVAILABLE_ALTERNATIVE'
  ) =>
    apiJson<{ ok: boolean; cameraStatus: CameraStatus }>(
      `/api/registration/sessions/${encodeURIComponent(sessionId)}/camera`,
      {
        method: 'POST',
        body: JSON.stringify({ cameraStatus }),
      }
    ),

  saveProgress: (sessionId: string, assessmentId: string, answers: Record<string, number>) =>
    apiJson<{ ok: boolean; status: string }>(
      `/api/registration/sessions/${encodeURIComponent(sessionId)}/assessments/${encodeURIComponent(assessmentId)}/progress`,
      {
        method: 'PUT',
        body: JSON.stringify({ answers }),
      }
    ),

  submitAssessment: (sessionId: string, assessmentId: string, answers: Record<string, number>) =>
    apiJson<{
      ok: boolean;
      assessment: {
        id: string;
        domain: string;
        status: 'SUBMITTED';
        score: number;
        maxScore: number;
        percentage: number;
        submittedAt: string;
      };
      sessionStatus: RegistrationStatus;
    }>(
      `/api/registration/sessions/${encodeURIComponent(sessionId)}/assessments/${encodeURIComponent(assessmentId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ answers }),
      }
    ),

  completeRegistration: (sessionId: string) =>
    apiJson<{
      status: 'COMPLETED';
      token: string;
      student: Record<string, unknown>;
    }>(`/api/registration/sessions/${encodeURIComponent(sessionId)}/complete`, {
      method: 'POST',
    }),

  autoEndSession: (
    sessionId: string,
    payload: {
      reason?: string;
      answersByAssessmentId?: Record<string, Record<string, number>>;
    }
  ) =>
    apiJson<{
      autoEnded: boolean;
      locked?: boolean;
      sessionStatus: RegistrationSession['status'];
      assessments: AssessmentItem[];
    }>(`/api/registration/sessions/${encodeURIComponent(sessionId)}/auto-end`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string, portalRole?: 'STUDENT' | 'ADMIN') =>
    apiJson<{
      token: string;
      student: {
        id: string;
        fullName: string;
        email: string;
        role: string;
        canAccessAdmin?: boolean;
      };
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, portalRole }),
    }),

  getMe: async (token?: string | null) => {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      headers,
    });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, ...body } as {
      ok: boolean;
      status: number;
      authenticated: boolean;
      user?: { id: string; fullName: string; email: string; role: string; canAccessAdmin: boolean };
    };
  },

  checkDashboardAccess: async () => {
    const token = storage.getAuthToken();
    const regSessionId = storage.getRegSessionId();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (regSessionId) headers['x-registration-session-id'] = regSessionId;

    const res = await fetch('/api/student/dashboard-access', {
      credentials: 'include',
      headers,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, ...data } as {
      status: number;
      ok: boolean;
      allowed: boolean;
      redirectTo?: string;
      error?: string;
      student?: Record<string, unknown>;
    };
  },

  recordIntegrityEvent: (
    sessionId: string,
    payload: {
      eventType: IntegrityEventType;
      assessmentId?: string;
      description?: string;
      metadata?: Record<string, string | number | boolean>;
    }
  ) =>
    apiJson<{ success: boolean; deduplicated: boolean; event: AssessmentIntegrityEventItem }>(
      `/api/registration/sessions/${encodeURIComponent(sessionId)}/events`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getIntegrityEvents: (sessionId: string) =>
    apiJson<{ success: boolean; events: AssessmentIntegrityEventItem[] }>(
      `/api/registration/sessions/${encodeURIComponent(sessionId)}/events`
    ),

  submitEventExplanation: (sessionId: string, eventId: string, explanation: string) =>
    apiJson<{ success: boolean; event: AssessmentIntegrityEventItem }>(
      `/api/registration/sessions/${encodeURIComponent(sessionId)}/events/${encodeURIComponent(
        eventId
      )}/explanation`,
      {
        method: 'POST',
        body: JSON.stringify({ explanation }),
      }
    ),
};
