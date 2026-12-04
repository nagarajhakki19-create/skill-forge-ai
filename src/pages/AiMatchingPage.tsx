import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DomainRecommendationsPanel } from '../components/matching/DomainRecommendationsPanel';
import { StudentShell } from '../components/layout/StudentShell';
import { useAuth } from '../context/AuthContext';
import {
  ApiError,
  apiService,
  type DomainRecommendationsResponse,
  type FullProfileResponse,
  type MatchCategory,
  type MatchPreferencesData,
  type MatchResultItem,
  type ProfileVisibility,
} from '../services/api';

type HubTab = 'skills' | 'projects' | 'mentors' | 'preferences';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const AiMatchingPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as HubTab) || 'skills';

  const [activeTab, setActiveTab] = useState<HubTab>(
    ['skills', 'projects', 'mentors', 'preferences'].includes(initialTab) ? initialTab : 'skills'
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [skillMatches, setSkillMatches] = useState<MatchResultItem[]>([]);
  const [reciprocalMatches, setReciprocalMatches] = useState<MatchResultItem[]>([]);
  const [teachMeMatches, setTeachMeMatches] = useState<MatchResultItem[]>([]);
  const [iCanTeachMatches, setICanTeachMatches] = useState<MatchResultItem[]>([]);
  const [skillSubFilter, setSkillSubFilter] = useState<'all' | 'teachMe' | 'iTeach' | 'reciprocal'>(
    'all'
  );

  const [projectMatches, setProjectMatches] = useState<MatchResultItem[]>([]);
  const [mentorMatches, setMentorMatches] = useState<MatchResultItem[]>([]);
  const [myProfile, setMyProfile] = useState<FullProfileResponse | null>(null);
  const [catalogCategories, setCatalogCategories] = useState<string[]>([]);
  const [domainRecs, setDomainRecs] = useState<DomainRecommendationsResponse | null>(null);
  const [loadingDomainRecs, setLoadingDomainRecs] = useState(false);
  const selectedDomainRef = React.useRef<string | undefined>(undefined);

  // Preferences form state
  const [prefs, setPrefs] = useState<MatchPreferencesData>({
    isDiscoverable: true,
    preferredCategories: [],
    openToMentoring: false,
    mentoringTopics: [],
    preferredColleges: [],
    minMatchScore: 0,
    profileVisibility: 'PUBLIC',
    interests: [],
  });
  const [interestsInput, setInterestsInput] = useState('');
  const [topicsInput, setTopicsInput] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
  }, []);

  const loadDomainRecs = useCallback(async (domain?: string) => {
    selectedDomainRef.current = domain;
    setLoadingDomainRecs(true);
    try {
      const res = await apiService.matches.domainRecommendations(domain);
      setDomainRecs(res);
    } catch {
      // Keep matching hub usable even if domain recommendations query fails
    } finally {
      setLoadingDomainRecs(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [skillsRes, projRes, mentorRes, prefsRes, profileRes, catsRes, domRes] = await Promise.all([
        apiService.matches.skills({ limit: 30 }),
        apiService.matches.projects({ limit: 30 }),
        apiService.matches.mentors({ limit: 30 }),
        apiService.matches.getPreferences(),
        apiService.profile.getMe(),
        apiService.skills.categories(),
        apiService.matches.domainRecommendations(selectedDomainRef.current),
      ]);

      setSkillMatches(skillsRes.matches);
      setReciprocalMatches(skillsRes.groups.reciprocal);
      setTeachMeMatches(skillsRes.groups.canTeachMe);
      setICanTeachMatches(skillsRes.groups.iCanTeach);
      setProjectMatches(projRes.matches);
      setMentorMatches(mentorRes.matches);
      setMyProfile(profileRes);
      setCatalogCategories(catsRes.categories.map((c) => c.name));
      setDomainRecs(domRes);

      const p = prefsRes.preferences;
      setPrefs(p);
      setInterestsInput(p.interests.join(', '));
      setTopicsInput(p.mentoringTopics.join(', '));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load matching data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'AI Skill Matching — SkillForge AI';
    loadAll();
  }, [loadAll]);

  const switchTab = (tab: HubTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleInteraction = async (
    targetUserId: string,
    status: 'SAVED' | 'REQUESTED' | 'DISMISSED' | 'BLOCKED',
    matchCategory: MatchCategory,
    notes?: string
  ) => {
    try {
      await apiService.matches.recordInteraction({
        targetUserId,
        status,
        matchCategory,
        notes,
      });
      if (status === 'DISMISSED' || status === 'BLOCKED') {
        await loadAll();
      } else {
        const updateList = (list: MatchResultItem[]) =>
          list.map((m) => (m.userId === targetUserId ? { ...m, interactionStatus: status } : m));
        setSkillMatches(updateList);
        setProjectMatches(updateList);
        setMentorMatches(updateList);
      }
      showToast(
        status === 'REQUESTED'
          ? 'Request recorded and saved to match history.'
          : status === 'SAVED'
            ? 'Match saved.'
            : 'Match list updated.'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not record interaction.');
    }
  };

  const handleFeedback = async (item: MatchResultItem, helpful: boolean) => {
    try {
      await apiService.matches.submitFeedback({
        targetUserId: item.userId,
        matchCategory: item.primaryCategory,
        helpful,
      });
      showToast(helpful ? 'Marked match as helpful.' : 'Feedback recorded.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to save feedback.');
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const interests = interestsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const mentoringTopics = topicsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const updated = await apiService.matches.updatePreferences({
        ...prefs,
        interests,
        mentoringTopics,
      });
      setPrefs(updated.preferences);
      showToast('Match preferences saved. Refreshing recommendations...');
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const toggleCategoryPref = (cat: string) => {
    setPrefs((prev) => ({
      ...prev,
      preferredCategories: prev.preferredCategories.includes(cat)
        ? prev.preferredCategories.filter((c) => c !== cat)
        : [...prev.preferredCategories, cat],
    }));
  };

  const displayedSkillMatches =
    skillSubFilter === 'teachMe'
      ? teachMeMatches
      : skillSubFilter === 'iTeach'
        ? iCanTeachMatches
        : skillSubFilter === 'reciprocal'
          ? reciprocalMatches
          : skillMatches;

  const topReciprocal = reciprocalMatches[0] ?? null;

  return (
    <StudentShell
      headerRight={
        <Link
          to="/explore-students"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm hover:border-cyan"
        >
          <span className="material-symbols-outlined text-[16px] text-cyan">travel_explore</span>
          <span>Discover All</span>
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg pb-24 max-w-7xl w-full mx-auto flex flex-col gap-6">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-display-md-mobile md:text-display-md text-on-surface">
              Your Next Learning Partner Is One Connection Away.
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant mt-1">
              Explainable rule-based matching across skills, projects, mentorship, and learning goals.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-surface-container border border-outline-variant font-mono text-label-sm text-cyan">
            Engine: Rule-Based (0–100)
          </span>
        </section>

        {/* Overview KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
            <p className="font-display text-headline-lg text-on-surface tabular-nums">
              {skillMatches.length}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">Skill Matches</p>
          </div>
          <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
            <p className="font-display text-headline-lg text-cyan tabular-nums">
              {reciprocalMatches.length}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">Reciprocal Exchanges</p>
          </div>
          <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
            <p className="font-display text-headline-lg text-on-primary-container tabular-nums">
              {mentorMatches.length}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">Mentor Matches</p>
          </div>
          <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
            <p className="font-display text-headline-lg text-cyan tabular-nums">
              {projectMatches.length}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">Project Collaborators</p>
          </div>
        </section>

        {/* Domain-Based Recommendations */}
        <DomainRecommendationsPanel
          data={domainRecs}
          loading={loadingDomainRecs}
          onSelectDomain={(dom) => loadDomainRecs(dom)}
          onUpdated={loadAll}
          onNotify={showToast}
        />

        {/* Primary Module Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist">
          {(
            [
              { id: 'skills', label: 'Skill Matches', icon: 'swap_horiz' },
              { id: 'projects', label: 'Project Matches', icon: 'folder_managed' },
              { id: 'mentors', label: 'Mentor Matches', icon: 'school' },
              { id: 'preferences', label: 'Match Preferences', icon: 'tune' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => switchTab(t.id)}
              className={
                activeTab === t.id
                  ? 'inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md'
                  : 'inline-flex items-center gap-2 px-4 py-2 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-md'
              }
            >
              <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {loading && (
          <div className="p-8 rounded-xl bg-surface-container border border-outline-variant flex items-center justify-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan animate-pulse" />
            <span className="font-label text-on-surface-variant">Computing match scores...</span>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl bg-error-container border border-error/50 p-5 flex items-center justify-between">
            <span className="font-body text-body-md text-on-error-container">{error}</span>
            <button
              type="button"
              onClick={loadAll}
              className="px-3.5 py-2 rounded bg-surface-container text-on-surface font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        )}

        {/* TAB 1: SKILL MATCHES */}
        {!loading && !error && activeTab === 'skills' && (
          <div className="flex flex-col gap-6">
            {topReciprocal && (
              <section className="bg-surface-container border border-electric-violet/50 rounded-xl p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-cyan text-[20px]">
                      swap_horiz
                    </span>
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Top Reciprocal Skill Exchange
                    </h2>
                  </div>
                  <span className="font-mono text-label-sm text-cyan bg-secondary-container px-2.5 py-0.5 rounded-full">
                    {topReciprocal.score}/100 Fit
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-4 bg-surface-container-low border border-outline-variant rounded-lg p-4">
                    <p className="font-headline text-title-md text-on-surface">
                      {user?.name} (You)
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">
                      Can teach: {topReciprocal.iCanTeach.join(', ')}
                    </p>
                    <p className="font-body text-body-sm text-cyan mt-0.5">
                      Wants to learn: {topReciprocal.canTeachMe.join(', ')}
                    </p>
                  </div>

                  <div className="md:col-span-4 flex flex-col items-center justify-center gap-2 py-2">
                    <span className="font-label text-label-sm text-on-primary-container bg-primary-container px-3 py-1 rounded-full">
                      {topReciprocal.iCanTeach[0]} →
                    </span>
                    <span className="font-label text-label-sm text-on-secondary-container bg-secondary-container px-3 py-1 rounded-full">
                      ← {topReciprocal.canTeachMe[0]}
                    </span>
                  </div>

                  <div className="md:col-span-4 bg-surface-container-low border border-cyan/50 rounded-lg p-4">
                    <p className="font-headline text-title-md text-on-surface">
                      {topReciprocal.name}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">
                      {topReciprocal.college} · {topReciprocal.department}
                    </p>
                    <Link
                      to={`/users/${topReciprocal.userId}/profile`}
                      className="inline-block mt-2 font-label text-label-sm text-cyan hover:underline"
                    >
                      View Profile →
                    </Link>
                  </div>
                </div>
              </section>
            )}

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: `All Skill Matches (${skillMatches.length})` },
                  { id: 'teachMe', label: `Can Teach Me (${teachMeMatches.length})` },
                  { id: 'iTeach', label: `Want Skills I Know (${iCanTeachMatches.length})` },
                  { id: 'reciprocal', label: `Reciprocal (${reciprocalMatches.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSkillSubFilter(f.id)}
                  className={
                    skillSubFilter === f.id
                      ? 'px-3.5 py-1.5 rounded-full bg-primary-container border border-electric-violet text-on-primary-container font-label text-label-sm'
                      : 'px-3.5 py-1.5 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm'
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>

            {displayedSkillMatches.length === 0 ? (
              <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center flex flex-col items-center gap-3">
                <p className="font-headline text-title-md text-on-surface">
                  No skill matches in this view yet
                </p>
                <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                  Add skills you know and skills you want to learn in your profile so we can identify peer learning and reciprocal exchanges.
                </p>
                <Link
                  to="/student/profile"
                  className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
                >
                  Manage Profile Skills
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {displayedSkillMatches.map((item) => (
                  <article
                    key={item.userId}
                    className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-headline text-title-md">
                            {getInitials(item.name)}
                          </div>
                          <div>
                            <h3 className="font-headline text-title-md text-on-surface">
                              {item.name}
                            </h3>
                            <p className="font-body text-body-sm text-on-surface-variant">
                              {item.college} · {item.department}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-mono text-label-sm">
                          {item.score}/100 {item.isReciprocal ? '· Reciprocal' : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {item.canTeachMe.map((s) => (
                          <span
                            key={`tm-${s}`}
                            className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm"
                          >
                            Teaches you: {s}
                          </span>
                        ))}
                        {item.iCanTeach.map((s) => (
                          <span
                            key={`it-${s}`}
                            className="px-2 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm"
                          >
                            Wants from you: {s}
                          </span>
                        ))}
                      </div>

                      <div className="rounded-md bg-surface-container-low border border-outline-variant p-3.5">
                        <p className="font-label text-label-sm text-cyan mb-1">
                          Why this match is suggested
                        </p>
                        <ul className="space-y-1 font-body text-body-sm text-on-surface-variant">
                          {item.explanations.map((exp, idx) => (
                            <li key={idx}>{exp}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                      <Link
                        to={`/users/${item.userId}/profile`}
                        className="px-3.5 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm hover:border-cyan"
                      >
                        View Profile
                      </Link>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleFeedback(item, true)}
                          className="px-2.5 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-cyan font-label text-label-sm"
                        >
                          Helpful
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleInteraction(item.userId, 'REQUESTED', item.primaryCategory)
                          }
                          disabled={item.interactionStatus === 'REQUESTED'}
                          className="px-3.5 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet disabled:opacity-60"
                        >
                          {item.interactionStatus === 'REQUESTED'
                            ? 'Requested'
                            : 'Request Skill Exchange'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PROJECT MATCHES */}
        {!loading && !error && activeTab === 'projects' && (
          <div className="flex flex-col gap-5">
            <div className="bg-surface-container border border-outline-variant rounded-xl p-5 flex flex-col gap-2">
              <h2 className="font-headline text-title-lg text-on-surface">
                Your Project Stack &amp; Collaboration Context
              </h2>
              {myProfile && myProfile.projects.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {myProfile.projects.map((p) => (
                    <span
                      key={p.id}
                      className="px-3 py-1 rounded-lg bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface"
                    >
                      <strong>{p.title}</strong>:{' '}
                      {p.technologies.length > 0 ? p.technologies.join(', ') : 'No tech tags'}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Add portfolio projects or preferred collaboration categories to refine complementary teammate recommendations.
                </p>
              )}
            </div>

            {projectMatches.length === 0 ? (
              <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center">
                <p className="font-headline text-title-md text-on-surface">
                  No complementary project collaborators found yet
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  List technologies on your portfolio projects or select collaboration categories in Match Preferences.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {projectMatches.map((item) => (
                  <article
                    key={item.userId}
                    className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-headline text-title-md text-on-surface">
                            {item.name}
                          </h3>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {item.college} · {item.department}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-mono text-label-sm">
                          {item.score}/100 Project Fit
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {item.complementarySkills.map((s) => (
                          <span
                            key={s}
                            className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm"
                          >
                            Brings: {s}
                          </span>
                        ))}
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {item.explanations.find((e) => e.includes('Complementary')) ||
                          item.explanations[0]}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                      <Link
                        to={`/users/${item.userId}/profile`}
                        className="px-3.5 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm"
                      >
                        View Profile
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          handleInteraction(item.userId, 'REQUESTED', 'PROJECT_COLLABORATION')
                        }
                        className="px-3.5 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                      >
                        {item.interactionStatus === 'REQUESTED'
                          ? 'Collaborator Requested'
                          : 'Invite to Collaborate'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MENTOR MATCHES */}
        {!loading && !error && activeTab === 'mentors' && (
          <div className="flex flex-col gap-5">
            {mentorMatches.length === 0 ? (
              <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center">
                <p className="font-headline text-title-md text-on-surface">
                  No mentor matches found for your current goals
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Mentors appear when discoverable students enable mentoring with Intermediate/Advanced expertise matching your learning goals.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {mentorMatches.map((item) => (
                  <article
                    key={item.userId}
                    className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-headline text-title-md text-on-surface">
                            {item.name}
                          </h3>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {item.college} · {item.department}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-mono text-label-sm">
                          {item.score}/100 Mentor Fit
                        </span>
                      </div>

                      {item.mentoringTopics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.mentoringTopics.map((topic) => (
                            <span
                              key={topic}
                              className="px-2 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm"
                            >
                              Topic: {topic}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="font-body text-body-sm text-on-surface-variant">
                        {item.explanations.find((e) => e.includes('mentoring')) ||
                          item.explanations[0]}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                      <Link
                        to={`/users/${item.userId}/profile`}
                        className="px-3.5 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm"
                      >
                        View Mentor Profile
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          handleInteraction(
                            item.userId,
                            'REQUESTED',
                            'MENTOR',
                            'Mentorship request initiated from Mentor Matches'
                          )
                        }
                        className="px-3.5 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
                      >
                        {item.interactionStatus === 'REQUESTED'
                          ? 'Mentorship Requested'
                          : 'Request Mentorship'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MATCH PREFERENCES */}
        {!loading && !error && activeTab === 'preferences' && (
          <form
            onSubmit={handleSavePreferences}
            className="bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Matching &amp; Discovery Preferences
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Configure how you are matched and whether other students can discover your profile.
                </p>
              </div>
              <Link
                to="/student/profile"
                className="px-3.5 py-2 rounded bg-surface-container-low border border-outline-variant text-cyan font-label text-label-sm"
              >
                Edit Skills &amp; Learning Goals →
              </Link>
            </div>

            {/* Snapshot of current skills known & to learn */}
            {myProfile && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant">
                  <p className="font-label text-label-sm text-cyan mb-2">
                    Skills I Can Teach ({myProfile.skills.filter((s) => s.skillType === 'KNOWN').length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {myProfile.skills
                      .filter((s) => s.skillType === 'KNOWN')
                      .map((s) => (
                        <span
                          key={s.id}
                          className="px-2.5 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm"
                        >
                          {s.name} ({s.proficiencyLevel})
                        </span>
                      ))}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant">
                  <p className="font-label text-label-sm text-on-primary-container mb-2">
                    Skills I Want to Learn (
                    {myProfile.skills.filter((s) => s.skillType === 'LEARNING').length +
                      myProfile.learningGoals.length}
                    )
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {myProfile.skills
                      .filter((s) => s.skillType === 'LEARNING')
                      .map((s) => (
                        <span
                          key={s.id}
                          className="px-2.5 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm"
                        >
                          {s.name}
                        </span>
                      ))}
                    {myProfile.learningGoals.map((g) => (
                      <span
                        key={g.id}
                        className="px-2.5 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm"
                      >
                        Goal: {g.skillName}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Interests (comma-separated)
                </span>
                <input
                  type="text"
                  value={interestsInput}
                  onChange={(e) => setInterestsInput(e.target.value)}
                  placeholder="AI Systems, Design Engineering, Civic Tech"
                  className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Profile Visibility
                </span>
                <select
                  value={prefs.profileVisibility}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      profileVisibility: e.target.value as ProfileVisibility,
                    }))
                  }
                  className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface"
                >
                  <option value="PUBLIC">Public (Discoverable)</option>
                  <option value="CONNECTIONS_ONLY">Connections Only</option>
                  <option value="PRIVATE">Private (Excluded from Discovery)</option>
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-md text-on-surface">
                Preferred Collaboration Categories
              </span>
              <div className="flex flex-wrap gap-2">
                {catalogCategories.map((cat) => {
                  const selected = prefs.preferredCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategoryPref(cat)}
                      className={
                        selected
                          ? 'px-3 py-1.5 rounded-full bg-primary-container border border-electric-violet text-on-primary-container font-label text-label-sm'
                          : 'px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-on-surface-variant font-label text-label-sm'
                      }
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex items-center justify-between p-4 rounded-lg bg-surface-container-low border border-outline-variant cursor-pointer">
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    Discoverable in AI Matching
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Turn off to hide your profile from peer recommendations.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.isDiscoverable}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, isDiscoverable: e.target.checked }))
                  }
                  className="rounded text-cyan focus:ring-cyan"
                />
              </label>

              <label className="flex items-center justify-between p-4 rounded-lg bg-surface-container-low border border-outline-variant cursor-pointer">
                <div>
                  <p className="font-label text-label-md text-on-surface">Open to Mentoring</p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Appear in Mentor Matches for your experienced skills.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.openToMentoring}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, openToMentoring: e.target.checked }))
                  }
                  className="rounded text-cyan focus:ring-cyan"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Mentoring Topics (comma-separated)
                </span>
                <input
                  type="text"
                  value={topicsInput}
                  onChange={(e) => setTopicsInput(e.target.value)}
                  placeholder="PyTorch, System Design, Figma Architecture"
                  className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Minimum Match Score Threshold ({prefs.minMatchScore})
                </span>
                <input
                  type="range"
                  min={0}
                  max={80}
                  step={5}
                  value={prefs.minMatchScore}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, minMatchScore: Number(e.target.value) }))
                  }
                  className="accent-cyan"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPrefs}
                className="px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md disabled:opacity-50"
              >
                {savingPrefs ? 'Saving Preferences...' : 'Save Match Preferences'}
              </button>
            </div>
          </form>
        )}
      </main>

      {toast && (
        <div
          role="status"
          className="fixed bottom-16 right-6 z-50 bg-surface-container border border-cyan rounded-lg px-4 py-3 flex items-center gap-2.5"
        >
          <span className="material-symbols-outlined text-cyan text-[18px]">check_circle</span>
          <span className="font-body text-body-sm text-on-surface">{toast}</span>
        </div>
      )}
    </StudentShell>
  );
};
