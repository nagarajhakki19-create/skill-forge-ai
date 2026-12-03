/**
 * SkillForge AI — Frontend API Service Structure
 *
 * NOTE: No backend or database is connected yet.
 * All methods currently return clearly marked mock/prototype data
 * so frontend navigation and interactions can be evaluated safely.
 */

export interface MockApiResponse<T> {
  data: T;
  isMock: true;
  source: 'stitch-prototype-mock';
}

function mockResponse<T>(data: T): Promise<MockApiResponse<T>> {
  return Promise.resolve({
    data,
    isMock: true,
    source: 'stitch-prototype-mock',
  });
}

export const apiService = {
  auth: {
    loginStudent: (email: string) =>
      mockResponse({ authenticated: true, role: 'student', email, note: 'Mock auth only — no real session' }),
    registerStudent: (payload: { name: string; email: string }) =>
      mockResponse({ registered: true, ...payload, note: 'Mock registration only — not persisted' }),
  },
  matching: {
    getSkillMatches: () =>
      mockResponse([
        { id: 'm1', name: 'Aarav Sharma', matchScore: 96, offers: ['PyTorch', 'FastAPI'], seeks: ['React', 'Tailwind'] },
        { id: 'm2', name: 'Maya Lin', matchScore: 92, offers: ['Figma', 'UX Research'], seeks: ['TypeScript', 'Node.js'] },
      ]),
  },
  events: {
    listEvents: () =>
      mockResponse([
        { id: 'ev1', title: 'Neural Horizon Hackathon 2026', date: '2026-12-18', mode: 'Hybrid' },
        { id: 'ev2', title: 'AI Safety & Red-Teaming Sprint', date: '2026-12-22', mode: 'Online' },
      ]),
  },
  admin: {
    getOverviewStats: () =>
      mockResponse({
        totalStudents: 2480,
        activeTeams: 312,
        verifiedProofs: 1840,
        pendingModeration: 14,
      }),
  },
};
