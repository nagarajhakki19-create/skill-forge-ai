export type MatchCategory =
  | 'SKILL_LEARNING'
  | 'SKILL_EXCHANGE'
  | 'PROJECT_COLLABORATION'
  | 'MENTOR'
  | 'SIMILAR_INTEREST';

export type ProficiencyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export interface MatchingWeights {
  skillCompatibility: number;
  learningGoalAlignment: number;
  projectRelevance: number;
  sharedInterests: number;
  proficiencySuitability: number;
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  skillCompatibility: 40,
  learningGoalAlignment: 25,
  projectRelevance: 20,
  sharedInterests: 10,
  proficiencySuitability: 5,
};

export interface CandidateSkillInfo {
  skillId: string;
  name: string;
  category: string;
  proficiencyLevel: ProficiencyLevel;
  skillType: 'KNOWN' | 'LEARNING';
}

export interface CandidateGoalInfo {
  skillId: string;
  name: string;
  category: string;
  targetLevel: ProficiencyLevel;
}

export interface CandidateProjectInfo {
  id: string;
  title: string;
  technologies: string[];
}

export interface MatchCandidateData {
  id: string;
  name: string;
  college: string;
  department: string;
  bio: string | null;
  interests: string[];
  profileVisibility: string;
  isDiscoverable: boolean;
  preferredCategories: string[];
  openToMentoring: boolean;
  mentoringTopics: string[];
  knownSkills: CandidateSkillInfo[];
  learningSkills: CandidateSkillInfo[];
  learningGoals: CandidateGoalInfo[];
  projects: CandidateProjectInfo[];
}

export interface ScoreBreakdown {
  skillCompatibility: number;
  learningGoalAlignment: number;
  projectRelevance: number;
  sharedInterests: number;
  proficiencySuitability: number;
  weights: MatchingWeights;
}

export interface MatchResult {
  userId: string;
  name: string;
  college: string;
  department: string;
  bio: string | null;
  interests: string[];
  knownSkills: CandidateSkillInfo[];
  learningSkills: CandidateSkillInfo[];
  learningGoals: CandidateGoalInfo[];
  projects: CandidateProjectInfo[];
  openToMentoring: boolean;
  mentoringTopics: string[];
  score: number;
  scoreBreakdown: ScoreBreakdown;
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

export interface MatchProvider {
  readonly mode: 'rule-based' | 'external-ai';
  evaluateCandidate(
    current: MatchCandidateData,
    candidate: MatchCandidateData,
    weights: MatchingWeights,
    interactionStatus: string | null
  ): MatchResult;
}
