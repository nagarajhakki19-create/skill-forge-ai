import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudentShell } from '../components/layout/StudentShell';
import {
  ApiError,
  apiService,
  type ExchangeOpportunity,
  type SkillExchangeItem,
} from '../services/api';

type ActivityTab = 'sent' | 'received' | 'active' | 'completed';

export const SkillExchangePage: React.FC = () => {
  const [exchanges, setExchanges] = useState<SkillExchangeItem[]>([]);
  const [opportunities, setOpportunities] = useState<ExchangeOpportunity[]>([]);
  const [myKnown, setMyKnown] = useState<
    Array<{ id: string; name: string; category: string; proficiencyLevel: string }>
  >([]);
  const [myWanted, setMyWanted] = useState<Array<{ id: string; name: string; category: string }>>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [filterText, setFilterText] = useState('');
  const [activityTab, setActivityTab] = useState<ActivityTab>('sent');

  // Request modal state
  const [selectedOpp, setSelectedOpp] = useState<ExchangeOpportunity | null>(null);
  const [offeredSkillId, setOfferedSkillId] = useState('');
  const [sessionFormat, setSessionFormat] = useState<'ONLINE' | 'IN_PERSON' | 'ASYNC'>('ONLINE');
  const [reqMessage, setReqMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [exRes, oppRes] = await Promise.all([
        apiService.exchanges.list(),
        apiService.exchanges.opportunities(),
      ]);
      setExchanges(exRes.exchanges);
      setOpportunities(oppRes.opportunities);
      setMyKnown(oppRes.myKnownSkills);
      setMyWanted(oppRes.myWantedSkills);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load skill exchanges.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Skill Exchange — SkillForge AI';
    loadData();
  }, [loadData]);

  const openRequestModal = (opp: ExchangeOpportunity) => {
    setSelectedOpp(opp);
    setOfferedSkillId(
      opp.reciprocalMatch?.myOfferedSkillId ?? myKnown[0]?.id ?? ''
    );
    setReqMessage('');
  };

  const handleCreateExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOpp || !offeredSkillId) {
      showToast('Add at least one Known Skill in your profile before sending an exchange offer.');
      return;
    }
    setSubmitting(true);
    try {
      await apiService.exchanges.create({
        recipientId: selectedOpp.userId,
        offeredSkillId,
        requestedSkillId: selectedOpp.offeredSkill.id,
        sessionFormat,
        message: reqMessage.trim() || undefined,
      });
      setSelectedOpp(null);
      await loadData();
      setActivityTab('sent');
      showToast(`Skill exchange request sent to ${selectedOpp.name}.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to send exchange request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'
  ) => {
    try {
      await apiService.exchanges.updateStatus(id, status);
      await loadData();
      showToast(`Exchange marked ${status}.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to update exchange status.');
    }
  };

  const filteredOpps = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return opportunities;
    return opportunities.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.offeredSkill.name.toLowerCase().includes(q) ||
        o.wantedSkills.some((w) => w.name.toLowerCase().includes(q))
    );
  }, [opportunities, filterText]);

  const topReciprocal = useMemo(
    () => opportunities.find((o) => o.isReciprocal) ?? null,
    [opportunities]
  );

  const tabRows = useMemo(() => {
    if (activityTab === 'sent') {
      return exchanges.filter((e) => e.direction === 'SENT' && e.status === 'PENDING');
    }
    if (activityTab === 'received') {
      return exchanges.filter((e) => e.direction === 'RECEIVED' && e.status === 'PENDING');
    }
    if (activityTab === 'active') {
      return exchanges.filter((e) => e.status === 'ACCEPTED');
    }
    return exchanges.filter((e) => e.status === 'COMPLETED' || e.status === 'DECLINED' || e.status === 'CANCELLED');
  }, [exchanges, activityTab]);

  return (
    <StudentShell
      headerRight={
        <Link
          to="/ai-matching"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
        >
          <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
          <span>AI Match Feed</span>
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg pb-20 max-w-7xl w-full mx-auto flex flex-col gap-8">
        <section>
          <h1 className="font-display text-display-md-mobile md:text-display-md text-on-surface">
            Exchange Skills. Grow Together.
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant mt-1 max-w-2xl">
            Teach what you know. Learn what you want. Track peer-to-peer skill exchange requests.
          </p>
        </section>

        {/* Overview KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-container border border-outline-variant rounded-lg p-5">
            <p className="font-label text-label-md text-on-surface-variant">Skills I Can Teach</p>
            <p className="font-display text-headline-lg text-on-surface tabular-nums mt-1">
              {myKnown.length}
            </p>
            <p className="font-mono text-label-sm text-cyan mt-1 truncate">
              {myKnown.map((s) => s.name).join(' · ') || 'None yet'}
            </p>
          </div>
          <div className="bg-surface-container border border-outline-variant rounded-lg p-5">
            <p className="font-label text-label-md text-on-surface-variant">Skills Wanted</p>
            <p className="font-display text-headline-lg text-on-surface tabular-nums mt-1">
              {myWanted.length}
            </p>
            <p className="font-mono text-label-sm text-on-primary-container mt-1 truncate">
              {myWanted.map((s) => s.name).join(' · ') || 'None yet'}
            </p>
          </div>
          <div className="bg-surface-container border border-outline-variant rounded-lg p-5">
            <p className="font-label text-label-md text-on-surface-variant">Pending Requests</p>
            <p className="font-display text-headline-lg text-on-surface tabular-nums mt-1">
              {exchanges.filter((e) => e.status === 'PENDING').length}
            </p>
          </div>
          <div className="bg-surface-container border border-outline-variant rounded-lg p-5">
            <p className="font-label text-label-md text-on-surface-variant">Completed Exchanges</p>
            <p className="font-display text-headline-lg text-cyan tabular-nums mt-1">
              {exchanges.filter((e) => e.status === 'COMPLETED').length}
            </p>
          </div>
        </section>

        {loading && (
          <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center text-on-surface-variant font-label">
            Loading skill exchange marketplace...
          </div>
        )}

        {!loading && error && (
          <div className="p-5 rounded-xl bg-error-container border border-error/50 flex items-center justify-between">
            <span className="text-on-error-container font-body text-body-md">{error}</span>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1.5 rounded bg-surface-container text-on-surface font-label text-label-sm"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            {/* Reciprocal Highlight */}
            {topReciprocal && topReciprocal.reciprocalMatch && (
              <section className="rounded-xl bg-gradient-to-br from-surface-container via-surface-container to-primary-container/40 border border-electric-violet/60 p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="px-3 py-1 rounded-full bg-secondary-container border border-cyan/70 font-label text-label-sm text-on-secondary-container inline-flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
                    <span>Reciprocal Learning Opportunity</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => openRequestModal(topReciprocal)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md"
                  >
                    <span className="material-symbols-outlined text-[18px]">swap_horiz</span>
                    <span>Send Reciprocal Request</span>
                  </button>
                </div>
                <p className="font-body text-body-md text-on-surface">
                  You can teach <strong>{topReciprocal.reciprocalMatch.myOfferedSkillName}</strong>{' '}
                  to <strong>{topReciprocal.name}</strong>, and {topReciprocal.name} can teach{' '}
                  <strong className="text-cyan">{topReciprocal.offeredSkill.name}</strong> to you.
                </p>
              </section>
            )}

            {/* Explore Skill Offers */}
            <section className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Explore Skill Offers ({filteredOpps.length})
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Peers ready to share skills in exchange for your expertise.
                  </p>
                </div>
                <input
                  type="search"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter by skill or student..."
                  className="rounded bg-surface-container-low border border-outline-variant px-3.5 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
                />
              </div>

              {filteredOpps.length === 0 ? (
                <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center text-body-sm text-on-surface-variant">
                  No skill offers found. Ensure you have added skills to your profile and try clearing the filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredOpps.map((opp, idx) => (
                    <article
                      key={`${opp.userId}-${opp.offeredSkill.id}-${idx}`}
                      className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-headline text-title-md text-on-surface">
                              {opp.name}
                            </h3>
                            <p className="font-body text-body-sm text-on-surface-variant">
                              {opp.college} · {opp.department}
                            </p>
                          </div>
                          {opp.isReciprocal && (
                            <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                              Reciprocal
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-outline-variant/60">
                          <span className="font-headline text-title-lg text-cyan">
                            {opp.offeredSkill.name}
                          </span>
                          <span className="font-mono text-label-sm text-on-surface-variant">
                            {opp.offeredSkill.proficiencyLevel}
                          </span>
                        </div>
                        {opp.wantedSkills.length > 0 && (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            Wants: {opp.wantedSkills.map((w) => w.name).join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2">
                        <Link
                          to={`/users/${opp.userId}/profile`}
                          className="text-center px-3 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                        >
                          View Profile
                        </Link>
                        <button
                          type="button"
                          onClick={() => openRequestModal(opp)}
                          className="px-3 py-2 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-sm"
                        >
                          Request Skill
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* My Exchange Activity */}
            <section className="bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-headline text-headline-md text-on-surface">
                  My Exchange Activity
                </h2>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'sent', label: 'Sent Pending' },
                      { id: 'received', label: 'Received Pending' },
                      { id: 'active', label: 'Active (Accepted)' },
                      { id: 'completed', label: 'History' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActivityTab(t.id)}
                      className={
                        activityTab === t.id
                          ? 'px-3.5 py-1.5 rounded-full bg-primary-container border border-electric-violet text-on-primary-container font-label text-label-sm'
                          : 'px-3.5 py-1.5 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-sm'
                      }
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {tabRows.length === 0 ? (
                <div className="p-8 rounded-lg bg-surface border border-outline-variant text-center text-body-sm text-on-surface-variant">
                  No exchange items in this tab yet.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {tabRows.map((item) => {
                    const partner =
                      item.direction === 'SENT' ? item.recipient : item.requester;
                    return (
                      <div
                        key={item.id}
                        className="p-4 rounded-lg bg-surface border border-outline-variant flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-headline text-title-md text-on-surface">
                            {item.offeredSkill.name} ↔ {item.requestedSkill.name}
                          </p>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            With <strong>{partner.name}</strong> · {item.sessionFormat} ·{' '}
                            {item.direction === 'SENT' ? 'Outgoing' : 'Incoming'}
                          </p>
                          {item.message && (
                            <p className="font-body text-body-sm text-on-surface-variant mt-1">
                              "{item.message}"
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-full bg-surface-container-high border border-outline-variant font-mono text-label-sm text-cyan">
                            {item.status}
                          </span>
                          {item.direction === 'RECEIVED' && item.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(item.id, 'ACCEPTED')}
                                className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(item.id, 'DECLINED')}
                                className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-sm"
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {item.direction === 'SENT' && item.status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(item.id, 'CANCELLED')}
                              className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-sm"
                            >
                              Cancel
                            </button>
                          )}
                          {item.status === 'ACCEPTED' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(item.id, 'COMPLETED')}
                              className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                            >
                              Mark Completed
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Request Skill Exchange Modal */}
      {selectedOpp && (
        <div
          onClick={() => setSelectedOpp(null)}
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateExchange}
            className="w-full max-w-md bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">
                Request Skill Exchange
              </h2>
              <button
                type="button"
                onClick={() => setSelectedOpp(null)}
                className="text-on-surface-variant"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Requesting <strong className="text-cyan">{selectedOpp.offeredSkill.name}</strong>{' '}
              from <strong>{selectedOpp.name}</strong>
            </p>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">Skill You Offer</span>
              <select
                value={offeredSkillId}
                onChange={(e) => setOfferedSkillId(e.target.value)}
                required
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              >
                {myKnown.length === 0 && <option value="">No known skills in profile</option>}
                {myKnown.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.proficiencyLevel})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">Session Format</span>
              <select
                value={sessionFormat}
                onChange={(e) =>
                  setSessionFormat(e.target.value as 'ONLINE' | 'IN_PERSON' | 'ASYNC')
                }
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              >
                <option value="ONLINE">Online Session</option>
                <option value="IN_PERSON">In Person</option>
                <option value="ASYNC">Async Code / Portfolio Review</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">Message (optional)</span>
              <textarea
                rows={2}
                value={reqMessage}
                onChange={(e) => setReqMessage(e.target.value)}
                placeholder="Share what you'd like to focus on..."
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              />
            </label>
            <button
              type="submit"
              disabled={submitting || myKnown.length === 0}
              className="w-full px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-50"
            >
              {submitting ? 'Sending...' : 'Send Exchange Request'}
            </button>
          </form>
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
