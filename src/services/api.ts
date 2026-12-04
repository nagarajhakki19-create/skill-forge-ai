export type UserRole = 'STUDENT' | 'ADMIN';
export type ProficiencyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export type SkillType = 'KNOWN' | 'LEARNING';
export type ProfileVisibility = 'PUBLIC' | 'CONNECTIONS_ONLY' | 'PRIVATE';
export type AchievementType =
  | 'HACKATHON'
  | 'CERTIFICATION'
  | 'COMPETITION'
  | 'PUBLICATION'
  | 'MILESTONE';
export type MatchCategory =
  | 'SKILL_LEARNING'
  | 'SKILL_EXCHANGE'
  | 'PROJECT_COLLABORATION'
  | 'MENTOR'
  | 'SIMILAR_INTEREST';

export interface MatchSkillInfo {
  skillId: string;
  name: string;
  category: string;
  proficiencyLevel: ProficiencyLevel;
  skillType: SkillType;
}

export interface MatchResultItem {
  userId: string;
  name: string;
  college: string;
  department: string;
  bio: string | null;
  interests: string[];
  knownSkills: MatchSkillInfo[];
  learningSkills: MatchSkillInfo[];
  learningGoals: Array<{
    skillId: string;
    name: string;
    category: string;
    targetLevel: ProficiencyLevel;
  }>;
  projects: Array<{
    id: string;
    title: string;
    technologies: string[];
  }>;
  openToMentoring: boolean;
  mentoringTopics: string[];
  score: number;
  scoreBreakdown: {
    skillCompatibility: number;
    learningGoalAlignment: number;
    projectRelevance: number;
    sharedInterests: number;
    proficiencySuitability: number;
    weights: {
      skillCompatibility: number;
      learningGoalAlignment: number;
      projectRelevance: number;
      sharedInterests: number;
      proficiencySuitability: number;
    };
  };
  primaryCategory: MatchCategory;
  categories: MatchCategory[];
  canTeachMe: string[];
  iCanTeach: string[];
  complementarySkills: string[];
  sharedLearningGoals: string[];
  sharedInterests: string[];
  isReciprocal: boolean;
  explanations: string[];
  interactionStatus: string | null;
  providerMode: 'rule-based';
  disclaimer: string;
}

export interface MatchesListResponse {
  matches: MatchResultItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  meta: {
    providerMode: 'rule-based';
    profileHasSignals: boolean;
  };
}

export interface SkillMatchesResponse extends MatchesListResponse {
  groups: {
    canTeachMe: MatchResultItem[];
    iCanTeach: MatchResultItem[];
    reciprocal: MatchResultItem[];
  };
}

export interface MatchPreferencesData {
  isDiscoverable: boolean;
  preferredCategories: string[];
  openToMentoring: boolean;
  mentoringTopics: string[];
  preferredColleges: string[];
  minMatchScore: number;
  profileVisibility: ProfileVisibility;
  interests: string[];
}

export interface SkillExchangeItem {
  id: string;
  requesterId: string;
  recipientId: string;
  sessionFormat: 'ONLINE' | 'IN_PERSON' | 'ASYNC';
  message: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED';
  direction: 'SENT' | 'RECEIVED';
  createdAt: string;
  requester: { id: string; name: string; profile: { college: string; department: string } | null };
  recipient: { id: string; name: string; profile: { college: string; department: string } | null };
  offeredSkill: { id: string; name: string; category: string };
  requestedSkill: { id: string; name: string; category: string };
}

export interface ExchangeOpportunity {
  userId: string;
  name: string;
  college: string;
  department: string;
  offeredSkill: { id: string; name: string; category: string; proficiencyLevel: string };
  wantedSkills: Array<{ id: string; name: string }>;
  isReciprocal: boolean;
  reciprocalMatch: { myOfferedSkillId: string; myOfferedSkillName: string } | null;
}

