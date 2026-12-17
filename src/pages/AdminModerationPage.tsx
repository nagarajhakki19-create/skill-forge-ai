import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { InputField } from '../components/ui/InputField';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { useAuth } from '../context/AuthContext';
import {
  type IntegrityReviewStatus,
  registrationApi,
  storage,
} from '../services/registrationApi';
import {
  type AdminIntegritySessionDetail,
  type AdminIntegritySessionSummary,
  type IntegrityAuditLogItem,
  type UserRestrictionItem,
  ModerationAuditLog,
  ModerationIncident,
  safeConnectApi,
} from '../services/safeConnectApi';

const ADMIN_TOKEN_KEY = 'sf_admin_token';

type AdminTab = 'moderation' | 'integrity';

type IntegrityEventFilter =
  | 'ALL'
  | 'HEAD_MOVEMENT_PATTERN'
  | 'HEAD_ORIENTATION_REMINDER'
  | 'FACE_DETECTION_UNAVAILABLE'
  | 'ASSESSMENT_TAB_HIDDEN'
  | 'ASSESSMENT_TAB_VISIBLE'
  | 'WINDOW_FOCUS'
  | 'FULLSCREEN'
  | 'PRESENCE';

const INTEGRITY_EVENT_LABELS: Record<string, string> = {
  HEAD_MOVEMENT_PATTERN: 'Head Movement Pattern',
  HEAD_ORIENTATION_REMINDER: 'Head Orientation Reminder',
  FACE_DETECTION_UNAVAILABLE: 'Face Detection Unavailable',
  ASSESSMENT_TAB_HIDDEN: 'Assessment Tab Hidden',
  ASSESSMENT_TAB_VISIBLE: 'Assessment Tab Visible',
  WINDOW_BLUR: 'Window Lost Focus',
  WINDOW_FOCUS: 'Window Regained Focus',
  FULLSCREEN_ENTER: 'Fullscreen Entered',
  FULLSCREEN_EXIT: 'Fullscreen Exit',
  VISIBILITY_HIDDEN: 'Tab Visibility Lost',
  ZERO_PERSON_WARNING: 'Zero Person Detected',
  MULTIPLE_PEOPLE_WARNING: 'Multiple People Detected',
  CAMERA_DISCONNECTED: 'Camera Disconnected',
  DETECTION_UNAVAILABLE: 'Object Detection Unavailable',
  CAMERA_PERMISSION: 'Camera Permission',
  ASSESSMENT_STARTED: 'Assessment Started',
  ASSESSMENT_SUBMITTED: 'Assessment Submitted',
};

function matchesEventFilter(eventType: string, filter: IntegrityEventFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'WINDOW_FOCUS') {
    return eventType === 'WINDOW_BLUR' || eventType === 'WINDOW_FOCUS';
  }
  if (filter === 'FULLSCREEN') {
    return eventType === 'FULLSCREEN_ENTER' || eventType === 'FULLSCREEN_EXIT';
  }
  if (filter === 'PRESENCE') {
    return (
      eventType === 'CAMERA_DISCONNECTED' ||
      eventType === 'ZERO_PERSON_WARNING' ||
      eventType === 'MULTIPLE_PEOPLE_WARNING' ||
      eventType === 'DETECTION_UNAVAILABLE'
    );
  }
  return eventType === filter;
}

