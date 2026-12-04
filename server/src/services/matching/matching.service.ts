import { ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { getBlockedUserIds } from '../safety.service.js';
import { RuleBasedMatchProvider } from './ruleBasedProvider.js';
import {
  DEFAULT_MATCHING_WEIGHTS,
  type MatchCandidateData,
  type MatchCategory,
  type MatchingWeights,
  type MatchProvider,
  type MatchResult,
  type ProficiencyLevel,
} from './types.js';

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function toProficiency(value: string): ProficiencyLevel {
  if (value === 'BEGINNER' || value === 'ADVANCED') return value;
  return 'INTERMEDIATE';
}

const candidateSelect = {
  id: true,
  name: true,
  role: true,
  profile: {
    select: {
      college: true,
      department: true,
      bio: true,
      interests: true,
      profileVisibility: true,
    },
  },
  matchPreference: {
    select: {
      isDiscoverable: true,
      preferredCategories: true,
      openToMentoring: true,
      mentoringTopics: true,
      preferredColleges: true,
      minMatchScore: true,
    },
  },
  userSkills: {
    select: {
      proficiencyLevel: true,
      skillType: true,
      skill: {
        select: {
          id: true,
          name: true,
          category: true,
        },
      },
    },
  },
  learningGoals: {
    select: {
      targetLevel: true,
      skill: {
        select: {
          id: true,
          name: true,
          category: true,
        },
      },
    },
  },
  portfolioProjects: {
    select: {
      id: true,
      title: true,
      technologies: true,
    },
  },
} as const;

type RawUserRecord = {
  id: string;
  name: string;
  role: string;
  profile: {
    college: string;
    department: string;
    bio: string | null;
    interests: string;
    profileVisibility: string;
  } | null;
  matchPreference: {
    isDiscoverable: boolean;
    preferredCategories: string;
    openToMentoring: boolean;
    mentoringTopics: string;
    preferredColleges: string;
    minMatchScore: number;
  } | null;
  userSkills: Array<{
    proficiencyLevel: string;
    skillType: string;
    skill: { id: string; name: string; category: string };
  }>;
  learningGoals: Array<{
    targetLevel: string;
    skill: { id: string; name: string; category: string };
  }>;
  portfolioProjects: Array<{
    id: string;
    title: string;
    technologies: string;
  }>;
};

function mapUserToCandidate(u: RawUserRecord): MatchCandidateData {
  const knownSkills = u.userSkills
    .filter((us) => us.skillType === 'KNOWN')
    .map((us) => ({
      skillId: us.skill.id,
      name: us.skill.name,
      category: us.skill.category,
      proficiencyLevel: toProficiency(us.proficiencyLevel),
      skillType: 'KNOWN' as const,
    }));

  const learningSkills = u.userSkills
    .filter((us) => us.skillType === 'LEARNING')
    .map((us) => ({
      skillId: us.skill.id,
      name: us.skill.name,
      category: us.skill.category,
      proficiencyLevel: toProficiency(us.proficiencyLevel),
      skillType: 'LEARNING' as const,
    }));

  const learningGoals = u.learningGoals.map((lg) => ({
    skillId: lg.skill.id,
    name: lg.skill.name,
    category: lg.skill.category,
    targetLevel: toProficiency(lg.targetLevel),
  }));

  return {
    id: u.id,
    name: u.name,
    college: u.profile?.college ?? '',
    department: u.profile?.department ?? '',
    bio: u.profile?.bio ?? null,
    interests: parseStringArray(u.profile?.interests),
    profileVisibility: u.profile?.profileVisibility ?? 'PUBLIC',
    isDiscoverable: u.matchPreference?.isDiscoverable ?? true,
    preferredCategories: parseStringArray(u.matchPreference?.preferredCategories),
    openToMentoring: u.matchPreference?.openToMentoring ?? false,
    mentoringTopics: parseStringArray(u.matchPreference?.mentoringTopics),
    knownSkills,
    learningSkills,
    learningGoals,
    projects: u.portfolioProjects.map((p) => ({
      id: p.id,
      title: p.title,
      technologies: parseStringArray(p.technologies),
    })),
  };
}

export interface ListMatchesOptions {
  category?: MatchCategory;
  search?: string;
  college?: string;
  skillCategory?: string;
  proficiency?: ProficiencyLevel;
  minScore?: number;
  page?: number;
  limit?: number;
  includeZeroScore?: boolean;
  weights?: MatchingWeights;
}

function inferDomainsFromText(text: string): string[] {
  const t = text.toLowerCase();
  const out: string[] = [];
  if (/(ai|ml|machine learning|deep learning|pytorch|llm|nlp|data science|data|python|analytics|vision)/i.test(t)) {
    out.push('AI & Data');
  }
  if (/(frontend|react|tailwind|css|ui\b|next\.?js|angular|vue|html|web design)/i.test(t)) {
    out.push('Frontend');
  }
  if (/(backend|api|fastapi|node|express|sql|database|microservice|cloud|server|distributed)/i.test(t)) {
    out.push('Backend');
  }
  if (/(web|full[- ]?stack|systems|typescript|javascript|rust|cse|computer science|computer engineering|information science|software)/i.test(t)) {
    out.push('Web & Systems');
  }
  if (/(design|figma|ux\b|ui\/ux|prototyp|human[- ]?centered)/i.test(t)) {
    out.push('Design');
  }
  if (/(product|strategy|roadmap|pm\b|venture|growth)/i.test(t)) {
    out.push('Product');
  }
  return out;
}

export class MatchingService {
  private readonly provider: MatchProvider;

  constructor(provider: MatchProvider = new RuleBasedMatchProvider()) {
    this.provider = provider;
  }

  private async getBlockedAndDismissedSets(userId: string) {
    const [interactions, blockedIds] = await Promise.all([
      prisma.matchInteraction.findMany({
        where: {
          OR: [{ userId }, { targetUserId: userId, status: 'BLOCKED' }],
        },
        select: {
          userId: true,
          targetUserId: true,
          status: true,
        },
      }),
      getBlockedUserIds(userId),
    ]);

    const excludedIds = new Set<string>(blockedIds);
    const statusByTarget = new Map<string, string>();

    for (const row of interactions) {
      if (row.status === 'BLOCKED') {
        if (row.userId === userId) excludedIds.add(row.targetUserId);
        if (row.targetUserId === userId) excludedIds.add(row.userId);
      } else if (row.userId === userId) {
        if (row.status === 'DISMISSED') {
          excludedIds.add(row.targetUserId);
        } else {
          statusByTarget.set(row.targetUserId, row.status);
        }
      }
    }

    return { excludedIds, statusByTarget };
  }

  public async getMatchesForUser(userId: string, options: ListMatchesOptions = {}) {
    const weights = options.weights ?? DEFAULT_MATCHING_WEIGHTS;
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;

    const currentUserRaw = await prisma.user.findUnique({
      where: { id: userId },
      select: candidateSelect,
    });
    if (!currentUserRaw) {
      throw new NotFoundError('Current user not found');
    }

    const currentUser = mapUserToCandidate(currentUserRaw);
    const { excludedIds, statusByTarget } = await this.getBlockedAndDismissedSets(userId);
    excludedIds.add(userId);

    const candidatesRaw = await prisma.user.findMany({
      where: {
        id: { notIn: Array.from(excludedIds) },
        role: 'STUDENT',
        profile: {
          is: {
            profileVisibility: 'PUBLIC',
          },
        },
        OR: [
          { matchPreference: { is: null } },
          { matchPreference: { is: { isDiscoverable: true } } },
        ],
      },
      select: candidateSelect,
    });

    let matches: MatchResult[] = candidatesRaw.map((raw) =>
      this.provider.evaluateCandidate(
        currentUser,
        mapUserToCandidate(raw),
        weights,
        statusByTarget.get(raw.id) ?? null
      )
    );

    const effectiveMinScore =
      options.minScore ?? currentUserRaw.matchPreference?.minMatchScore ?? 0;

    const hasCurrentProfileSignals =
      currentUser.knownSkills.length > 0 ||
      currentUser.learningSkills.length > 0 ||
      currentUser.learningGoals.length > 0 ||
      currentUser.interests.length > 0 ||
      currentUser.projects.length > 0;

    matches = matches.filter((m) => {
      if (!options.includeZeroScore && hasCurrentProfileSignals && m.score === 0) {
        return false;
      }
      if (!options.includeZeroScore && !hasCurrentProfileSignals && m.score === 0) {
        return false;
      }
      if (m.score < effectiveMinScore) return false;

      if (options.category && !m.categories.includes(options.category)) {
        return false;
      }
      if (
        options.college &&
        m.college.toLowerCase() !== options.college.trim().toLowerCase()
      ) {
        return false;
      }
      if (options.skillCategory) {
        const targetCat = options.skillCategory.trim().toLowerCase();
        const hasSkillCat =
          m.knownSkills.some((s) => s.category.toLowerCase() === targetCat) ||
          m.learningSkills.some((s) => s.category.toLowerCase() === targetCat);
        if (!hasSkillCat) return false;
      }
      if (options.proficiency) {
        const hasLevel = m.knownSkills.some((s) => s.proficiencyLevel === options.proficiency);
        if (!hasLevel) return false;
      }
      if (options.search) {
        const q = options.search.trim().toLowerCase();
        const haystack = [
          m.name,
          m.college,
          m.department,
          m.bio ?? '',
          ...m.interests,
          ...m.knownSkills.map((s) => s.name),
          ...m.learningSkills.map((s) => s.name),
          ...m.learningGoals.map((g) => g.name),
          ...m.mentoringTopics,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    matches.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    const total = matches.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paginated = matches.slice(offset, offset + limit);

    return {
      matches: paginated,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      meta: {
        providerMode: this.provider.mode,
        weights,
        profileHasSignals: hasCurrentProfileSignals,
      },
    };
  }

  public async getMatchDetailForTarget(
    currentUserId: string,
    targetUserId: string,
    weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS
  ) {
    if (currentUserId === targetUserId) {
      throw new ForbiddenError('Cannot compute a match against yourself');
    }

    const { excludedIds, statusByTarget } = await this.getBlockedAndDismissedSets(currentUserId);
    if (excludedIds.has(targetUserId)) {
      throw new ForbiddenError('This user is blocked or dismissed');
    }

    const [currentRaw, targetRaw] = await Promise.all([
      prisma.user.findUnique({ where: { id: currentUserId }, select: candidateSelect }),
      prisma.user.findUnique({ where: { id: targetUserId }, select: candidateSelect }),
    ]);

    if (!currentRaw || !targetRaw || !targetRaw.profile) {
      throw new NotFoundError('Target student profile not found');
    }

    if (targetRaw.profile.profileVisibility !== 'PUBLIC') {
      throw new ForbiddenError('This student profile is not publicly discoverable');
    }

    if (targetRaw.matchPreference && !targetRaw.matchPreference.isDiscoverable) {
      throw new ForbiddenError('This student has opted out of match discovery');
    }

    return this.provider.evaluateCandidate(
      mapUserToCandidate(currentRaw),
      mapUserToCandidate(targetRaw),
      weights,
      statusByTarget.get(targetUserId) ?? null
    );
  }

  public async getPreferences(userId: string) {
    const [pref, profile] = await Promise.all([
      prisma.matchPreference.findUnique({ where: { userId } }),
      prisma.profile.findUnique({
        where: { userId },
        select: { profileVisibility: true, interests: true },
      }),
    ]);

    return {
      isDiscoverable: pref?.isDiscoverable ?? true,
      preferredCategories: parseStringArray(pref?.preferredCategories),
      openToMentoring: pref?.openToMentoring ?? false,
      mentoringTopics: parseStringArray(pref?.mentoringTopics),
      preferredColleges: parseStringArray(pref?.preferredColleges),
      minMatchScore: pref?.minMatchScore ?? 0,
      profileVisibility: profile?.profileVisibility ?? 'PUBLIC',
      interests: parseStringArray(profile?.interests),
    };
  }

  public async updatePreferences(
    userId: string,
    input: {
      isDiscoverable?: boolean;
      preferredCategories?: string[];
      openToMentoring?: boolean;
      mentoringTopics?: string[];
      preferredColleges?: string[];
      minMatchScore?: number;
      profileVisibility?: 'PUBLIC' | 'CONNECTIONS_ONLY' | 'PRIVATE';
      interests?: string[];
    }
  ) {
    await prisma.$transaction(async (tx) => {
      await tx.matchPreference.upsert({
        where: { userId },
        update: {
          isDiscoverable: input.isDiscoverable,
          preferredCategories: input.preferredCategories
            ? JSON.stringify(input.preferredCategories)
            : undefined,
          openToMentoring: input.openToMentoring,
          mentoringTopics: input.mentoringTopics
            ? JSON.stringify(input.mentoringTopics)
            : undefined,
          preferredColleges: input.preferredColleges
            ? JSON.stringify(input.preferredColleges)
            : undefined,
          minMatchScore: input.minMatchScore,
        },
        create: {
          userId,
          isDiscoverable: input.isDiscoverable ?? true,
          preferredCategories: JSON.stringify(input.preferredCategories ?? []),
          openToMentoring: input.openToMentoring ?? false,
          mentoringTopics: JSON.stringify(input.mentoringTopics ?? []),
          preferredColleges: JSON.stringify(input.preferredColleges ?? []),
          minMatchScore: input.minMatchScore ?? 0,
        },
      });

      if (input.profileVisibility !== undefined || input.interests !== undefined) {
        const existingProfile = await tx.profile.findUnique({ where: { userId } });
        if (existingProfile) {
          await tx.profile.update({
            where: { userId },
            data: {
              profileVisibility: input.profileVisibility,
              interests: input.interests ? JSON.stringify(input.interests) : undefined,
            },
          });
        }
      }
    });

    return this.getPreferences(userId);
  }

  public async submitFeedback(
    userId: string,
    input: {
      targetUserId: string;
      matchCategory: MatchCategory;
      helpful: boolean;
      rating?: number;
      reason?: string;
    }
  ) {
    if (userId === input.targetUserId) {
      throw new ForbiddenError('Cannot submit match feedback for yourself');
    }

    const target = await prisma.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true },
    });
    if (!target) {
      throw new NotFoundError('Target student not found');
    }

    // Recompute score server-side so client cannot forge scores
    let computedScore = 0;
    try {
      const evaluated = await this.getMatchDetailForTarget(userId, input.targetUserId);
      computedScore = evaluated.score;
    } catch {
      computedScore = 0;
    }

    const feedback = await prisma.matchFeedback.upsert({
      where: {
        userId_targetUserId_matchCategory: {
          userId,
          targetUserId: input.targetUserId,
          matchCategory: input.matchCategory,
        },
      },
      update: {
        helpful: input.helpful,
        rating: input.rating ?? null,
        reason: input.reason?.trim() || null,
        computedScore,
      },
      create: {
        userId,
        targetUserId: input.targetUserId,
        matchCategory: input.matchCategory,
        helpful: input.helpful,
        rating: input.rating ?? null,
        reason: input.reason?.trim() || null,
        computedScore,
      },
    });

    return feedback;
  }

  public async recordInteraction(
    userId: string,
    input: {
      targetUserId: string;
      status: 'VIEWED' | 'SAVED' | 'REQUESTED' | 'DISMISSED' | 'BLOCKED';
      matchCategory?: MatchCategory | 'ALL';
      notes?: string;
    }
  ) {
    if (userId === input.targetUserId) {
      throw new ForbiddenError('Cannot record a match interaction with yourself');
    }

    const target = await prisma.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true },
    });
    if (!target) {
      throw new NotFoundError('Target student not found');
    }

    return prisma.matchInteraction.upsert({
      where: {
        userId_targetUserId: {
          userId,
          targetUserId: input.targetUserId,
        },
      },
      update: {
        status: input.status,
        matchCategory: input.matchCategory ?? 'ALL',
        notes: input.notes?.trim() || null,
      },
      create: {
        userId,
        targetUserId: input.targetUserId,
        status: input.status,
        matchCategory: input.matchCategory ?? 'ALL',
        notes: input.notes?.trim() || null,
      },
    });
  }

  public async getDomainRecommendationsForUser(userId: string, requestedDomain?: string) {
    const [currentUserRaw, allSkills] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: candidateSelect,
      }),
      prisma.skill.findMany({
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, category: true, description: true },
      }),
    ]);

    if (!currentUserRaw) {
      throw new NotFoundError('Current user not found');
    }

    const currentUser = mapUserToCandidate(currentUserRaw);
    const canonicalDomains = Array.from(
      new Set(allSkills.map((s) => s.category).filter((c) => c && c !== 'Domain Skill'))
    );

    const domainScores = new Map<string, number>();
    const bumpDomain = (domain: string, weight: number) => {
      if (!domain || domain === 'Domain Skill') return;
      domainScores.set(domain, (domainScores.get(domain) ?? 0) + weight);
    };

    for (const cat of currentUser.preferredCategories) bumpDomain(cat, 5);
    for (const sk of currentUser.knownSkills) {
      bumpDomain(sk.category, 4);
      for (const inf of inferDomainsFromText(sk.name)) bumpDomain(inf, 2);
    }
    for (const lg of [...currentUser.learningGoals, ...currentUser.learningSkills]) {
      bumpDomain(lg.category, 5);
      for (const inf of inferDomainsFromText(lg.name)) bumpDomain(inf, 4);
    }
    for (const interest of currentUser.interests) {
      for (const inf of inferDomainsFromText(interest)) bumpDomain(inf, 3);
    }
    for (const inf of inferDomainsFromText(currentUser.department)) {
      bumpDomain(inf, 2);
    }

    const detectedDomains = Array.from(domainScores.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([d]) => d);

    const activeDomain =
      requestedDomain && canonicalDomains.includes(requestedDomain)
        ? requestedDomain
        : detectedDomains[0] ?? canonicalDomains[0] ?? 'AI & Data';

    const knownSkillIds = new Set(currentUser.knownSkills.map((s) => s.skillId));
    const learningSkillIds = new Set([
      ...currentUser.learningSkills.map((s) => s.skillId),
      ...currentUser.learningGoals.map((g) => g.skillId),
    ]);

    const domainSkills = allSkills.filter(
      (s) => s.category === activeDomain && !knownSkillIds.has(s.id)
    );
    const recommendedSkills = domainSkills.slice(0, 6).map((s) => {
      const alreadyLearning = learningSkillIds.has(s.id);
      const hasFoundationInDomain = currentUser.knownSkills.some(
        (ks) => ks.category === activeDomain
      );
      return {
        skillId: s.id,
        name: s.name,
        category: s.category,
        description: s.description,
        alreadyLearning,
        reason: alreadyLearning
          ? `Already in your ${activeDomain} learning goals — find mentors or exchange peers below.`
          : hasFoundationInDomain
            ? `Next step in ${activeDomain} building on your existing domain skills.`
            : `Core ${activeDomain} skill recommended for your domain track.`,
      };
    });

    const { excludedIds, statusByTarget } = await this.getBlockedAndDismissedSets(userId);
    excludedIds.add(userId);

    const candidatesRaw = await prisma.user.findMany({
      where: {
        id: { notIn: Array.from(excludedIds) },
        role: 'STUDENT',
        profile: { is: { profileVisibility: 'PUBLIC' } },
        OR: [
          { matchPreference: { is: null } },
          { matchPreference: { is: { isDiscoverable: true } } },
        ],
      },
      select: candidateSelect,
    });

    const scoredPeers = candidatesRaw
      .map((raw) => {
        const c = mapUserToCandidate(raw);
        const skillsInDomain = c.knownSkills.filter((s) => s.category === activeDomain);
        const prefersDomain = c.preferredCategories.some(
          (cat) => cat.toLowerCase() === activeDomain.toLowerCase()
        );
        const textDomains = inferDomainsFromText(
          [c.department, ...c.interests, ...c.mentoringTopics].join(' ')
        );
        const topicAligned = textDomains.includes(activeDomain);

        if (skillsInDomain.length === 0 && !prefersDomain && !topicAligned) {
          return null;
        }

        const evalRes = this.provider.evaluateCandidate(
          currentUser,
          c,
          DEFAULT_MATCHING_WEIGHTS,
          statusByTarget.get(c.id) ?? null
        );

        const domainAlignmentScore = Math.min(
          100,
          Math.max(
            evalRes.score,
            40 +
              skillsInDomain.length * 15 +
              (c.openToMentoring ? 15 : 0) +
              (prefersDomain ? 10 : 0)
          )
        );

        const highlightSkills = (
          skillsInDomain.length > 0 ? skillsInDomain : c.knownSkills
        )
          .slice(0, 4)
          .map((s) => s.name);

        const reason = c.openToMentoring
          ? `${activeDomain} mentor · Specializes in ${highlightSkills.join(', ') || c.department}`
          : `Active in ${activeDomain} · Knows ${highlightSkills.join(', ') || c.department}`;

        return {
          userId: c.id,
          name: c.name,
          college: c.college,
          department: c.department,
          openToMentoring: c.openToMentoring,
          mentoringTopics: c.mentoringTopics,
          matchedSkills: highlightSkills,
          domainScore: domainAlignmentScore,
          interactionStatus: evalRes.interactionStatus,
          reason,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort(
        (a, b) =>
          b.domainScore - a.domainScore ||
          Number(b.openToMentoring) - Number(a.openToMentoring) ||
          a.name.localeCompare(b.name)
      )
      .slice(0, 6);

    return {
      detectedDomains,
      activeDomain,
      availableDomains: canonicalDomains,
      recommendedSkills,
      recommendedPeers: scoredPeers,
    };
  }
}

export const matchingService = new MatchingService();