export interface ConnectionPeerItem {
  connectionId: string;
  connectedAt: string;
  user: {
    id: string;
    name: string;
    college: string;
    department: string;
    bio: string | null;
    knownSkills: Array<{ id: string; name: string; proficiencyLevel: string }>;
  };
}

export interface DomainRecommendationSkill {
  skillId: string;
  name: string;
  category: string;
  description: string | null;
  alreadyLearning: boolean;
  reason: string;
}

export interface DomainRecommendationPeer {
  userId: string;
  name: string;
  college: string;
  department: string;
  openToMentoring: boolean;
  mentoringTopics: string[];
  matchedSkills: string[];
  domainScore: number;
  interactionStatus: string | null;
  reason: string;
}

export interface DomainRecommendationsResponse {
  detectedDomains: string[];
  activeDomain: string;
  availableDomains: string[];
  recommendedSkills: DomainRecommendationSkill[];
  recommendedPeers: DomainRecommendationPeer[];
}

export interface ConnectionRequestItem {
  id: string;
  message: string | null;
  status: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    college: string;
    department: string;
    knownSkills: string[];
  };
}

export interface AvailableMentorItem {
  id: string;
  name: string;
  college: string;
  department: string;
  bio: string | null;
  mentoringTopics: string[];
  preferredCategories: string[];
  knownSkills: Array<{ id: string; name: string; category: string; proficiencyLevel: string }>;
  projectsCount: number;
}

export interface MentorshipGoalItem {
  id: string;
  mentorshipId: string;
  authorId: string;
  title: string;
  description: string | null;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  progressNote: string | null;
  createdAt: string;
}

export interface MentorshipItem {
  id: string;
  menteeId: string;
  mentorId: string;
  topic: string;
  learningSummary: string;
  preferredMethod: 'ONLINE_CALL' | 'ASYNC_REVIEW' | 'IN_PERSON';
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  mentorFeedback: string | null;
  availability: string | null;
  myRole: 'MENTOR' | 'MENTEE';
  createdAt: string;
  mentee: { id: string; name: string; profile: { college: string; department: string } | null };
  mentor: { id: string; name: string; profile: { college: string; department: string } | null };
  goals: MentorshipGoalItem[];
}

export interface ConversationSummary {
  id: string;
  relationshipType: string;
  lastMessageAt: string;
  unreadCount: number;
  isBlocked: boolean;
  peer: { id: string; name: string; college: string; department: string } | null;
  lastMessage: { id: string; senderId: string; body: string; createdAt: string } | null;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  sender: { id: string; name: string };
}