export const AdminModerationPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { logout, refreshUser } = useAuth();
  const [adminToken, setAdminToken] = useState<string>(
    () => localStorage.getItem(ADMIN_TOKEN_KEY) || storage.getAuthToken() || ''
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const deriveTabFromUrl = useCallback((): AdminTab => {
    return searchParams.get('tab') === 'integrity' ||
      location.pathname.includes('assessment-integrity')
      ? 'integrity'
      : 'moderation';
  }, [location.pathname, searchParams]);

  const [activeTab, setActiveTab] = useState<AdminTab>(deriveTabFromUrl);

  useEffect(() => {
    setActiveTab(deriveTabFromUrl());
  }, [deriveTabFromUrl]);

  // SafeConnect moderation state
  const [incidents, setIncidents] = useState<ModerationIncident[]>([]);
  const [urgentCount, setUrgentCount] = useState(0);
  const [mlHealth, setMlHealth] = useState<{
    available: boolean;
    modelId: string;
  } | null>(null);
  const [restrictions, setRestrictions] = useState<UserRestrictionItem[]>([]);
  const [incidentNotesById, setIncidentNotesById] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<ModerationAuditLog[]>([]);

  // Step 5 Assessment Integrity review state
  const [integritySessions, setIntegritySessions] = useState<AdminIntegritySessionSummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const selectedSessionIdRef = useRef<string>('');
  const [selectedDetail, setSelectedDetail] = useState<AdminIntegritySessionDetail | null>(null);
  const [integrityAuditLogs, setIntegrityAuditLogs] = useState<IntegrityAuditLogItem[]>([]);
  const [reviewNotesById, setReviewNotesById] = useState<Record<string, string>>({});
  const [reviewingEventId, setReviewingEventId] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState<IntegrityEventFilter>('ALL');

  const [loading, setLoading] = useState(false);

  const loadSessionDetail = useCallback(async (token: string, sessId: string) => {
    selectedSessionIdRef.current = sessId;
    if (!sessId) {
      setSelectedDetail(null);
      return;
    }
    try {
      const res = await safeConnectApi.getAdminIntegritySessionEvents(token, sessId);
      setSelectedDetail(res.data);
    } catch {
      setSelectedDetail(null);
    }
  }, []);

  const loadData = useCallback(
    async (token: string) => {
      setLoading(true);
      setAuthError(null);
      try {
        const [incRes, logRes, restRes, intRes, intLogRes] = await Promise.all([
          safeConnectApi.getAdminIncidents(token),
          safeConnectApi.getAdminAuditLogs(token),
          safeConnectApi.getAdminRestrictions(token),
          safeConnectApi.getAdminIntegritySummary(token),
          safeConnectApi.getAdminIntegrityAuditLogs(token),
        ]);
        setIncidents(incRes.incidents);
        setUrgentCount(incRes.urgentCount ?? 0);
        setMlHealth(incRes.mlServiceHealth ?? null);
        setRestrictions(restRes.restrictions ?? []);
        setAuditLogs(logRes.logs);
        setIntegritySessions(intRes.data.sessions);
        setIntegrityAuditLogs(intLogRes.data.logs);

        const currentSelected = selectedSessionIdRef.current;
        const nextSessionId =
          currentSelected &&
          intRes.data.sessions.some((s) => s.assessmentSessionId === currentSelected)
            ? currentSelected
            : intRes.data.sessions[0]?.assessmentSessionId || '';
        setSelectedSessionId(nextSessionId);
        if (nextSessionId) {
          await loadSessionDetail(token, nextSessionId);
        } else {
          setSelectedDetail(null);
        }
      } catch (err) {
        const status = (err as { status?: number })?.status;
        setAuthError(err instanceof Error ? err.message : 'Admin authorization required.');
        if (status === 401 || status === 403) {
          localStorage.removeItem(ADMIN_TOKEN_KEY);
          setAdminToken('');
        }
      } finally {
        setLoading(false);
      }
    },
    [loadSessionDetail]
  );

  useEffect(() => {
    document.title =
      activeTab === 'integrity'
        ? 'Assessment Integrity Review — SkillForge AI'
        : 'SafeConnect Admin Moderation — SkillForge AI';
    loadData(adminToken);
  }, [adminToken, activeTab, loadData]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await registrationApi.login(email, password, 'ADMIN');
      localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      storage.setAuthToken(res.token);
      setAdminToken(res.token);
      setPassword('');
      await refreshUser();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    }
  };

  const handleDecision = async (
    incidentId: string,
    decision:
      | 'APPROVE_RELEASE'
      | 'KEEP_BLOCKED'
      | 'MARK_REVIEWED'
      | 'DISMISS_FALSE_POSITIVE'
      | 'CONFIRM_VIOLATION'
  ) => {
    try {
      const customNote = incidentNotesById[incidentId]?.trim();
      const defaultNotes: Record<string, string> = {
        APPROVE_RELEASE: 'Moderator approved & released to recipient inbox.',
        DISMISS_FALSE_POSITIVE: 'Moderator dismissed false positive and released message.',
        MARK_REVIEWED: 'Moderator marked incident reviewed.',
        CONFIRM_VIOLATION: 'Moderator confirmed violation.',
        KEEP_BLOCKED: 'Moderator confirmed block.',
      };
      await safeConnectApi.decideIncident(
        adminToken,
        incidentId,
        decision,
        customNote || defaultNotes[decision]
      );
      await loadData(adminToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleTemporaryRestrict = async (
    userId: string,
    incidentId: string,
    durationHours: number
  ) => {
    try {
      const customNote = incidentNotesById[incidentId]?.trim();
      await safeConnectApi.applyTemporaryRestriction(adminToken, userId, {
        restrictionType: 'MESSAGING_SUSPENDED',
        reason:
          customNote ||
          `Authorized ${durationHours}h temporary messaging restriction applied from incident ${incidentId}.`,
        durationHours,
      });
      await loadData(adminToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to apply temporary restriction.');
    }
  };

  const handleRevokeRestriction = async (restrictionId: string) => {
    try {
      await safeConnectApi.revokeRestriction(adminToken, restrictionId);
      await loadData(adminToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to lift restriction.');
    }
  };

  const handleIntegrityReview = async (eventId: string, reviewStatus: IntegrityReviewStatus) => {
    if (reviewingEventId) return;
    setReviewingEventId(eventId);
    setAuthError(null);
    try {
      await safeConnectApi.reviewIntegrityEvent(
        adminToken,
        eventId,
        reviewStatus,
        reviewNotesById[eventId]?.trim() || undefined
      );
      await loadData(adminToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save review decision.');
    } finally {
      setReviewingEventId(null);
    }
  };

  const reviewBadgeVariant = (status: string): 'success' | 'warning' | 'error' | 'primary' => {
    if (status === 'REVIEWED' || status === 'DISMISSED') return 'success';
    if (status === 'NEEDS_FOLLOW_UP') return 'warning';
    return 'primary';
  };

  return (
    <div className="relative min-h-screen bg-background text-on-background font-body antialiased">
      <NeuralBackground />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <header className="rounded-lg bg-surface/90 border border-outline-variant p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="material-symbols-outlined text-cyan text-[24px]">
                admin_panel_settings
              </span>
              <h1 className="font-headline text-headline-md text-on-surface">
                {activeTab === 'integrity'
                  ? 'Assessment Integrity Review'
                  : 'SafeConnect Moderation Queue'}
              </h1>
              <Badge variant="primary" dot>
                Authorized Administrators Only
              </Badge>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              {activeTab === 'integrity'
                ? 'Lightweight metadata-only review summary. Zero camera frames or recordings are ever captured or exposed.'
                : 'Private message evidence is restricted to authorized moderators. All views and decisions are audit-logged.'}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Link to="/admin/overview">
              <Button variant="secondary" icon="dashboard">
                Admin Overview
              </Button>
            </Link>
            <Button
              variant="tertiary"
              icon="logout"
              onClick={async () => {
                await logout();
                setAdminToken('');
                navigate('/admin/login', { replace: true });
              }}
            >
              Sign Out
            </Button>
          </div>
        </header>

        {/* Admin Module Switcher */}
        <div className="flex flex-wrap gap-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'moderation'}
            onClick={() => {
              setActiveTab('moderation');
              setSearchParams({ tab: 'moderation' });
            }}
            className={`px-4 py-2 rounded font-label text-label-md border transition-colors ${
              activeTab === 'moderation'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            SafeConnect Moderation ({incidents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'integrity'}
            onClick={() => {
              setActiveTab('integrity');
              setSearchParams({ tab: 'integrity' });
            }}
            className={`px-4 py-2 rounded font-label text-label-md border transition-colors ${
              activeTab === 'integrity'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Assessment Integrity Review ({integritySessions.length})
          </button>
        </div>

        {authError && (
          <div className="rounded-md bg-error-container border border-error px-4 py-3 text-on-error-container font-body text-body-sm">
            {authError}
          </div>
        )}

        {!adminToken && authError ? (
          <Card variant="elevated" className="max-w-md mx-auto space-y-4">
            <h2 className="font-headline text-headline-md text-on-surface">Moderator Sign In</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Sign in with an authorized administrator account to review safety incidents and assessment integrity summaries.
            </p>
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <InputField
                label="Moderator Email"
                type="email"
                icon="mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <InputField
                label="Password"
                type="password"
                icon="lock"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter moderator password"
                required
              />
              <Button type="submit" variant="primary" icon="login" className="w-full">
                Sign In to Admin Portal
              </Button>
            </form>
          </Card>
        ) : activeTab === 'moderation' ? (
          <div className="space-y-5">
            {(urgentCount > 0 || mlHealth) && (
              <div className="rounded-lg bg-surface-container border border-outline-variant p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  {urgentCount > 0 && (
                    <Badge variant="error" dot>
                      {urgentCount} Urgent Violent-Threat Incident{urgentCount > 1 ? 's' : ''} Pending Review
                    </Badge>
                  )}
                  <Badge variant={mlHealth?.available ? 'success' : 'warning'}>
                    {mlHealth?.available
                      ? `AI Moderation Active: ${mlHealth.modelId}`
                      : 'AI Moderation Service Offline (Fail-Closed Mode)'}
                  </Badge>
                </div>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  Incident-scoped evidence only · Zero permanent auto-bans on single predictions
                </span>
              </div>
            )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Moderation Incidents ({incidents.length})
                </h2>
                <Button
                  variant="tertiary"
                  icon="refresh"
                  onClick={() => loadData(adminToken)}
                  disabled={loading}
                >
                  Refresh
                </Button>
              </div>

              {incidents.length === 0 ? (
                <Card variant="elevated">
                  <p className="font-body text-body-md text-on-surface-variant">
                    No moderation incidents queued.
                  </p>
                </Card>
              ) : (
                incidents.map((inc) => (
                  <Card key={inc.id} variant="elevated" className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {inc.urgent && (
                          <Badge variant="error" dot>
                            URGENT
                          </Badge>
                        )}
                        <Badge
                          variant={
                            inc.severity === 'CRITICAL' || inc.severity === 'HIGH'
                              ? 'error'
                              : 'warning'
                          }
                        >
                          {inc.severity}
                        </Badge>
                        <Badge variant="neutral">{inc.ml_category || inc.category}</Badge>
                        {typeof inc.detection_confidence === 'number' && (
                          <span className="font-mono text-[11px] text-cyan">
                            conf {Math.round(inc.detection_confidence * 100)}%
                          </span>
                        )}
                        <Badge
                          variant={
                            inc.status === 'RELEASED' || inc.status === 'DISMISSED'
                              ? 'success'
                              : inc.status === 'CONFIRMED_BLOCK'
                                ? 'error'
                                : 'primary'
                          }
                        >
                          {inc.status}
                        </Badge>
                      </div>
                      <span className="font-mono text-label-sm text-on-surface-variant">
                        {new Date(inc.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px] text-on-surface-variant">
                      <div>Incident ID: {inc.id}</div>
                      <div>Conversation Ref: {inc.conversation_id}</div>
                      <div>Sender Ref: {inc.reported_user_id}</div>
                      <div>Recipient Ref: {inc.recipient_id ?? 'N/A'}</div>
                    </div>

                    <div className="rounded bg-surface-container-low border border-outline-variant p-3 font-body text-body-sm text-on-surface">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant block mb-1">
                        Restricted Evidence Snippet
                      </span>
                      {inc.evidence_preview}
                    </div>

                    {inc.appeal_note && (
                      <div className="rounded bg-primary-container/40 border border-electric-violet/40 p-3 font-body text-body-sm text-on-primary-container">
                        <strong>Student Appeal:</strong> {inc.appeal_note}
                      </div>
                    )}

                    {inc.review_notes && (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        <strong>Admin Note:</strong> {inc.review_notes}
                      </p>
                    )}

                    <div className="space-y-2 pt-1 border-t border-outline-variant/60">
                      <input
                        type="text"
                        value={incidentNotesById[inc.id] ?? ''}
                        onChange={(e) =>
                          setIncidentNotesById((prev) => ({ ...prev, [inc.id]: e.target.value }))
                        }
                        placeholder="Administrative review notes (saved to audit log)..."
                        className="w-full rounded bg-surface border border-outline-variant px-3 py-1.5 text-body-sm text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        {(inc.status === 'OPEN' || inc.status === 'APPEALED') && (
                          <>
                            <Button
                              variant="primary"
                              icon="check_circle"
                              onClick={() => handleDecision(inc.id, 'DISMISS_FALSE_POSITIVE')}
                            >
                              Dismiss False Positive
                            </Button>
                            <Button
                              variant="secondary"
                              icon="fact_check"
                              onClick={() => handleDecision(inc.id, 'MARK_REVIEWED')}
                            >
                              Mark Reviewed
                            </Button>
                            <Button
                              variant="secondary"
                              icon="block"
                              onClick={() => handleDecision(inc.id, 'CONFIRM_VIOLATION')}
                            >
                              Confirm Violation
                            </Button>
                          </>
                        )}
                        <Button
                          variant="tertiary"
                          icon="timer"
                          onClick={() => handleTemporaryRestrict(inc.reported_user_id, inc.id, 24)}
                        >
                          Temp Restrict (24h)
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </section>

            <section className="lg:col-span-5 space-y-5">
              <div className="space-y-3">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Active Temporary Restrictions ({restrictions.length})
                </h2>
                <Card variant="elevated" className="space-y-3 max-h-[240px] overflow-y-auto">
                  {restrictions.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No active messaging restrictions.
                    </p>
                  ) : (
                    restrictions.map((r) => (
                      <div
                        key={r.id}
                        className="pb-2.5 border-b border-outline-variant last:border-b-0 last:pb-0 flex items-start justify-between gap-2"
                      >
                        <div className="text-body-sm">
                          <div className="font-mono text-label-sm text-warning">
                            {r.user?.name || r.userId} · {r.restrictionType}
                          </div>
                          <div className="text-on-surface-variant text-[12px]">{r.reason}</div>
                          <div className="font-mono text-[11px] text-on-surface-variant">
                            {r.expiresAt
                              ? `Expires: ${new Date(r.expiresAt).toLocaleString()}`
                              : 'Manual Review Required'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRevokeRestriction(r.id)}
                          className="px-2 py-1 rounded bg-surface-container border border-outline-variant hover:border-cyan font-label text-label-sm text-cyan shrink-0"
                        >
                          Lift
                        </button>
                      </div>
                    ))
                  )}
                </Card>
              </div>

              <div className="space-y-3">
                <h2 className="font-headline text-title-lg text-on-surface">Moderator Audit Log</h2>
                <Card variant="elevated" className="space-y-3 max-h-[380px] overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="pb-3 border-b border-outline-variant last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-label-sm text-cyan">{log.action}</span>
                        <span className="font-mono text-[11px] text-on-surface-variant">
                          {new Date(log.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
                        {log.details}
                      </p>
                    </div>
                  ))}
                </Card>
              </div>
            </section>
          </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-lg bg-surface-container border border-cyan/40 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 max-w-3xl">
                <span className="material-symbols-outlined text-cyan text-[20px] mt-0.5">
                  balance
                </span>
                <p className="font-body text-body-sm text-on-surface-variant">
                  <strong className="text-on-surface">Fair Review Policy:</strong> Monitoring
                  events are technical signals and do not independently establish misconduct. Review
                  the assessment context before making a decision. Zero webcam footage or images
                  exist in storage.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="integrity-event-filter"
                  className="font-mono text-[11px] text-on-surface-variant"
                >
                  Filter Signal:
                </label>
                <select
                  id="integrity-event-filter"
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value as IntegrityEventFilter)}
                  className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-1.5 font-mono text-[12px] text-on-surface focus:outline-none focus:border-cyan"
                >
                  <option value="ALL">All Categories</option>
                  <option value="HEAD_MOVEMENT_PATTERN">Head movement pattern</option>
                  <option value="HEAD_ORIENTATION_REMINDER">Head orientation reminder</option>
                  <option value="FACE_DETECTION_UNAVAILABLE">Face detection unavailable</option>
                  <option value="ASSESSMENT_TAB_HIDDEN">Assessment tab hidden</option>
                  <option value="ASSESSMENT_TAB_VISIBLE">Assessment tab visible</option>
                  <option value="WINDOW_FOCUS">Window focus changes</option>
                  <option value="FULLSCREEN">Fullscreen entry / exit</option>
                  <option value="PRESENCE">Camera &amp; person presence</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Session Summary List */}
              <section className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-title-lg text-on-surface">
                    Assessment Sessions ({integritySessions.length})
                  </h2>
                  <Button
                    variant="tertiary"
                    icon="refresh"
                    onClick={() => loadData(adminToken)}
                    disabled={loading}
                  >
                    Refresh
                  </Button>
                </div>

                {(() => {
                  const filteredSessions =
                    eventFilter === 'ALL'
                      ? integritySessions
                      : integritySessions.filter((sess) =>
                          (sess.eventTypes ?? []).some((t) => matchesEventFilter(t, eventFilter))
                        );

                  if (filteredSessions.length === 0) {
                    return (
                      <Card variant="elevated">
                        <p className="font-body text-body-md text-on-surface-variant">
                          {integritySessions.length === 0
                            ? 'No assessment integrity sessions recorded yet.'
                            : 'No sessions match the selected event category filter.'}
                        </p>
                      </Card>
                    );
                  }

                  return filteredSessions.map((sess) => {
                    const isSelected = sess.assessmentSessionId === selectedSessionId;
                    return (
                      <button
                        key={sess.assessmentSessionId}
                        type="button"
                        onClick={() => {
                          setSelectedSessionId(sess.assessmentSessionId);
                          loadSessionDetail(adminToken, sess.assessmentSessionId);
                        }}
                        className={`w-full text-left rounded-lg border p-4 transition-colors space-y-2.5 ${
                          isSelected
                            ? 'bg-primary-container/40 border-electric-violet'
                            : 'bg-surface-container border-outline-variant hover:border-cyan/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-headline text-title-md text-on-surface">
                            {sess.studentName}
                          </span>
                          <Badge variant={reviewBadgeVariant(sess.aggregateReviewStatus)}>
                            {sess.aggregateReviewStatus}
                          </Badge>
                        </div>

                        <div className="font-mono text-[11px] text-on-surface-variant space-y-0.5">
                          <div>Student ID: {sess.studentId}</div>
                          <div>Assessment ID: {sess.assessmentSessionId}</div>
                          <div>
                            Completion: {sess.completionStatus} ({sess.submittedAssessments}/
                            {sess.totalAssessments})
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-surface border border-outline-variant text-cyan">
                            Info: {sess.infoCount}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-surface border border-warning/40 text-warning">
                            Warnings: {sess.warningCount}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-surface border border-error/40 text-error">
                            Review Req: {sess.reviewRequiredCount}
                          </span>
                        </div>

                        <div className="font-mono text-[11px] text-on-surface-variant">
                          Latest: {new Date(sess.latestEventAt).toLocaleString()}
                        </div>
                      </button>
                    );
                  });
                })()}
              </section>

              {/* Event Timeline & Reviewer Decision Panel */}
              <section className="lg:col-span-7 space-y-5">
                {selectedDetail ? (
                  <Card variant="elevated" className="space-y-4">
                    <div className="flex items-start justify-between gap-3 flex-wrap border-b border-outline-variant pb-3">
                      <div>
                        <h3 className="font-headline text-title-lg text-on-surface">
                          {selectedDetail.session.studentName} — Integrity Events
                        </h3>
                        <p className="font-mono text-label-sm text-on-surface-variant mt-0.5">
                          Session: {selectedDetail.session.assessmentSessionId} · Camera:{' '}
                          {selectedDetail.session.cameraStatus}
                        </p>
                      </div>
                      <Badge variant="neutral">Metadata-Only · Zero Footage</Badge>
                    </div>

                    {(() => {
                      const filteredEvents =
                        eventFilter === 'ALL'
                          ? selectedDetail.events
                          : selectedDetail.events.filter((ev) =>
                              matchesEventFilter(ev.eventType, eventFilter)
                            );

                      if (filteredEvents.length === 0) {
                        return (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {selectedDetail.events.length === 0
                              ? 'No integrity events logged for this assessment session.'
                              : 'No events in this session match the selected filter.'}
                          </p>
                        );
                      }

                      return (
                        <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                          {filteredEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="rounded-lg bg-surface-container-low border border-outline-variant p-4 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge
                                  variant={
                                    ev.severity === 'REVIEW_REQUIRED'
                                      ? 'error'
                                      : ev.severity === 'WARNING'
                                        ? 'warning'
                                        : 'neutral'
                                  }
                                >
                                  {ev.severity}
                                </Badge>
                                <span className="font-mono text-label-sm text-cyan">
                                  {INTEGRITY_EVENT_LABELS[ev.eventType] ?? ev.eventType}
                                </span>
                                <span className="font-mono text-[10px] text-on-surface-variant">
                                  ({ev.eventType})
                                </span>
                                <Badge variant={reviewBadgeVariant(ev.reviewStatus)}>
                                  {ev.reviewStatus}
                                </Badge>
                              </div>
                              <span className="font-mono text-[11px] text-on-surface-variant">
                                {new Date(ev.occurredAt).toLocaleString()}
                              </span>
                            </div>

                            <p className="font-body text-body-sm text-on-surface">
                              {ev.description}
                            </p>

                            {ev.studentExplanation && (
                              <div className="rounded bg-primary-container/30 border border-electric-violet/40 p-2.5 font-body text-body-sm text-on-surface">
                                <strong className="text-cyan">Student Explanation:</strong>{' '}
                                {ev.studentExplanation}
                              </div>
                            )}

                            {ev.reviewerNotes && (
                              <p className="font-body text-body-sm text-on-surface-variant">
                                <strong>Reviewer Note ({ev.reviewerName ?? ev.reviewerId}):</strong>{' '}
                                {ev.reviewerNotes}
                              </p>
                            )}

                            <div className="pt-2 border-t border-outline-variant/60 space-y-2">
                              <input
                                type="text"
                                value={reviewNotesById[ev.id] ?? ''}
                                onChange={(e) =>
                                  setReviewNotesById((prev) => ({
                                    ...prev,
                                    [ev.id]: e.target.value,
                                  }))
                                }
                                placeholder="Reviewer decision note (optional)..."
                                className="w-full rounded bg-surface border border-outline-variant px-3 py-1.5 text-body-sm text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={reviewingEventId === ev.id}
                                  onClick={() => handleIntegrityReview(ev.id, 'REVIEWED')}
                                  className="px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-sm disabled:opacity-50"
                                >
                                  Mark Reviewed
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingEventId === ev.id}
                                  onClick={() => handleIntegrityReview(ev.id, 'DISMISSED')}
                                  className="px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm disabled:opacity-50"
                                >
                                  Dismiss False Positive
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewingEventId === ev.id}
                                  onClick={() => handleIntegrityReview(ev.id, 'NEEDS_FOLLOW_UP')}
                                  className="px-3 py-1.5 rounded bg-surface-container border border-warning/60 text-warning font-label text-label-sm disabled:opacity-50"
                                >
                                  Needs Follow-Up
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                        </div>
                      );
                    })()}
                  </Card>
                ) : (
                  <Card variant="elevated">
                    <p className="font-body text-body-md text-on-surface-variant">
                      Select an assessment session on the left to review its integrity event metadata.
                    </p>
                  </Card>
                )}

                <Card variant="elevated" className="space-y-3">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Reviewer Audit Trail ({integrityAuditLogs.length})
                  </h3>
                  {integrityAuditLogs.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No integrity reviewer actions logged yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-56 overflow-y-auto">
                      {integrityAuditLogs.map((log) => (
                        <div
                          key={log.id}
                          className="pb-2 border-b border-outline-variant last:border-b-0 last:pb-0"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-label-sm text-cyan">{log.action}</span>
                            <span className="font-mono text-[11px] text-on-surface-variant">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                            {log.details}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
