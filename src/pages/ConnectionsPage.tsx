import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { StudentShell } from '../components/layout/StudentShell';
import {
  ApiError,
  apiService,
  type ConnectionPeerItem,
  type ConnectionRequestItem,
  type MatchResultItem,
} from '../services/api';

type ConnTab = 'all' | 'received' | 'sent' | 'suggested' | 'blocked';

interface BlockedPeerItem {
  id: string;
  blockedUserId: string;
  name: string;
  college: string;
  department: string;
  reason: string | null;
  createdAt: string;
}

export const ConnectionsPage: React.FC = () => {
  const navigate = useNavigate();

  const [connections, setConnections] = useState<ConnectionPeerItem[]>([]);
  const [received, setReceived] = useState<ConnectionRequestItem[]>([]);
  const [sent, setSent] = useState<ConnectionRequestItem[]>([]);
  const [suggested, setSuggested] = useState<MatchResultItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedPeerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ConnTab>('all');
  const [search, setSearch] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [connRes, reqRes, matchRes, mentorMatchRes, blockRes] = await Promise.all([
        apiService.connections.list(),
        apiService.connections.requests(),
        apiService.matches.list({ limit: 20 }),
        apiService.matches.mentors({ limit: 20 }).catch(() => ({ matches: [] })),
        apiService.safety.listBlocks().catch(() => ({ blocks: [] })),
      ]);
      setConnections(connRes.connections);
      setReceived(reqRes.received);
      setSent(reqRes.sent);
      setBlockedUsers(blockRes.blocks);

      const connectedOrPendingIds = new Set([
        ...connRes.connections.map((c) => c.user.id),
        ...reqRes.received.map((r) => r.user.id),
        ...reqRes.sent.map((s) => s.user.id),
      ]);
      const seenSuggested = new Set<string>();
      const mergedSuggested: MatchResultItem[] = [];
      for (const m of [...matchRes.matches, ...mentorMatchRes.matches]) {
        if (connectedOrPendingIds.has(m.userId) || seenSuggested.has(m.userId)) continue;
        seenSuggested.add(m.userId);
        mergedSuggested.push(m);
      }
      setSuggested(mergedSuggested);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load connections.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Connections — SkillForge AI';
    loadData();
  }, [loadData]);

  const handleSendRequest = async (receiverId: string, name: string) => {
    if (busyId) return;
    setBusyId(receiverId);
    try {
      await apiService.connections.request({ receiverId });
      await loadData();
      showToast(`Connection request sent to ${name}.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to send connection request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (id: string, name: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await apiService.connections.accept(id);
      await loadData();
      showToast(`Connected with ${name}! Private messaging is now unlocked.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to accept request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await apiService.connections.decline(id);
      await loadData();
      showToast('Connection request declined.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to decline request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveOrCancel = async (id: string, msg: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await apiService.connections.removeOrCancel(id);
      await loadData();
      showToast(msg);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Operation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (blockedUserId: string, name: string) => {
    if (busyId) return;
    setBusyId(blockedUserId);
    try {
      await apiService.safety.unblockUser(blockedUserId);
      await loadData();
      showToast(`Unblocked ${name}.`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to unblock user.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMessagePeer = async (peerId: string) => {
    if (busyId) return;
    setBusyId(peerId);
    try {
      const res = await apiService.messaging.createOrGetConversation(peerId);
      navigate(`/messaging?conversationId=${encodeURIComponent(res.conversation.id)}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to open conversation.');
    } finally {
      setBusyId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredConnections = useMemo(
    () =>
      connections.filter(
        (c) =>
          !q ||
          `${c.user.name} ${c.user.college} ${c.user.department} ${c.user.knownSkills.map((s) => s.name).join(' ')}`
            .toLowerCase()
            .includes(q)
      ),
    [connections, q]
  );

  const filteredReceived = useMemo(
    () =>
      received.filter(
        (r) =>
          !q ||
          `${r.user.name} ${r.user.college} ${r.user.department} ${r.user.knownSkills.join(' ')}`
            .toLowerCase()
            .includes(q)
      ),
    [received, q]
  );

  const filteredSent = useMemo(
    () =>
      sent.filter(
        (s) =>
          !q ||
          `${s.user.name} ${s.user.college} ${s.user.department} ${s.user.knownSkills.join(' ')}`
            .toLowerCase()
            .includes(q)
      ),
    [sent, q]
  );

  const filteredSuggested = useMemo(
    () =>
      suggested.filter(
        (m) =>
          !q ||
          `${m.name} ${m.college} ${m.department} ${m.knownSkills.map((s) => s.name).join(' ')}`
            .toLowerCase()
            .includes(q)
      ),
    [suggested, q]
  );

  const filteredBlocked = useMemo(
    () =>
      blockedUsers.filter(
        (b) =>
          !q ||
          `${b.name} ${b.college} ${b.department} ${b.reason ?? ''}`.toLowerCase().includes(q)
      ),
    [blockedUsers, q]
  );

  return (
    <StudentShell
      headerRight={
        <Link
          to="/explore-students"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
        >
          <span className="material-symbols-outlined text-[16px]">person_add</span>
          <span>Discover Students</span>
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg pb-20 max-w-7xl w-full mx-auto flex flex-col gap-6">
        <section>
          <h1 className="font-display text-display-md-mobile md:text-display-md text-on-surface">
            Your Network. Your Opportunities.
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant mt-1">
            Manage verified student connections. Private messaging unlocks only after mutual acceptance.
          </p>
        </section>

        <div className="rounded-lg bg-surface-container/80 border border-outline-variant px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-cyan text-[20px]">lock</span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Protected by SafeConnect: Private chat stays locked until a connection or mentorship request is accepted.
            </span>
          </div>
          <span className="font-mono text-label-sm text-cyan hidden sm:inline">MUTUAL CONSENT</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `All Connections (${connections.length})` },
                { id: 'received', label: `Received Requests (${received.length})` },
                { id: 'sent', label: `Sent Requests (${sent.length})` },
                { id: 'suggested', label: `Suggested (${suggested.length})` },
                { id: 'blocked', label: `Blocked (${blockedUsers.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={
                  activeTab === t.id
                    ? 'px-4 py-2 rounded-full bg-primary-container border border-electric-violet text-on-primary-container font-label text-label-md'
                    : 'px-4 py-2 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-md'
                }
              >
                {t.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search connections..."
            className="rounded bg-surface-container-low border border-outline-variant px-3.5 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
          />
        </div>

        {loading && (
          <div className="p-8 rounded-xl bg-surface-container border border-outline-variant text-center text-on-surface-variant font-label">
            Loading network...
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

        {!loading && !error && activeTab === 'all' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredConnections.length === 0 ? (
              <div className="col-span-full p-10 rounded-xl bg-surface-container border border-outline-variant text-center flex flex-col items-center gap-3">
                <div>
                  <p className="font-headline text-title-md text-on-surface">
                    No accepted connections yet
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant mt-1">
                    Review incoming requests or browse Suggested students and mentors to build your network.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('suggested')}
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
                  >
                    Browse Suggested ({suggested.length})
                  </button>
                  <Link
                    to="/mentorship"
                    className="px-4 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                  >
                    Explore Mentors
                  </Link>
                </div>
              </div>
            ) : (
              filteredConnections.map((item) => (
                <article
                  key={item.connectionId}
                  className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-headline text-title-md text-on-surface">
                          {item.user.name}
                        </h2>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {item.user.college} · {item.user.department}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                        Connected
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.user.knownSkills.slice(0, 4).map((s) => (
                        <span
                          key={s.id}
                          className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm"
                        >
                          {s.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-outline-variant/60">
                    <Link
                      to={`/users/${item.user.id}/profile`}
                      className="flex-1 text-center px-3 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                    >
                      Profile
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleMessagePeer(item.user.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-[16px]">chat</span>
                      <span>Message</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Remove connection"
                      onClick={() =>
                        handleRemoveOrCancel(item.connectionId, 'Connection removed.')
                      }
                      className="px-2.5 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-error"
                    >
                      <span className="material-symbols-outlined text-[16px]">person_remove</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {!loading && !error && activeTab === 'received' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredReceived.length === 0 ? (
              <div className="col-span-full p-10 rounded-xl bg-surface-container border border-outline-variant text-center text-body-sm text-on-surface-variant">
                No incoming connection requests right now.
              </div>
            ) : (
              filteredReceived.map((r) => (
                <article
                  key={r.id}
                  className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <h2 className="font-headline text-title-md text-on-surface">{r.user.name}</h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {r.user.college} · {r.user.department}
                    </p>
                    {r.message && (
                      <p className="font-body text-body-sm text-on-surface-variant mt-2">
                        "{r.message}"
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-outline-variant/60">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleAccept(r.id, r.user.name)}
                      className="px-3 py-2 rounded bg-secondary text-on-secondary font-label text-label-sm disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleDecline(r.id)}
                      className="px-3 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-sm disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {!loading && !error && activeTab === 'sent' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSent.length === 0 ? (
              <div className="col-span-full p-10 rounded-xl bg-surface-container border border-outline-variant text-center text-body-sm text-on-surface-variant">
                No pending outgoing connection requests.
              </div>
            ) : (
              filteredSent.map((s) => (
                <article
                  key={s.id}
                  className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <h2 className="font-headline text-title-md text-on-surface">{s.user.name}</h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {s.user.college} · {s.user.department}
                    </p>
                    <p className="font-mono text-label-sm text-on-surface-variant mt-2">
                      Pending acceptance · Messaging locked
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() =>
                      handleRemoveOrCancel(s.id, 'Pending connection request cancelled.')
                    }
                    className="w-full px-3 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant font-label text-label-sm disabled:opacity-50"
                  >
                    Cancel Request
                  </button>
                </article>
              ))
            )}
          </section>
        )}

        {!loading && !error && activeTab === 'suggested' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSuggested.length === 0 ? (
              <div className="col-span-full p-10 rounded-xl bg-surface-container border border-outline-variant text-center text-body-sm text-on-surface-variant">
                No additional suggested students right now.
              </div>
            ) : (
              filteredSuggested.map((m) => (
                <article
                  key={m.userId}
                  className="bg-surface-container border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-headline text-title-md text-on-surface">{m.name}</h2>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {m.college} · {m.department}
                        </p>
                      </div>
                      <span className="font-mono text-label-sm text-cyan">{m.score}/100</span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant mt-2">
                      {m.explanations[0]}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-outline-variant/60">
                    <Link
                      to={`/users/${m.userId}/profile`}
                      className="px-3 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                    >
                      Profile
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === m.userId}
                      onClick={() => handleSendRequest(m.userId, m.name)}
                      className="flex-1 px-3 py-2 rounded bg-primary text-on-primary font-label text-label-sm disabled:opacity-50"
                    >
                      {busyId === m.userId ? 'Sending...' : 'Send Connection Request'}
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {!loading && !error && activeTab === 'blocked' && (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredBlocked.length === 0 ? (
              <div className="col-span-full p-10 rounded-xl bg-surface-container border border-outline-variant text-center text-body-sm text-on-surface-variant">
                You have not blocked any students.
              </div>
            ) : (
              filteredBlocked.map((b) => (
                <article
                  key={b.id}
                  className="bg-surface-container border border-error/40 rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <h2 className="font-headline text-title-md text-on-surface">{b.name}</h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {b.college} · {b.department}
                    </p>
                    {b.reason && (
                      <p className="font-body text-body-sm text-on-error-container mt-2">
                        Reason: {b.reason}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busyId === b.blockedUserId}
                    onClick={() => handleUnblock(b.blockedUserId, b.name)}
                    className="w-full px-3 py-2 rounded bg-surface-container-high border border-cyan text-cyan font-label text-label-sm disabled:opacity-50"
                  >
                    {busyId === b.blockedUserId ? 'Unblocking...' : 'Unblock User'}
                  </button>
                </article>
              ))
            )}
          </section>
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
