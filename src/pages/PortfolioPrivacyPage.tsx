import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudentShell } from '../components/layout/StudentShell';
import { ApiError, apiService, type FullProfileResponse, type ProfileVisibility } from '../services/api';

export const PortfolioPrivacyPage: React.FC = () => {
  const [bundle, setBundle] = useState<FullProfileResponse | null>(null);
  const [visibility, setVisibility] = useState<ProfileVisibility>('PUBLIC');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    document.title = 'Portfolio Privacy Settings — SkillForge AI';
    apiService.profile
      .getMe()
      .then((res) => {
        setBundle(res);
        setVisibility(res.profile?.profileVisibility ?? 'PUBLIC');
      })
      .catch((err) => {
        setFeedback({
          type: 'error',
          message: err instanceof ApiError ? err.message : 'Unable to load privacy settings.',
        });
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!bundle?.profile) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await apiService.profile.updateMe({
        college: bundle.profile.college,
        department: bundle.profile.department,
        bio: bundle.profile.bio,
        interests: bundle.profile.interests,
        profileVisibility: visibility,
      });
      setBundle(updated);
      setFeedback({
        type: 'success',
        message: `Privacy settings saved: profile visibility is now ${visibility}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Failed to save privacy settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <StudentShell
      headerRight={
        <Link
          to="/portfolio"
          className="px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-sm shrink-0"
        >
          Preview Portfolio
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg pb-20 max-w-4xl w-full mx-auto flex flex-col gap-6">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Portfolio Privacy &amp; Visibility Settings
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Control who can view your student profile and Proof-of-Work portfolio.
          </p>
        </div>

        {loading ? (
          <div className="p-6 rounded-xl bg-surface-container border border-outline-variant text-on-surface-variant font-label">
            Loading privacy settings...
          </div>
        ) : (
          <>
            <section className="bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
              <h2 className="font-headline text-title-lg text-on-surface">
                Overall Profile &amp; Portfolio Visibility
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      value: 'PUBLIC',
                      label: 'Public',
                      desc: 'Anyone with your link can view.',
                    },
                    {
                      value: 'CONNECTIONS_ONLY',
                      label: 'Connections Only',
                      desc: 'Restricted to accepted peers & mentors.',
                    },
                    {
                      value: 'PRIVATE',
                      label: 'Private',
                      desc: 'Only visible to you.',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = visibility === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`p-4 rounded-lg border flex flex-col gap-1 cursor-pointer ${
                        selected
                          ? 'bg-primary-container/40 border-cyan'
                          : 'bg-surface-container-low border-outline-variant'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-md text-on-surface">
                          {opt.label}
                        </span>
                        <input
                          type="radio"
                          name="vis-mode"
                          value={opt.value}
                          checked={selected}
                          onChange={() => setVisibility(opt.value)}
                          className="text-cyan focus:ring-cyan"
                        />
                      </div>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {opt.desc}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="p-5 rounded-xl bg-surface-container border border-cyan/50 flex items-start gap-3">
              <span className="material-symbols-outlined text-cyan text-[24px] shrink-0">
                verified_user
              </span>
              <div>
                <h2 className="font-headline text-title-md text-on-surface">
                  Always Protected (Never Exposed Publicly)
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Account emails, password hashes, private messages, and confidential reviewer notes are strictly excluded from public profile endpoints regardless of visibility setting.
                </p>
              </div>
            </section>

            {feedback && (
              <div
                role="status"
                className={`p-3.5 rounded-lg border text-body-sm ${
                  feedback.type === 'error'
                    ? 'bg-error-container border-error text-on-error-container'
                    : 'bg-secondary-container/40 border-cyan text-on-surface'
                }`}
              >
                {feedback.message}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md shrink-0 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Privacy Settings'}
              </button>
            </div>
          </>
        )}
      </main>
    </StudentShell>
  );
};
