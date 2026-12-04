import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DomainRecommendationsPanel } from '../components/matching/DomainRecommendationsPanel';
import { StudentShell } from '../components/layout/StudentShell';
import {
  ApiError,
  apiService,
  type DomainRecommendationsResponse,
  type MatchCategory,
  type MatchResultItem,
  type ProficiencyLevel,
} from '../services/api';

const CATEGORY_LABELS: Record<MatchCategory, string> = {
  SKILL_LEARNING: 'Skill Learning',
  SKILL_EXCHANGE: 'Reciprocal Exchange',
  PROJECT_COLLABORATION: 'Project Collaboration',
  MENTOR: 'Mentor Match',
  SIMILAR_INTEREST: 'Similar Interest',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ExploreStudentsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [matches, setMatches] = useState<MatchResultItem[]>([]);
  const [categories, setCategories] = useState<Array<{ name: string; skillCount: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileHasSignals, setProfileHasSignals] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [matchCategory, setMatchCategory] = useState<MatchCategory | ''>('');
  const [skillCategory, setSkillCategory] = useState('');
  const [proficiency, setProficiency] = useState<ProficiencyLevel | ''>('');
  const [college, setCollege] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Profile preview modal
  const [previewMatch, setPreviewMatch] = useState<MatchResultItem | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [domainRecs, setDomainRecs] = useState<DomainRecommendationsResponse | null>(null);
  const [loadingDomainRecs, setLoadingDomainRecs] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
  }, []);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiService.matches.list({
        category: matchCategory || undefined,
        search: search.trim() || undefined,
        college: college.trim() || undefined,
        skillCategory: skillCategory || undefined,
        proficiency: proficiency || undefined,
        page,
        limit: 8,
      });
      setMatches(res.matches);
      setTotalPages(res.pagination.totalPages);
      setTotalCount(res.pagination.total);
      setProfileHasSignals(res.meta.profileHasSignals);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load student matches.');
    } finally {
      setLoading(false);
    }
  }, [matchCategory, search, college, skillCategory, proficiency, page]);

  const loadDomainRecs = useCallback(async (domain?: string) => {
    setLoadingDomainRecs(true);
    try {
      const res = await apiService.matches.domainRecommendations(domain);
      setDomainRecs(res);
    } catch {
      // Keep Explore page usable even if recommendations fail
    } finally {
      setLoadingDomainRecs(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Explore Students — SkillForge AI';
    apiService.skills
      .categories()
      .then((res) => setCategories(res.categories))
      .catch(() => null);
    loadDomainRecs();
  }, [loadDomainRecs]);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const resetFilters = () => {
    setSearch('');
    setMatchCategory('');
    setSkillCategory('');
    setProficiency('');
    setCollege('');
    setPage(1);
  };

  const handleInteraction = async (
    targetUserId: string,
    status: 'SAVED' | 'REQUESTED' | 'DISMISSED' | 'BLOCKED',
    category: MatchCategory
  ) => {
    try {
      await apiService.matches.recordInteraction({
        targetUserId,
        status,
        matchCategory: category,
      });
      if (status === 'DISMISSED' || status === 'BLOCKED') {
        setMatches((prev) => prev.filter((m) => m.userId !== targetUserId));
        setPreviewMatch((prev) => (prev?.userId === targetUserId ? null : prev));
        showToast(
          status === 'BLOCKED'
            ? 'Student blocked and excluded from future matches.'
            : 'Recommendation dismissed.'
        );
      } else {
        setMatches((prev) =>
          prev.map((m) => (m.userId === targetUserId ? { ...m, interactionStatus: status } : m))
        );
        showToast(status === 'SAVED' ? 'Saved student to shortlist.' : 'Match interest recorded.');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Action failed.');
    }
  };

  const handleFeedback = async (item: MatchResultItem, helpful: boolean) => {
    try {
      await apiService.matches.submitFeedback({
        targetUserId: item.userId,
        matchCategory: item.primaryCategory,
        helpful,
      });
      showToast(helpful ? 'Thanks! Marked match as helpful.' : 'Feedback recorded.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to save feedback.');
    }
  };

  const handleConnect = async (item: MatchResultItem) => {
    if (connectingId) return;
    setConnectingId(item.userId);
    try {
      await apiService.connections.request({ receiverId: item.userId });
      setMatches((prev) =>
        prev.map((m) =>
          m.userId === item.userId ? { ...m, interactionStatus: 'REQUESTED' } : m
        )
      );
      showToast(`Connection request sent to ${item.name}.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to send connection request.');
    } finally {
      setConnectingId(null);
    }
  };

  return (
    <StudentShell
      headerRight={
        <Link
          to="/ai-matching"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
        >
          <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
          <span>Matching Hub</span>
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg pb-24 max-w-7xl w-full mx-auto flex flex-col gap-6">
        {/* Page Header & Search */}
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-display-md-mobile md:text-display-md text-on-surface">
                Discover People. Unlock Possibilities.
              </h1>
              <p className="font-body text-body-lg text-on-surface-variant mt-1">
                Personalized recommendations computed from your verified profile skills, learning goals, and interests.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-mono text-label-sm">
              Rule-Based Explainable Engine
            </span>
          </div>

          <div className="relative flex items-center">
            <span className="material-symbols-outlined text-[22px] text-cyan absolute left-4 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, skill, interest, or college..."
              className="w-full rounded-lg bg-surface-container border border-outline-variant pl-12 pr-4 py-3.5 text-body-lg text-on-surface placeholder:text-outline focus:border-cyan focus:ring-1 focus:ring-cyan focus:outline-none"
            />
          </div>
        </section>

        <DomainRecommendationsPanel
          data={domainRecs}
          loading={loadingDomainRecs}
          onSelectDomain={(dom) => loadDomainRecs(dom)}
          onUpdated={() => {
            loadMatches();
            loadDomainRecs(domainRecs?.activeDomain);
          }}
          onFilterDomainInExplore={(dom) => {
            setSkillCategory(dom);
            setPage(1);
          }}
          onNotify={showToast}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Filter Sidebar */}
          <aside className="lg:col-span-3 bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-on-surface">Filters</h2>
              <button
                type="button"
                onClick={resetFilters}
                className="font-label text-label-sm text-cyan hover:underline"
              >
                Reset
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Match Type</span>
              <select
                value={matchCategory}
                onChange={(e) => {
                  setMatchCategory(e.target.value as MatchCategory | '');
                  setPage(1);
                }}
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              >
                <option value="">All Match Types</option>
                <option value="SKILL_EXCHANGE">Reciprocal Skill Exchange</option>
                <option value="SKILL_LEARNING">Skill Learning</option>
                <option value="PROJECT_COLLABORATION">Project Collaboration</option>
                <option value="MENTOR">Mentor Match</option>
                <option value="SIMILAR_INTEREST">Similar Interests</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Skill Category
              </span>
              <select
                value={skillCategory}
                onChange={(e) => {
                  setSkillCategory(e.target.value);
                  setPage(1);
                }}
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Proficiency Level
              </span>
              <select
                value={proficiency}
                onChange={(e) => {
                  setProficiency(e.target.value as ProficiencyLevel | '');
                  setPage(1);
                }}
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              >
                <option value="">Any Level</option>
                <option value="ADVANCED">Advanced</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="BEGINNER">Beginner</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">College</span>
              <input
                type="text"
                value={college}
                onChange={(e) => {
                  setCollege(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. Stanford University"
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              />
            </label>

            <div className="pt-3 border-t border-outline-variant">
              <p className="font-body text-body-sm text-on-surface-variant flex items-center gap-1.5">
                <span className="material-symbols-outlined text-cyan text-[16px]">shield</span>
                <span>Private, undiscoverable, and blocked profiles are automatically excluded.</span>
              </p>
            </div>
          </aside>

          {/* Results Area */}
          <div className="lg:col-span-9 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container border border-outline-variant rounded-lg px-4 py-3">
              <span className="font-label text-label-md text-on-surface">
                {loading
                  ? 'Computing matches...'
                  : `Showing ${matches.length} of ${totalCount} Recommendations`}
              </span>
              <div className="flex items-center rounded bg-surface-container-low border border-outline-variant p-0.5">
                <button
                  type="button"
                  aria-label="Grid view"
                  onClick={() => setViewMode('grid')}
                  className={
                    viewMode === 'grid'
                      ? 'p-1.5 rounded bg-primary text-on-primary'
                      : 'p-1.5 rounded text-on-surface-variant hover:text-on-surface'
                  }
                >
                  <span className="material-symbols-outlined text-[18px]">grid_view</span>
                </button>
                <button
                  type="button"
                  aria-label="List view"
                  onClick={() => setViewMode('list')}
                  className={
                    viewMode === 'list'
                      ? 'p-1.5 rounded bg-primary text-on-primary'
                      : 'p-1.5 rounded text-on-surface-variant hover:text-on-surface'
                  }
                >
                  <span className="material-symbols-outlined text-[18px]">view_list</span>
                </button>
              </div>
            </div>

            {loading && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="bg-surface-container border border-outline-variant rounded-lg p-5 animate-pulse h-56"
                  />
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="rounded-lg bg-error-container border border-error/50 p-5 flex items-center justify-between">
                <span className="font-body text-body-md text-on-error-container">{error}</span>
                <button
                  type="button"
                  onClick={loadMatches}
                  className="px-3.5 py-1.5 rounded bg-surface-container text-on-surface font-label text-label-sm"
                >
                  Retry
                </button>
              </div>
            )}

            {!loading && !error && matches.length === 0 && (
              <div className="bg-surface-container border border-outline-variant rounded-lg p-10 text-center flex flex-col items-center gap-3">
                <span className="material-symbols-outlined text-cyan text-[36px]">
                  person_search
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">
                  {profileHasSignals
                    ? 'No matching students found for these filters'
                    : 'Add skills or learning goals to unlock recommendations'}
                </h3>
                <p className="font-body text-body-md text-on-surface-variant max-w-md">
                  {profileHasSignals
                    ? 'Try resetting your filters or expanding your learning goals and interests.'
                    : 'Your profile has no skills, learning goals, or interests yet. Update your profile so the matching engine can explain relevant peers.'}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Link
                    to="/student/profile"
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md"
                  >
                    Update Skills &amp; Goals
                  </Link>
                  {profileHasSignals && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-4 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              </div>
            )}

            {!loading && !error && matches.length > 0 && (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-5'
                    : 'grid grid-cols-1 gap-4'
                }
              >
                {matches.map((item) => (
                  <article
                    key={item.userId}
                    className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-electric-violet transition-colors"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-primary-container border border-electric-violet/50 text-on-primary-container flex items-center justify-center font-headline text-title-md">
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
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-mono text-label-sm text-cyan bg-secondary-container px-2.5 py-0.5 rounded-full">
                            {item.score}/100 Fit
                          </span>
                          <span className="font-label text-[11px] text-on-surface-variant">
                            {CATEGORY_LABELS[item.primaryCategory]}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {item.knownSkills.slice(0, 4).map((s) => (
                          <span
                            key={s.skillId}
                            className="px-2 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm"
                          >
                            Knows: {s.name} ({s.proficiencyLevel})
                          </span>
                        ))}
                        {item.learningSkills.slice(0, 2).map((s) => (
                          <span
                            key={s.skillId}
                            className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant font-label text-label-sm"
                          >
                            Wants: {s.name}
                          </span>
                        ))}
                      </div>

                      <div className="rounded-md bg-surface-container-low border border-outline-variant p-3">
                        <p className="font-label text-label-sm text-cyan mb-1">
                          Why this match is suggested
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {item.explanations[0]}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewMatch(item)}
                          className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm hover:border-cyan"
                        >
                          Preview
                        </button>
                        <Link
                          to={`/users/${item.userId}/profile`}
                          className="px-3 py-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-sm"
                        >
                          Profile
                        </Link>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Helpful match"
                          onClick={() => handleFeedback(item, true)}
                          className="p-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-cyan"
                        >
                          <span className="material-symbols-outlined text-[16px]">thumb_up</span>
                        </button>
                        <button
                          type="button"
                          title="Not helpful"
                          onClick={() => handleFeedback(item, false)}
                          className="p-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-warning"
                        >
                          <span className="material-symbols-outlined text-[16px]">thumb_down</span>
                        </button>
                        <button
                          type="button"
                          title="Block user from matches"
                          onClick={() =>
                            handleInteraction(item.userId, 'BLOCKED', item.primaryCategory)
                          }
                          className="p-1.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-error"
                        >
                          <span className="material-symbols-outlined text-[16px]">block</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConnect(item)}
                          disabled={
                            connectingId === item.userId || item.interactionStatus === 'REQUESTED'
                          }
                          className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm hover:opacity-90 disabled:opacity-60"
                        >
                          {item.interactionStatus === 'REQUESTED'
                            ? 'Requested'
                            : connectingId === item.userId
                            ? 'Sending...'
                            : 'Connect'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleInteraction(item.userId, 'SAVED', item.primaryCategory)
                          }
                          disabled={item.interactionStatus === 'SAVED'}
                          className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet disabled:opacity-60"
                        >
                          {item.interactionStatus === 'SAVED' ? 'Saved' : 'Save'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {!loading && totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-4 py-2 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-mono text-label-sm text-on-surface-variant">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-4 py-2 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Profile Preview Modal */}
      {previewMatch && (
        <div
          onClick={() => setPreviewMatch(null)}
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {previewMatch.name}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {previewMatch.college} · {previewMatch.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMatch(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {previewMatch.bio && (
              <p className="font-body text-body-md text-on-surface">{previewMatch.bio}</p>
            )}

            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 space-y-2">
              <p className="font-label text-label-md text-cyan">
                Explainable Score Breakdown ({previewMatch.score}/100)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-label-sm text-on-surface-variant">
                <span>
                  Skills: {previewMatch.scoreBreakdown.skillCompatibility}/
                  {previewMatch.scoreBreakdown.weights.skillCompatibility}
                </span>
                <span>
                  Goals: {previewMatch.scoreBreakdown.learningGoalAlignment}/
                  {previewMatch.scoreBreakdown.weights.learningGoalAlignment}
                </span>
                <span>
                  Projects: {previewMatch.scoreBreakdown.projectRelevance}/
                  {previewMatch.scoreBreakdown.weights.projectRelevance}
                </span>
                <span>
                  Interests: {previewMatch.scoreBreakdown.sharedInterests}/
                  {previewMatch.scoreBreakdown.weights.sharedInterests}
                </span>
                <span>
                  Proficiency: {previewMatch.scoreBreakdown.proficiencySuitability}/
                  {previewMatch.scoreBreakdown.weights.proficiencySuitability}
                </span>
              </div>
              <ul className="list-disc pl-5 space-y-1 font-body text-body-sm text-on-surface-variant pt-1">
                {previewMatch.explanations.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
              <p className="font-body text-[11px] text-outline pt-1">
                {previewMatch.disclaimer}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() =>
                  handleInteraction(previewMatch.userId, 'DISMISSED', previewMatch.primaryCategory)
                }
                className="px-3.5 py-2 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant font-label text-label-sm"
              >
                Dismiss
              </button>
              <Link
                to={`/users/${previewMatch.userId}/profile`}
                className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
              >
                Open Full Profile
              </Link>
            </div>
          </div>
        </div>
      )}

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