export interface UserProfile {
  id: string;
  userId?: string;
  college: string;
  department: string;
  bio: string | null;
  interests: string[];
  profileVisibility: ProfileVisibility;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProfileSkillItem {
  id: string;
  skillId: string;
  name: string;
  category: string;
  description: string | null;
  proficiencyLevel: ProficiencyLevel;
  skillType: SkillType;
  createdAt: string;
  updatedAt: string;
}

export interface LearningGoalItem {
  id: string;
  skillId: string;
  skillName: string;
  category: string;
  targetLevel: ProficiencyLevel;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioProjectItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  technologies: string[];
  projectUrl: string | null;
  repositoryUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AchievementItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  achievementType: AchievementType;
  evidenceUrl: string | null;
  verificationStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface FullProfileResponse {
  user: {
    id: string;
    name: string;
    email?: string;
    role: UserRole;
    createdAt: string;
    updatedAt?: string;
  };
  profile: UserProfile | null;
  skills: ProfileSkillItem[];
  learningGoals: LearningGoalItem[];
  projects: PortfolioProjectItem[];
  achievements: AchievementItem[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
  profile: UserProfile | null;
  skills?: ProfileSkillItem[];
}

export interface SkillItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  createdAt: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Array<{ path: string; message: string }>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let memoryCsrfToken: string | null = null;

export function setClientCsrfToken(token: string | null) {
  memoryCsrfToken = token;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
}

function getCsrfToken(): string | null {
  return memoryCsrfToken ?? readCookie('sf_csrf');
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    const errObj = payload?.error;
    throw new ApiError(
      response.status,
      errObj?.code ?? 'REQUEST_FAILED',
      errObj?.message ?? `Request failed with status ${response.status}`,
      errObj?.details
    );
  }

  if (payload?.data?.csrfToken) {
    setClientCsrfToken(payload.data.csrfToken);
  }

  return payload.data as T;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  college: string;
  department: string;
  bio?: string;
  interests?: string[];
  knownSkills?: string[];
  learningGoals?: string[];
}

export interface LoginPayload {
  email: string;
  password: string;
  portal?: 'student' | 'admin';
  rememberMe?: boolean;
}

export const apiService = {
  auth: {
    register: (payload: RegisterPayload) =>
      requestJson<{ user: AuthUser; csrfToken: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    login: (payload: LoginPayload) =>
      requestJson<{ user: AuthUser; csrfToken: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    logout: async () => {
      await requestJson<unknown>('/api/auth/logout', { method: 'POST' }).catch(() => null);
      setClientCsrfToken(null);
    },

    me: () => requestJson<{ user: AuthUser; csrfToken: string }>('/api/auth/me'),
  },

  skills: {
    list: (params?: { category?: string; search?: string }) => {
      const qs = new URLSearchParams();
      if (params?.category) qs.set('category', params.category);
      if (params?.search) qs.set('search', params.search);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return requestJson<{ skills: SkillItem[]; total: number }>(`/api/skills${suffix}`);
    },
    categories: () =>
      requestJson<{ categories: Array<{ name: string; skillCount: number }>; total: number }>(
        '/api/skills/categories'
      ),
  },

  profile: {
    getMe: () => requestJson<FullProfileResponse>('/api/profile/me'),

    updateMe: (payload: {
      name?: string;
      college: string;
      department: string;
      bio?: string | null;
      interests?: string[];
      profileVisibility?: ProfileVisibility;
    }) =>
      requestJson<FullProfileResponse>('/api/profile/me', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),

    getUserProfile: (userId: string) =>
      requestJson<FullProfileResponse>(`/api/users/${encodeURIComponent(userId)}/profile`),

    addSkill: (payload: {
      skillId: string;
      proficiencyLevel: ProficiencyLevel;
      skillType: SkillType;
    }) =>
      requestJson<{ skill: ProfileSkillItem }>('/api/profile/me/skills', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    updateSkill: (
      id: string,
      payload: { proficiencyLevel?: ProficiencyLevel; skillType?: SkillType }
    ) =>
      requestJson<{ skill: ProfileSkillItem }>(`/api/profile/me/skills/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),

    removeSkill: (id: string) =>
      requestJson<unknown>(`/api/profile/me/skills/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),

    addLearningGoal: (payload: {
      skillId: string;
      targetLevel: ProficiencyLevel;
      description?: string;
    }) =>
      requestJson<{ learningGoal: LearningGoalItem }>('/api/profile/me/learning-goals', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    removeLearningGoal: (id: string) =>
      requestJson<unknown>(`/api/profile/me/learning-goals/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),

    createProject: (payload: {
      title: string;
      description: string;
      technologies: string[];
      projectUrl?: string | null;
      repositoryUrl?: string | null;
    }) =>
      requestJson<{ project: PortfolioProjectItem }>('/api/profile/me/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    updateProject: (
      id: string,
      payload: {
        title?: string;
        description?: string;
        technologies?: string[];
        projectUrl?: string | null;
        repositoryUrl?: string | null;
      }
    ) =>
      requestJson<{ project: PortfolioProjectItem }>(
        `/api/profile/me/projects/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      ),

    deleteProject: (id: string) =>
      requestJson<unknown>(`/api/profile/me/projects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),

    createAchievement: (payload: {
      title: string;
      description: string;
      achievementType: AchievementType;
      evidenceUrl?: string | null;
    }) =>
      requestJson<{ achievement: AchievementItem }>('/api/profile/me/achievements', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    updateAchievement: (
      id: string,
      payload: {
        title?: string;
        description?: string;
        achievementType?: AchievementType;
        evidenceUrl?: string | null;
      }
    ) =>
      requestJson<{ achievement: AchievementItem }>(
        `/api/profile/me/achievements/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      ),

    deleteAchievement: (id: string) =>
      requestJson<unknown>(`/api/profile/me/achievements/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
  },

  matches: {
    list: (params?: {
      category?: MatchCategory;
      search?: string;
      college?: string;
      skillCategory?: string;
      proficiency?: ProficiencyLevel;
      page?: number;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params?.category) qs.set('category', params.category);
      if (params?.search) qs.set('search', params.search);
      if (params?.college) qs.set('college', params.college);
      if (params?.skillCategory) qs.set('skillCategory', params.skillCategory);
      if (params?.proficiency) qs.set('proficiency', params.proficiency);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return requestJson<MatchesListResponse>(`/api/matches${suffix}`);
    },

    skills: (params?: { search?: string; page?: number; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return requestJson<SkillMatchesResponse>(`/api/matches/skills${suffix}`);
    },

    projects: (params?: { search?: string; page?: number; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return requestJson<MatchesListResponse>(`/api/matches/projects${suffix}`);
    },

    mentors: (params?: { search?: string; page?: number; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return requestJson<MatchesListResponse>(`/api/matches/mentors${suffix}`);
    },

    domainRecommendations: (domain?: string) => {
      const suffix = domain?.trim() ? `?domain=${encodeURIComponent(domain.trim())}` : '';
      return requestJson<DomainRecommendationsResponse>(
        `/api/matches/domain-recommendations${suffix}`
      );
    },

    getByUserId: (userId: string) =>
      requestJson<{ match: MatchResultItem }>(`/api/matches/${encodeURIComponent(userId)}`),

    getPreferences: () =>
      requestJson<{ preferences: MatchPreferencesData }>('/api/matches/preferences'),

    updatePreferences: (payload: Partial<MatchPreferencesData>) =>
      requestJson<{ preferences: MatchPreferencesData }>('/api/matches/preferences', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),

    submitFeedback: (payload: {
      targetUserId: string;
      matchCategory: MatchCategory;
      helpful: boolean;
      rating?: number;
      reason?: string;
    }) =>
      requestJson<{ feedback: unknown }>('/api/matches/feedback', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    recordInteraction: (payload: {
      targetUserId: string;
      status: 'VIEWED' | 'SAVED' | 'REQUESTED' | 'DISMISSED' | 'BLOCKED';
      matchCategory?: MatchCategory | 'ALL';
      notes?: string;
    }) =>
      requestJson<{ interaction: unknown }>('/api/matches/interactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },

  exchanges: {
    list: () => requestJson<{ exchanges: SkillExchangeItem[] }>('/api/exchanges'),
    opportunities: () =>
      requestJson<{
        myKnownSkills: Array<{ id: string; name: string; category: string; proficiencyLevel: string }>;
        myWantedSkills: Array<{ id: string; name: string; category: string }>;
        opportunities: ExchangeOpportunity[];
      }>('/api/exchanges/opportunities'),
    create: (payload: {
      recipientId: string;
      offeredSkillId: string;
      requestedSkillId: string;
      sessionFormat?: 'ONLINE' | 'IN_PERSON' | 'ASYNC';
      message?: string;
    }) =>
      requestJson<{ exchange: SkillExchangeItem }>('/api/exchanges', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    updateStatus: (id: string, status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED') =>
      requestJson<{ exchange: SkillExchangeItem }>(
        `/api/exchanges/${encodeURIComponent(id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      ),
  },

  connections: {
    list: () => requestJson<{ connections: ConnectionPeerItem[] }>('/api/connections'),
    requests: () =>
      requestJson<{ received: ConnectionRequestItem[]; sent: ConnectionRequestItem[] }>(
        '/api/connections/requests'
      ),
    request: (payload: { receiverId: string; message?: string }) =>
      requestJson<{ connection: unknown }>('/api/connections/request', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    accept: (id: string) =>
      requestJson<{ connection: unknown }>(`/api/connections/${encodeURIComponent(id)}/accept`, {
        method: 'PATCH',
      }),
    decline: (id: string) =>
      requestJson<{ connection: unknown }>(`/api/connections/${encodeURIComponent(id)}/decline`, {
        method: 'PATCH',
      }),
    removeOrCancel: (id: string) =>
      requestJson<unknown>(`/api/connections/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
  },

  mentorship: {
    mentors: () => requestJson<{ mentors: AvailableMentorItem[] }>('/api/mentorship/mentors'),
    list: () => requestJson<{ mentorships: MentorshipItem[] }>('/api/mentorship'),
    request: (payload: {
      mentorId: string;
      topic: string;
      learningSummary: string;
      preferredMethod?: 'ONLINE_CALL' | 'ASYNC_REVIEW' | 'IN_PERSON';
      availability?: string;
      initialGoalTitle?: string;
    }) =>
      requestJson<{ mentorship: MentorshipItem }>('/api/mentorship/requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    updateStatus: (
      id: string,
      payload: {
        status: 'ACCEPTED' | 'DECLINED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
        mentorFeedback?: string;
        availability?: string;
      }
    ) =>
      requestJson<{ mentorship: MentorshipItem }>(
        `/api/mentorship/${encodeURIComponent(id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      ),
    addGoal: (id: string, payload: { title: string; description?: string }) =>
      requestJson<{ goal: MentorshipGoalItem }>(
        `/api/mentorship/${encodeURIComponent(id)}/goals`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    updateGoal: (
      id: string,
      goalId: string,
      payload: { status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'; progressNote?: string }
    ) =>
      requestJson<{ goal: MentorshipGoalItem }>(
        `/api/mentorship/${encodeURIComponent(id)}/goals/${encodeURIComponent(goalId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      ),
  },

  messaging: {
    listConversations: () =>
      requestJson<{ conversations: ConversationSummary[]; totalUnread: number }>(
        '/api/conversations'
      ),
    createOrGetConversation: (recipientId: string) =>
      requestJson<{ conversation: { id: string } }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ recipientId }),
      }),
    getMessages: (conversationId: string) =>
      requestJson<{
        conversation: {
          id: string;
          relationshipType: string;
          isBlocked: boolean;
          peer: { id: string; name: string; college: string; department: string } | null;
        };
        messages: ChatMessageItem[];
      }>(`/api/conversations/${encodeURIComponent(conversationId)}/messages`),
    sendMessage: (conversationId: string, body: string) =>
      requestJson<{ message: ChatMessageItem }>(
        `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body }),
        }
      ),
    markRead: (conversationId: string) =>
      requestJson<unknown>(`/api/conversations/${encodeURIComponent(conversationId)}/read`, {
        method: 'PATCH',
      }),
  },

  safety: {
    listBlocks: () =>
      requestJson<{
        blocks: Array<{
          id: string;
          blockedUserId: string;
          name: string;
          college: string;
          department: string;
          reason: string | null;
          createdAt: string;
        }>;
      }>('/api/users/me/blocks'),
    blockUser: (userId: string, reason?: string) =>
      requestJson<unknown>(`/api/users/${encodeURIComponent(userId)}/block`, {
        method: 'POST',
        body: JSON.stringify(reason ? { reason } : {}),
      }),
    unblockUser: (userId: string) =>
      requestJson<unknown>(`/api/users/${encodeURIComponent(userId)}/block`, {
        method: 'DELETE',
      }),
    submitReport: (payload: {
      reportedUserId?: string;
      conversationId?: string;
      messageId?: string;
      reason: string;
      details?: string;
    }) =>
      requestJson<{ report: unknown }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
};
