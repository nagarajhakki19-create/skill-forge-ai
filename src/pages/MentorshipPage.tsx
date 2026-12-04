import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { StudentShell } from '../components/layout/StudentShell';
import {
  ApiError,
  apiService,
  type AvailableMentorItem,
  type MentorshipItem,
} from '../services/api';

type MentorTab = 'received' | 'sent' | 'active' | 'completed' | 'declined';

export const MentorshipPage: React.FC = () => {
  const navigate = useNavigate();

  const [mentors, setMentors] = useState<AvailableMentorItem[]>([]);
  const [mentorships, setMentorships] = useState<MentorshipItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [topicFilter, setTopicFilter] = useState('');
  const [activeTab, setActiveTab] = useState<MentorTab>('received');

  // Detail & Request Modals
  const [detailMentor, setDetailMentor] = useState<AvailableMentorItem | null>(null);
  const [requestMentor, setRequestMentor] = useState<AvailableMentorItem | null>(null);
  const [reqTopic, setReqTopic] = useState('');
  const [reqSummary, setReqSummary] = useState('');
  const [reqMethod, setReqMethod] = useState<'ONLINE_CALL' | 'ASYNC_REVIEW' | 'IN_PERSON'>(
    'ONLINE_CALL'
  );
  const [reqInitialGoal, setReqInitialGoal] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  // Expanded goal/feedback editor per mentorship
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalDesc, setNewGoalDesc] = useState('');
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Mentor self-availability toggle
  const [openToMentoring, setOpenToMentoring] = useState(false);
  const [myMentorTopics, setMyMentorTopics] = useState('');
  const [savingMentorPrefs, setSavingMentorPrefs] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, listRes, prefsRes] = await Promise.all([
        apiService.mentorship.mentors(),
        apiService.mentorship.list(),
        apiService.matches.getPreferences().catch(() => null),
      ]);
      setMentors(mRes.mentors);
      setMentorships(listRes.mentorships);
      if (prefsRes) {
        setOpenToMentoring(prefsRes.preferences.openToMentoring);
        setMyMentorTopics(prefsRes.preferences.mentoringTopics.join(', '));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load mentorship network.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Mentorship — SkillForge AI';
    loadData();
  }, [loadData]);

  const filteredMentors = useMemo(() => {
    const q = topicFilter.trim().toLowerCase();
    if (!q) return mentors;
    return mentors.filter((m) =>
      [
        m.name,
        m.college,
        m.department,
        ...m.mentoringTopics,
        ...m.knownSkills.map((s) => s.name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [mentors, topicFilter]);

  const availableTopicChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of mentors) {
      for (const topic of m.mentoringTopics) {
        counts.set(topic, (counts.get(topic) ?? 0) + 1);
      }
    }
    return Array.from(counts.keys()).slice(0, 8);
  }, [mentors]);

  const tabCounts = useMemo(
    () => ({
      received: mentorships.filter((m) => m.myRole === 'MENTOR' && m.status === 'PENDING').length,
      sent: mentorships.filter((m) => m.myRole === 'MENTEE' && m.status === 'PENDING').length,
      active: mentorships.filter((m) => m.status === 'ACCEPTED' || m.status === 'ACTIVE').length,
      completed: mentorships.filter((m) => m.status === 'COMPLETED').length,
      declined: mentorships.filter((m) => m.status === 'DECLINED' || m.status === 'CANCELLED')
        .length,
    }),
    [mentorships]
  );

  const handleToggleMentorAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMentorPrefs(true);
    try {
      const topics = myMentorTopics
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const updated = await apiService.matches.updatePreferences({
        openToMentoring,
        mentoringTopics: topics,
      });
      setOpenToMentoring(updated.preferences.openToMentoring);
      setMyMentorTopics(updated.preferences.mentoringTopics.join(', '));
      showToast(
        updated.preferences.openToMentoring
          ? 'You are now listed as an available student mentor.'
          : 'Mentor availability disabled.'
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to update mentor settings.');
    } finally {
      setSavingMentorPrefs(false);
    }
  };

  const tabRows = useMemo(() => {
    if (activeTab === 'received') {
      return mentorships.filter((m) => m.myRole === 'MENTOR' && m.status === 'PENDING');
    }
    if (activeTab === 'sent') {
      return mentorships.filter((m) => m.myRole === 'MENTEE' && m.status === 'PENDING');
    }
    if (activeTab === 'active') {
      return mentorships.filter((m) => m.status === 'ACCEPTED' || m.status === 'ACTIVE');
    }
    if (activeTab === 'completed') {
      return mentorships.filter((m) => m.status === 'COMPLETED');
    }
    return mentorships.filter((m) => m.status === 'DECLINED' || m.status === 'CANCELLED');
  }, [mentorships, activeTab]);

  const openRequestModal = (m: AvailableMentorItem) => {
    setRequestMentor(m);
    setReqTopic(m.mentoringTopics[0] ?? m.knownSkills[0]?.name ?? 'Project Guidance');
    setReqSummary('');
    setReqInitialGoal('');
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestMentor) return;
    if (reqTopic.trim().length < 2 || reqSummary.trim().length < 5) {
      showToast('Please enter a topic and explain what guidance you need.');
      return;
    }
    setSubmittingReq(true);
    try {
      await apiService.mentorship.request({
        mentorId: requestMentor.id,
        topic: reqTopic.trim(),
        learningSummary: reqSummary.trim(),
        preferredMethod: reqMethod,
        initialGoalTitle: reqInitialGoal.trim() || undefined,
      });
      setRequestMentor(null);
      await loadData();
      setActiveTab('sent');
      showToast(`Mentorship request sent to ${requestMentor.name}.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to send mentorship request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    status: 'ACCEPTED' | 'DECLINED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED',
    mentorFeedback?: string
  ) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await apiService.mentorship.updateStatus(id, { status, mentorFeedback });
      await loadData();
      showToast(`Mentorship updated (${status}).`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update mentorship.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddGoal = async (e: React.FormEvent, mentorshipId: string) => {
    e.preventDefault();
    if (newGoalTitle.trim().length < 2 || busyId) return;
    setBusyId(mentorshipId);
    try {
      await apiService.mentorship.addGoal(mentorshipId, {
        title: newGoalTitle.trim(),
        description: newGoalDesc.trim() || undefined,
      });
      setNewGoalTitle('');
      setNewGoalDesc('');
      await loadData();
      showToast('Mentorship goal added.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to add goal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleGoalStatus = async (
    mentorshipId: string,
    goalId: string,
    nextStatus: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
  ) => {
    try {
      await apiService.mentorship.updateGoal(mentorshipId, goalId, { status: nextStatus });
      await loadData();
      showToast('Goal progress updated.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to update goal.');
    }
  };

  const handleOpenChat = async (peerId: string) => {
    try {
      const res = await apiService.messaging.createOrGetConversation(peerId);
      navigate(`/messaging?conversationId=${encodeURIComponent(res.conversation.id)}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Messaging unavailable until mentorship is accepted.');
    }
  };

  return (
    <StudentShell>
      <main className="flex-1 p-gutter-md md:p-gutter-lg pb-20 max-w-7xl w-full mx-auto flex flex-col gap-8">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-display-md-mobile md:text-display-md text-on-surface">
              Learn From Those Who Have Been There.
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant mt-1 max-w-2xl">
              Connect with opted-in student mentors, set shared learning goals, and track progress.
            </p>
          </div>
          <Link
            to="/ai-matching?tab=preferences"
            className="px-4 py-2 rounded bg-surface-container border border-outline-variant text-cyan font-label text-label-sm hover:border-cyan"
          >
            Full Match Preferences
          </Link>
        </section>

        {/* Opt-in Mentor Availability Controls */}
        <form
          onSubmit={handleToggleMentorAvailability}
          className="bg-surface-container border border-outline-variant rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={openToMentoring}
              onChange={(e) => setOpenToMentoring(e.target.checked)}
              className="rounded bg-surface-container-low border-outline-variant text-primary focus:ring-cyan"
            />
            <span className="font-label text-label-md text-on-surface">
              Open to Mentoring Students
            </span>
          </label>
          <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="text"
              value={myMentorTopics}
              onChange={(e) => setMyMentorTopics(e.target.value)}
              placeholder="Mentoring topics (e.g. React, Python, System Design)"
              className="flex-1 rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingMentorPrefs}
              className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-sm hover:opacity-90 disabled:opacity-50 shrink-0"
            >
              {savingMentorPrefs ? 'Saving...' : 'Save Mentor Availability'}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline text-headline-md text-on-surface">
            Available Mentors ({filteredMentors.length})
          </h2>
          <input
            type="search"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            placeholder="Filter by mentor, skill, or topic..."
            className="rounded bg-surface-container-low border border-outline-variant px-3.5 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
          />
        </div>

        {availableTopicChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 -mt-2">
            <button
              type="button"
              onClick={() => setTopicFilter('')}
              className={`px-3 py-1 rounded-full font-label text-label-sm border transition-colors ${
                topicFilter.trim() === ''
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All Topics
            </button>
            {availableTopicChips.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => setTopicFilter(topic)}
                className={`px-3 py-1 rounded-full font-label text-label-sm border transition-colors ${
                  topicFilter.toLowerCase() === topic.toLowerCase()
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center text-on-surface-variant font-label">
            Loading mentorship network...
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
            {filteredMentors.length === 0 ? (
              <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center text-body-sm text-on-surface-variant">
                No opted-in mentors match your filter right now. Mentors must explicitly opt in via Match Preferences.
              </div>
            ) : (
              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredMentors.map((mentor) => (
                  <article
                    key={mentor.id}
                    className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-col gap-3">
                      <div>
                        <h3 className="font-headline text-title-lg text-on-surface">
                          {mentor.name}
                        </h3>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {mentor.college} · {mentor.department}
                        </p>
                        <p className="font-mono text-label-sm text-cyan mt-0.5">
                          {mentor.projectsCount} Portfolio Projects
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {mentor.knownSkills.slice(0, 4).map((s) => (
                          <span
                            key={s.id}
                            className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm"
                          >
                            {s.name} ({s.proficiencyLevel})
                          </span>
                        ))}
                      </div>
                      {mentor.mentoringTopics.length > 0 && (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          <strong className="text-on-surface">Topics:</strong>{' '}
                          {mentor.mentoringTopics.join(', ')}
                        </p>
                      )}
                      {mentor.bio && (
                        <p className="font-body text-body-sm text-on-surface-variant line-clamp-2">
                          {mentor.bio}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-outline-variant/60">
                      <button
                        type="button"
                        onClick={() => setDetailMentor(mentor)}
                        className="px-3 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                      >
                        View Details
                      </button>
                      {(() => {
                        const existingRel = mentorships.find(
                          (m) =>
                            m.mentorId === mentor.id &&
                            ['PENDING', 'ACCEPTED', 'ACTIVE'].includes(m.status)
                        );
                        if (existingRel?.status === 'PENDING') {
                          return (
                            <span className="flex-1 text-center px-3 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-sm">
                              Request Pending
                            </span>
                          );
                        }
                        if (existingRel) {
                          return (
                            <button
                              type="button"
                              onClick={() => handleOpenChat(mentor.id)}
                              className="flex-1 px-3 py-2 rounded bg-secondary text-on-secondary font-label text-label-sm"
                            >
                              Active · Message
                            </button>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => openRequestModal(mentor)}
                            className="flex-1 px-3 py-2 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-sm"
                          >
                            Request Mentorship
                          </button>
                        );
                      })()}
                    </div>
                  </article>
                ))}
              </section>
            )}

            {/* Mentorship Dashboard */}
            <section className="bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    My Mentorships &amp; Requests
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Review incoming requests, manage goals, and track mentorship completion.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'received', label: `Requests Received (${tabCounts.received})` },
                      { id: 'sent', label: `Requests Sent (${tabCounts.sent})` },
                      { id: 'active', label: `Active (${tabCounts.active})` },
                      { id: 'completed', label: `Completed (${tabCounts.completed})` },
                      { id: 'declined', label: `Declined / Cancelled (${tabCounts.declined})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={
                        activeTab === t.id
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
                  No mentorship records in this tab.
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {tabRows.map((item) => {
                    const partner = item.myRole === 'MENTOR' ? item.mentee : item.mentor;
                    const isExpanded = expandedId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="p-4 rounded-lg bg-surface border border-outline-variant flex flex-col gap-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-headline text-title-md text-on-surface">
                                {item.topic}
                              </h3>
                              <span className="px-2 py-0.5 rounded-full bg-surface-container-high font-mono text-[11px] text-cyan">
                                {item.status}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-[11px]">
                                Role: {item.myRole}
                              </span>
                            </div>
                            <p className="font-body text-body-sm text-on-surface-variant mt-1">
                              With <strong>{partner.name}</strong> · {item.preferredMethod}
                            </p>
                            <p className="font-body text-body-sm text-on-surface mt-1">
                              {item.learningSummary}
                            </p>
                            {item.mentorFeedback && (
                              <p className="font-body text-body-sm text-cyan mt-1">
                                Mentor Feedback: {item.mentorFeedback}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {item.myRole === 'MENTOR' && item.status === 'PENDING' && (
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
                            {item.myRole === 'MENTEE' && item.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(item.id, 'CANCELLED')}
                                className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-sm"
                              >
                                Cancel
                              </button>
                            )}
                            {(item.status === 'ACCEPTED' || item.status === 'ACTIVE') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenChat(partner.id)}
                                  className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                                >
                                  Message
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedId(isExpanded ? null : item.id);
                                    setFeedbackDraft(item.mentorFeedback ?? '');
                                    setNewGoalTitle('');
                                    setNewGoalDesc('');
                                  }}
                                  className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-cyan font-label text-label-sm"
                                >
                                  {isExpanded
                                    ? 'Hide Goals'
                                    : `Goals & Progress (${item.goals.length})`}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => handleStatusChange(item.id, 'COMPLETED')}
                                  className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm disabled:opacity-50"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => handleStatusChange(item.id, 'CANCELLED')}
                                  className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-error font-label text-label-sm disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="pt-3 border-t border-outline-variant flex flex-col gap-3">
                            <div className="flex flex-col gap-2">
                              <p className="font-label text-label-sm text-cyan">
                                Learning Objectives ({item.goals.length})
                              </p>
                              {item.goals.map((g) => (
                                <div
                                  key={g.id}
                                  className="p-3 rounded bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-2"
                                >
                                  <div>
                                    <p className="font-label text-label-md text-on-surface">
                                      {g.title}
                                    </p>
                                    {g.description && (
                                      <p className="font-body text-body-sm text-on-surface-variant">
                                        {g.description}
                                      </p>
                                    )}
                                  </div>
                                  <select
                                    value={g.status}
                                    onChange={(e) =>
                                      handleToggleGoalStatus(
                                        item.id,
                                        g.id,
                                        e.target.value as 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
                                      )
                                    }
                                    className="rounded bg-surface-container border border-outline-variant px-2.5 py-1 text-label-sm text-on-surface"
                                  >
                                    <option value="PENDING">PENDING</option>
                                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                                    <option value="COMPLETED">COMPLETED</option>
                                  </select>
                                </div>
                              ))}
                            </div>

                            <form
                              onSubmit={(e) => handleAddGoal(e, item.id)}
                              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                            >
                              <input
                                type="text"
                                required
                                value={newGoalTitle}
                                onChange={(e) => setNewGoalTitle(e.target.value)}
                                placeholder="New learning objective..."
                                className="rounded bg-surface-container-low border border-outline-variant px-3 py-1.5 text-body-sm text-on-surface"
                              />
                              <input
                                type="text"
                                value={newGoalDesc}
                                onChange={(e) => setNewGoalDesc(e.target.value)}
                                placeholder="Milestone notes (optional)"
                                className="rounded bg-surface-container-low border border-outline-variant px-3 py-1.5 text-body-sm text-on-surface"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                              >
                                Add Goal
                              </button>
                            </form>

                            {item.myRole === 'MENTOR' && (
                              <div className="flex items-center gap-2 pt-2">
                                <input
                                  type="text"
                                  value={feedbackDraft}
                                  onChange={(e) => setFeedbackDraft(e.target.value)}
                                  placeholder="Mentor progress feedback..."
                                  className="flex-1 rounded bg-surface-container-low border border-outline-variant px-3 py-1.5 text-body-sm text-on-surface"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStatusChange(item.id, 'ACTIVE', feedbackDraft)
                                  }
                                  className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm"
                                >
                                  Save Feedback
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Mentor Detail Modal */}
      {detailMentor && (
        <div
          onClick={() => setDetailMentor(null)}
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {detailMentor.name}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {detailMentor.college} · {detailMentor.department}
                </p>
              </div>
              <button type="button" onClick={() => setDetailMentor(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {detailMentor.bio && (
              <p className="font-body text-body-md text-on-surface">{detailMentor.bio}</p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {detailMentor.knownSkills.map((s) => (
                <span
                  key={s.id}
                  className="px-2.5 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm"
                >
                  {s.name} ({s.proficiencyLevel})
                </span>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
              <Link
                to={`/users/${detailMentor.id}/profile`}
                className="px-3.5 py-2 rounded bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm"
              >
                Full Profile
              </Link>
              <button
                type="button"
                onClick={() => {
                  const m = detailMentor;
                  setDetailMentor(null);
                  openRequestModal(m);
                }}
                className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
              >
                Request Mentorship
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Mentorship Modal */}
      {requestMentor && (
        <div
          onClick={() => setRequestMentor(null)}
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitRequest}
            className="w-full max-w-lg bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">
                Request Mentorship
              </h2>
              <button type="button" onClick={() => setRequestMentor(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Mentor: <strong className="text-cyan">{requestMentor.name}</strong>
            </p>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">Focus Topic</span>
              <input
                type="text"
                required
                value={reqTopic}
                onChange={(e) => setReqTopic(e.target.value)}
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">
                Explain what you want to learn
              </span>
              <textarea
                rows={3}
                required
                value={reqSummary}
                onChange={(e) => setReqSummary(e.target.value)}
                placeholder="Share your goals, current stage, and questions..."
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">
                Initial Learning Goal (optional)
              </span>
              <input
                type="text"
                value={reqInitialGoal}
                onChange={(e) => setReqInitialGoal(e.target.value)}
                placeholder="e.g. Complete system design review by Friday"
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">
                Preferred Method
              </span>
              <select
                value={reqMethod}
                onChange={(e) =>
                  setReqMethod(
                    e.target.value as 'ONLINE_CALL' | 'ASYNC_REVIEW' | 'IN_PERSON'
                  )
                }
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              >
                <option value="ONLINE_CALL">Online Video Call</option>
                <option value="ASYNC_REVIEW">Async Proof-of-Work Review</option>
                <option value="IN_PERSON">In Person</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={submittingReq}
              className="w-full px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-md"
            >
              {submittingReq ? 'Sending Request...' : 'Send Mentorship Request'}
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
