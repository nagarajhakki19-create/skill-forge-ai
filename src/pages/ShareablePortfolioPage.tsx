import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiService, type FullProfileResponse } from '../services/api';

export const ShareablePortfolioPage: React.FC = () => {
  const { id: routeUserId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user: currentUser } = useAuth();

  const targetUserId = routeUserId || searchParams.get('userId') || undefined;

  const [data, setData] = useState<FullProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPrivateError, setIsPrivateError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Shareable Student Portfolio — SkillForge AI';
    setLoading(true);
    setIsPrivateError(false);
    setErrorMessage(null);

    const request = targetUserId
      ? apiService.profile.getUserProfile(targetUserId)
      : apiService.profile.getMe();

    request
      .then((res) => setData(res))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 403) {
          setIsPrivateError(true);
        } else {
          setErrorMessage(
            err instanceof ApiError
              ? err.message
              : 'Sign in or provide a valid student profile ID to view this portfolio.'
          );
        }
      })
      .finally(() => setLoading(false));
  }, [targetUserId]);

  const knownSkills = (data?.skills ?? []).filter((s) => s.skillType === 'KNOWN');
  const learningSkills = (data?.skills ?? []).filter((s) => s.skillType === 'LEARNING');

  return (
    <div className="relative min-h-screen bg-background text-on-background flex flex-col">
      <NeuralBackground />

      <header className="relative z-10 sticky top-0 h-16 bg-surface/90 backdrop-blur-md border-b border-outline-variant px-gutter-md md:px-gutter-lg flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-md bg-primary-container border border-electric-violet/50 flex items-center justify-center">
              <span className="material-symbols-outlined text-cyan text-[18px]">hub</span>
            </div>
            <span className="font-headline text-title-md text-on-surface">SkillForge AI</span>
          </Link>
          <span className="hidden sm:inline px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
            {data?.profile?.profileVisibility === 'PRIVATE'
              ? 'Private Portfolio'
              : 'Shareable Portfolio View'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {currentUser && (
            <>
              <Link
                to="/student/profile"
                className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm"
              >
                My Profile
              </Link>
              <Link
                to="/proof-of-work/privacy"
                className="px-3.5 py-2 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm"
              >
                Privacy Settings
              </Link>
            </>
          )}
          {!currentUser && (
            <Link
              to="/login"
              className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      <main className="relative z-10 flex-1 p-gutter-md md:p-gutter-lg pb-20 max-w-5xl w-full mx-auto flex flex-col gap-8">
        {loading && (
          <div className="p-8 rounded-xl bg-surface-container border border-outline-variant flex items-center justify-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan animate-pulse" />
            <span className="font-label text-on-surface-variant">Loading portfolio...</span>
          </div>
        )}

        {!loading && isPrivateError && (
          <div className="p-12 rounded-xl bg-surface-container border border-outline-variant text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-on-surface-variant text-[40px]">
              lock
            </span>
            <h1 className="font-headline text-headline-md text-on-surface">
              This Portfolio Is Restricted
            </h1>
            <p className="font-body text-body-md text-on-surface-variant max-w-md">
              This student has restricted their profile visibility to Private or Connections Only.
            </p>
            <Link
              to="/student/profile"
              className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Return to My Profile
            </Link>
          </div>
        )}

        {!loading && errorMessage && (
          <div className="p-8 rounded-xl bg-error-container border border-error/50 text-on-error-container font-body text-body-md">
            {errorMessage}
          </div>
        )}

        {!loading && data && (
          <>
            <section className="bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h1 className="font-display text-headline-lg text-on-surface">{data.user.name}</h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  {data.profile?.college} · {data.profile?.department}
                </p>
                {data.profile?.bio && (
                  <p className="font-body text-body-sm text-on-surface mt-2 max-w-xl">
                    {data.profile.bio}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
                <span className="font-mono text-label-sm text-cyan">
                  Visibility: {data.profile?.profileVisibility ?? 'PUBLIC'}
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Private account details excluded
                </span>
              </div>
            </section>

            <section className="bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
              <h2 className="font-headline text-title-lg text-on-surface">Skills &amp; Goals</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-surface-container-low border border-cyan/40 flex flex-col gap-2">
                  <span className="font-label text-label-sm text-cyan">Skills Known</span>
                  {knownSkills.length === 0 ? (
                    <span className="text-body-sm text-on-surface-variant">None listed yet</span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {knownSkills.map((s) => (
                        <span
                          key={s.id}
                          className="px-2.5 py-1 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm"
                        >
                          {s.name} · {s.proficiencyLevel}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-2">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Learning Focus
                  </span>
                  {learningSkills.length === 0 && data.learningGoals.length === 0 ? (
                    <span className="text-body-sm text-on-surface-variant">None listed yet</span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {learningSkills.map((s) => (
                        <span
                          key={s.id}
                          className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                        >
                          {s.name}
                        </span>
                      ))}
                      {data.learningGoals.map((g) => (
                        <span
                          key={g.id}
                          className="px-2.5 py-1 rounded bg-primary-container text-on-primary-container font-label text-label-sm"
                        >
                          Goal: {g.skillName} ({g.targetLevel})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <h2 className="font-headline text-headline-md text-on-surface">
                Portfolio Projects ({data.projects.length})
              </h2>
              {data.projects.length === 0 ? (
                <div className="p-6 rounded-xl bg-surface-container border border-outline-variant text-body-sm text-on-surface-variant">
                  No portfolio projects added yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {data.projects.map((proj) => (
                    <article
                      key={proj.id}
                      className="bg-surface-container border border-outline-variant rounded-xl p-5 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <h3 className="font-headline text-title-lg text-on-surface">{proj.title}</h3>
                        <p className="font-body text-body-sm text-on-surface-variant mt-1">
                          {proj.description}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {proj.technologies.map((tech) => (
                            <span
                              key={tech}
                              className="px-2 py-0.5 rounded bg-surface-container-low font-label text-label-sm text-on-surface-variant"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 pt-2 border-t border-outline-variant">
                        {proj.repositoryUrl && (
                          <a
                            href={proj.repositoryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-label text-label-sm text-on-primary-container hover:underline"
                          >
                            Repository
                          </a>
                        )}
                        {proj.projectUrl && (
                          <a
                            href={proj.projectUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-label text-label-sm text-cyan hover:underline"
                          >
                            Live Demo
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-3">
              <h2 className="font-headline text-title-lg text-on-surface">
                Achievements ({data.achievements.length})
              </h2>
              {data.achievements.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No achievements added yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {data.achievements.map((ach) => (
                    <div
                      key={ach.id}
                      className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-headline text-title-md text-on-surface">{ach.title}</p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {ach.description}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm shrink-0">
                        {ach.verificationStatus === 'SELF_REPORTED'
                          ? 'Self-Reported'
                          : ach.verificationStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
};
