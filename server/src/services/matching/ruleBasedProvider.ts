import {
  type CandidateSkillInfo,
  type MatchCandidateData,
  type MatchCategory,
  type MatchingWeights,
  type MatchProvider,
  type MatchResult,
  type ProficiencyLevel,
} from './types.js';

const LEVEL_RANK: Record<ProficiencyLevel, number> = {
  BEGINNER: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
};

function norm(value: string): string {
  return value.trim().toLowerCase();
}

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = norm(v);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(v.trim());
  }
  return out;
}

function buildWantedMap(user: MatchCandidateData): Map<string, { name: string; targetLevel: ProficiencyLevel; isExplicitGoal: boolean }> {
  const map = new Map<string, { name: string; targetLevel: ProficiencyLevel; isExplicitGoal: boolean }>();
  for (const s of user.learningSkills) {
    map.set(norm(s.name), {
      name: s.name,
      targetLevel: s.proficiencyLevel,
      isExplicitGoal: false,
    });
  }
  for (const g of user.learningGoals) {
    map.set(norm(g.name), {
      name: g.name,
      targetLevel: g.targetLevel,
      isExplicitGoal: true,
    });
  }
  return map;
}

function buildKnownMap(user: MatchCandidateData): Map<string, CandidateSkillInfo> {
  const map = new Map<string, CandidateSkillInfo>();
  for (const s of user.knownSkills) {
    map.set(norm(s.name), s);
  }
  return map;
}

function computeSuitability(
  teacherLevel: ProficiencyLevel,
  learnerTarget: ProficiencyLevel
): number {
  const gap = LEVEL_RANK[teacherLevel] - LEVEL_RANK[learnerTarget];
  if (teacherLevel === 'ADVANCED') return 1.0;
  if (teacherLevel === 'INTERMEDIATE' && gap >= 0) return 0.9;
  if (teacherLevel === 'INTERMEDIATE') return 0.7;
  if (gap >= 0) return 0.5;
  return 0.15;
}

export class RuleBasedMatchProvider implements MatchProvider {
  public readonly mode = 'rule-based' as const;

  public evaluateCandidate(
    current: MatchCandidateData,
    candidate: MatchCandidateData,
    weights: MatchingWeights,
    interactionStatus: string | null
  ): MatchResult {
    const currentKnown = buildKnownMap(current);
    const currentWanted = buildWantedMap(current);
    const candidateKnown = buildKnownMap(candidate);
    const candidateWanted = buildWantedMap(candidate);

    const canTeachMe: string[] = [];
    const iCanTeach: string[] = [];
    const suitabilitySamples: number[] = [];
    let explicitGoalMatches = 0;

    // 1. Skills candidate can teach current user
    for (const [key, wanted] of currentWanted.entries()) {
      const match = candidateKnown.get(key);
      if (match) {
        canTeachMe.push(match.name);
        suitabilitySamples.push(computeSuitability(match.proficiencyLevel, wanted.targetLevel));
        if (wanted.isExplicitGoal) {
          explicitGoalMatches += 1;
        }
      }
    }

    // 2. Skills current user can teach candidate
    for (const [key, wanted] of candidateWanted.entries()) {
      const match = currentKnown.get(key);
      if (match) {
        iCanTeach.push(match.name);
        suitabilitySamples.push(computeSuitability(match.proficiencyLevel, wanted.targetLevel));
      }
    }

    const isReciprocal = canTeachMe.length > 0 && iCanTeach.length > 0;

    // 3. Shared learning goals / wanted skills
    const sharedLearningGoals: string[] = [];
    for (const [key, wanted] of currentWanted.entries()) {
      if (candidateWanted.has(key)) {
        sharedLearningGoals.push(wanted.name);
      }
    }

    // 4. Shared interests & preferred collaboration categories
    const currentInterestSet = new Map<string, string>();
    for (const item of [...current.interests, ...current.preferredCategories]) {
      const k = norm(item);
      if (k && !currentInterestSet.has(k)) currentInterestSet.set(k, item);
    }
    const candidateInterestKeys = new Set(
      [...candidate.interests, ...candidate.preferredCategories].map(norm).filter(Boolean)
    );
    const sharedInterests: string[] = [];
    for (const [k, label] of currentInterestSet.entries()) {
      if (candidateInterestKeys.has(k)) {
        sharedInterests.push(label);
      }
    }

    // 5. Project collaboration complementarity (strictly avoid rewarding identical unrelated skills)
    const currentProjectTechs = new Set(
      current.projects.flatMap((p) => p.technologies.map(norm)).filter(Boolean)
    );
    const currentPrefCats = new Set(current.preferredCategories.map(norm).filter(Boolean));
    const candidateProjectTechs = new Set(
      candidate.projects.flatMap((p) => p.technologies.map(norm)).filter(Boolean)
    );

    const complementarySkills: string[] = [];
    for (const skill of candidate.knownSkills) {
      const skillKey = norm(skill.name);
      const catKey = norm(skill.category);
      const alreadyStrong =
        currentKnown.has(skillKey) &&
        LEVEL_RANK[currentKnown.get(skillKey)!.proficiencyLevel] >= LEVEL_RANK.INTERMEDIATE;

      // Complementary if candidate brings a skill current user doesn't already cover strongly
      // AND it aligns with current user's project tech needs, preferred categories, or wanted skills
      const fitsProjectNeed =
        !alreadyStrong &&
        (currentProjectTechs.has(skillKey) ||
          currentPrefCats.has(catKey) ||
          currentWanted.has(skillKey));

      // Or current user has a known skill matching candidate's project tech while candidate brings a distinct category
      const distinctDomainWithSharedProject =
        !alreadyStrong &&
        current.projects.length > 0 &&
        candidate.projects.length > 0 &&
        !currentKnown.has(skillKey) &&
        (candidateProjectTechs.has(skillKey) || current.knownSkills.some((cs) => candidateProjectTechs.has(norm(cs.name))));

      if (fitsProjectNeed || distinctDomainWithSharedProject) {
        complementarySkills.push(skill.name);
      }
    }

    // 6. Mentor evaluation (requires openToMentoring + relevant expertise/topics + non-beginner depth)
    const mentorTopicMatches: string[] = [];
    const currentNeedTokens = new Set<string>([
      ...currentWanted.keys(),
      ...currentInterestSet.keys(),
    ]);
    for (const topic of candidate.mentoringTopics) {
      if (currentNeedTokens.has(norm(topic))) {
        mentorTopicMatches.push(topic);
      }
    }
    const experiencedTeachableSkills = canTeachMe.filter((skillName) => {
      const info = candidateKnown.get(norm(skillName));
      return info && LEVEL_RANK[info.proficiencyLevel] >= LEVEL_RANK.INTERMEDIATE;
    });
    const isMentorMatch =
      candidate.openToMentoring &&
      (experiencedTeachableSkills.length > 0 || mentorTopicMatches.length > 0);

    // 7. Weighted Scoring (0-100)
    // Skill compatibility (40%)
    const teachMeCoverage =
      currentWanted.size > 0
        ? Math.min(1, canTeachMe.length / Math.min(currentWanted.size, 3))
        : 0;
    const iTeachCoverage =
      candidateWanted.size > 0
        ? Math.min(1, iCanTeach.length / Math.min(candidateWanted.size, 3))
        : 0;

    let skillCompatRatio = 0;
    if (isReciprocal) {
      skillCompatRatio = 0.55 * teachMeCoverage + 0.45 * iTeachCoverage;
    } else if (canTeachMe.length > 0 || iCanTeach.length > 0) {
      skillCompatRatio = Math.min(1, 0.7 * teachMeCoverage + 0.3 * iTeachCoverage);
    }
    const skillCompatibilityScore = Number(
      (skillCompatRatio * weights.skillCompatibility).toFixed(2)
    );

    // Learning goal alignment (25%)
    const totalCurrentGoals = Math.max(current.learningGoals.length, currentWanted.size);
    let goalAlignmentRatio = 0;
    if (totalCurrentGoals > 0) {
      const directGoalFactor = Math.min(
        1,
        (explicitGoalMatches + canTeachMe.length * 0.6 + mentorTopicMatches.length * 0.5) /
          Math.min(totalCurrentGoals, 3)
      );
      const sharedGoalFactor = Math.min(
        1,
        sharedLearningGoals.length / Math.min(totalCurrentGoals, 3)
      );
      goalAlignmentRatio = Math.min(1, Math.max(directGoalFactor, sharedGoalFactor * 0.65));
    } else if (mentorTopicMatches.length > 0) {
      goalAlignmentRatio = 0.4;
    }
    const learningGoalAlignmentScore = Number(
      (goalAlignmentRatio * weights.learningGoalAlignment).toFixed(2)
    );

    // Project relevance (20%)
    let projectRelevanceRatio = 0;
    if (complementarySkills.length > 0) {
      projectRelevanceRatio = Math.min(1, complementarySkills.length / 2);
      if (current.projects.length > 0 && candidate.projects.length > 0) {
        projectRelevanceRatio = Math.min(1, projectRelevanceRatio + 0.25);
      }
    }
    const projectRelevanceScore = Number(
      (projectRelevanceRatio * weights.projectRelevance).toFixed(2)
    );

    // Shared interests (10%)
    let sharedInterestRatio = 0;
    if (sharedInterests.length > 0) {
      sharedInterestRatio = Math.min(1, sharedInterests.length / 2);
    }
    const sharedInterestsScore = Number(
      (sharedInterestRatio * weights.sharedInterests).toFixed(2)
    );

    // Proficiency suitability (5%) — only awarded when an actual skill/goal/mentor signal exists
    let proficiencyRatio = 0;
    if (suitabilitySamples.length > 0) {
      const avg =
        suitabilitySamples.reduce((acc, v) => acc + v, 0) / suitabilitySamples.length;
      proficiencyRatio = avg;
    } else if (isMentorMatch) {
      proficiencyRatio = 0.8;
    }
    const proficiencySuitabilityScore = Number(
      (proficiencyRatio * weights.proficiencySuitability).toFixed(2)
    );

    const hasRelevantSignal =
      canTeachMe.length > 0 ||
      iCanTeach.length > 0 ||
      complementarySkills.length > 0 ||
      sharedLearningGoals.length > 0 ||
      sharedInterests.length > 0 ||
      isMentorMatch;

    const rawTotal = hasRelevantSignal
      ? skillCompatibilityScore +
        learningGoalAlignmentScore +
        projectRelevanceScore +
        sharedInterestsScore +
        proficiencySuitabilityScore
      : 0;

    const score = Math.round(Math.min(100, Math.max(0, rawTotal)));

    // 8. Categories & Factual Explanations (only backed by actual DB fields)
    const categories: MatchCategory[] = [];
    if (isReciprocal) categories.push('SKILL_EXCHANGE');
    if (canTeachMe.length > 0) categories.push('SKILL_LEARNING');
    if (complementarySkills.length > 0) categories.push('PROJECT_COLLABORATION');
    if (isMentorMatch) categories.push('MENTOR');
    if (sharedLearningGoals.length > 0 || sharedInterests.length > 0) {
      categories.push('SIMILAR_INTEREST');
    }
    if (categories.length === 0) {
      categories.push('SIMILAR_INTEREST');
    }

    const primaryCategory: MatchCategory = isReciprocal
      ? 'SKILL_EXCHANGE'
      : canTeachMe.length > 0
        ? 'SKILL_LEARNING'
        : isMentorMatch
          ? 'MENTOR'
          : complementarySkills.length > 0
            ? 'PROJECT_COLLABORATION'
            : 'SIMILAR_INTEREST';

    const explanations: string[] = [];
    if (canTeachMe.length > 0) {
      explanations.push(
        `You want to learn ${canTeachMe.join(', ')}, and ${candidate.name} lists ${canTeachMe.join(', ')} as a known skill.`
      );
    }
    if (iCanTeach.length > 0) {
      explanations.push(
        `${candidate.name} wants to learn ${iCanTeach.join(', ')}, which you list as a known skill.`
      );
    }
    if (isReciprocal) {
      explanations.push(
        `Reciprocal skill exchange fit: you can teach ${iCanTeach.join(', ')} while learning ${canTeachMe.join(', ')}.`
      );
    }
    if (complementarySkills.length > 0) {
      explanations.push(
        `Complementary project skills: ${candidate.name} brings ${complementarySkills.join(', ')} aligned with your project or collaboration focus.`
      );
    }
    if (isMentorMatch) {
      const mentorReasons = uniqueStrings([...experiencedTeachableSkills, ...mentorTopicMatches]);
      explanations.push(
        `Your learning goals overlap with ${candidate.name}'s mentoring expertise (${mentorReasons.join(', ')}).`
      );
    }
    if (sharedLearningGoals.length > 0) {
      explanations.push(
        `Shared learning goals: you are both aiming to build skills in ${sharedLearningGoals.join(', ')}.`
      );
    }
    if (sharedInterests.length > 0) {
      explanations.push(`Shared interests: ${sharedInterests.join(', ')}.`);
    }
    if (explanations.length === 0) {
      explanations.push(
        'No overlapping learning goals, teachable skills, or project gaps found in current profile records.'
      );
    }

    return {
      userId: candidate.id,
      name: candidate.name,
      college: candidate.college,
      department: candidate.department,
      bio: candidate.bio,
      interests: candidate.interests,
      knownSkills: candidate.knownSkills,
      learningSkills: candidate.learningSkills,
      learningGoals: candidate.learningGoals,
      projects: candidate.projects,
      openToMentoring: candidate.openToMentoring,
      mentoringTopics: candidate.mentoringTopics,
      score,
      scoreBreakdown: {
        skillCompatibility: skillCompatibilityScore,
        learningGoalAlignment: learningGoalAlignmentScore,
        projectRelevance: projectRelevanceScore,
        sharedInterests: sharedInterestsScore,
        proficiencySuitability: proficiencySuitabilityScore,
        weights,
      },
      primaryCategory,
      categories,
      canTeachMe,
      iCanTeach,
      complementarySkills: uniqueStrings(complementarySkills),
      sharedLearningGoals,
      sharedInterests,
      isReciprocal,
      explanations,
      interactionStatus,
      providerMode: 'rule-based',
      disclaimer:
        'Rule-based relevance score derived from current profile data; not a guarantee of compatibility.',
    };
  }
}
