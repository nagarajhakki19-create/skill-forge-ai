import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StudentShell } from '../components/layout/StudentShell';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiService } from '../services/api';
import {
  ChatMessage,
  ConversationSummary,
  LinkScan,
  safeConnectApi,
} from '../services/safeConnectApi';

interface QuickPeer {
  id: string;
  name: string;
  subtitle: string;
  kind: 'Connection' | 'Mentorship';
}

interface DiscoverMember {
  id: string;
  name: string;
  subtitle: string;
  isMentor: boolean;
  pendingSent: boolean;
}

function getInitials(name?: string): string {
  if (!name) return 'SF';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function renderContentWithSafeLinks(content: string, linkScans: LinkScan[]) {
  const urlRegex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi;
  const parts = content.split(urlRegex);
  return parts.map((part, idx) => {
    if (!/^https?:\/\//i.test(part)) return <React.Fragment key={idx}>{part}</React.Fragment>;
    const scan = linkScans.find((l) => l.url === part);
    if (scan && scan.status === 'SAFE') {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 underline text-cyan hover:text-on-surface break-all"
        >
          <span>{part}</span>
          <span className="material-symbols-outlined text-[13px]" title="Verified Safe Link">
            verified_user
          </span>
        </a>
      );
    }
    return (
      <span
        key={idx}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-error-container/70 border border-error/50 text-on-error-container font-mono text-label-sm"
        title={scan?.reason ?? 'Unverified URL blocked until scanned'}
      >
        <span className="material-symbols-outlined text-[13px] text-error">link_off</span>
        <span>[Blocked {scan?.status ?? 'UNVERIFIED'} URL]</span>
      </span>
    );
  });
}

export const SafeConnectMessagingPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedConvId = searchParams.get('conversationId') || '';

  const [currentUserId, setCurrentUserId] = useState<string>(user?.id ?? '');
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [quickPeers, setQuickPeers] = useState<QuickPeer[]>([]);
  const [discoverMembers, setDiscoverMembers] = useState<DiscoverMember[]>([]);
  const [connectingPeerId, setConnectingPeerId] = useState<string | null>(null);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [startingConvPeerId, setStartingConvPeerId] = useState<string | null>(null);
  const [activeConvId, setActiveConvId] = useState<string>(requestedConvId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<'ACCEPTED' | 'PENDING' | 'BLOCKED' | 'NONE'>('ACCEPTED');
  const [blockedBy, setBlockedBy] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    sampleText?: string;
  } | null>(null);

  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [profileBlocked, setProfileBlocked] = useState(false);
  const [restrictionNotice, setRestrictionNotice] = useState<string | null>(null);
  const [warningPrompt, setWarningPrompt] = useState<{ reason: string; draftText: string } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [appealedIds, setAppealedIds] = useState<Set<string>>(new Set());
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [moderationHealth, setModerationHealth] = useState<{
    available: boolean;
    modelId: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const [data, connRes, mentRes, reqRes, matchRes, mentorMatchRes] = await Promise.all([
        safeConnectApi.getConversations(),
        apiService.connections.list().catch(() => ({ connections: [] })),
        apiService.mentorship.list().catch(() => ({ mentorships: [] })),
        apiService.connections.requests().catch(() => ({ received: [], sent: [] })),
        apiService.matches.list({ limit: 12 }).catch(() => ({ matches: [] })),
        apiService.matches.mentors({ limit: 8 }).catch(() => ({ matches: [] })),
      ]);

      setCurrentUserId(data.user.id);
      setConversations(data.conversations);

      const existingPeerIds = new Set(
        data.conversations.map((c) => c.peer?.id).filter((id): id is string => Boolean(id))
      );
      const peerMap = new Map<string, QuickPeer>();
      for (const c of connRes.connections) {
        if (!existingPeerIds.has(c.user.id) && !peerMap.has(c.user.id)) {
          peerMap.set(c.user.id, {
            id: c.user.id,
            name: c.user.name,
            subtitle: `${c.user.college} · ${c.user.department}`,
            kind: 'Connection',
          });
        }
      }
      for (const m of mentRes.mentorships) {
        if (m.status !== 'ACCEPTED' && m.status !== 'ACTIVE') continue;
        const partner = m.myRole === 'MENTOR' ? m.mentee : m.mentor;
        if (!existingPeerIds.has(partner.id) && !peerMap.has(partner.id)) {
          peerMap.set(partner.id, {
            id: partner.id,
            name: partner.name,
            subtitle: `Mentorship · ${m.topic}`,
            kind: 'Mentorship',
          });
        }
      }
      setQuickPeers(Array.from(peerMap.values()));

      const sentRequestIds = new Set(reqRes.sent.map((r) => r.user.id));
      const connectedOrQuickIds = new Set([
        data.user.id,
        ...existingPeerIds,
        ...peerMap.keys(),
        ...connRes.connections.map((c) => c.user.id),
      ]);
      const discoverMap = new Map<string, DiscoverMember>();
      for (const m of [...mentorMatchRes.matches, ...matchRes.matches]) {
        if (connectedOrQuickIds.has(m.userId) || discoverMap.has(m.userId)) continue;
        discoverMap.set(m.userId, {
          id: m.userId,
          name: m.name,
          subtitle: `${m.college} · ${m.department}`,
          isMentor: Boolean(m.openToMentoring),
          pendingSent: sentRequestIds.has(m.userId),
        });
      }
      setDiscoverMembers(Array.from(discoverMap.values()).slice(0, 6));

      setActiveConvId((prev) => {
        if (requestedConvId && data.conversations.some((c) => c.id === requestedConvId)) {
          return requestedConvId;
        }
        if (prev && data.conversations.some((c) => c.id === prev)) {
          return prev;
        }
        return data.conversations[0]?.id || '';
      });
    } finally {
      setLoadingConvs(false);
    }
  }, [requestedConvId]);

  const loadMessages = useCallback(async (convId: string, markAsRead = true) => {
    if (!convId) return;
    const res = await safeConnectApi.getMessages(convId);
    setMessages(res.messages);
    setConnectionStatus(res.connectionStatus);
    setBlockedBy(res.blockedBy);
    setAppealedIds((prev) => {
      const next = new Set(prev);
      for (const m of res.messages) {
        if (m.appealStatus === 'APPEALED') {
          next.add(m.id);
        }
      }
      return next;
    });
    if (markAsRead) {
      apiService.messaging.markRead(convId).catch(() => null);
    }
  }, []);

  useEffect(() => {
    document.title = 'SafeConnect Inbox — SkillForge AI';
    loadConversations().catch((e) => setToastMsg(e instanceof Error ? e.message : 'Unable to load inbox.'));
    safeConnectApi
      .getModerationStatus()
      .then((h) => setModerationHealth({ available: h.available, modelId: h.modelId }))
      .catch(() => setModerationHealth({ available: false, modelId: 'microsoft/mdeberta-v3-base' }));
  }, [loadConversations]);

  useEffect(() => {
    setProfileBlocked(false);
    setRestrictionNotice(null);
    setWarningPrompt(null);
    if (!activeConvId) {
      setMessages([]);
      return;
    }

    loadMessages(activeConvId, true).catch((e) =>
      setToastMsg(e instanceof Error ? e.message : 'Unable to load messages.')
    );

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadMessages(activeConvId, false).catch(() => null);
      }
    }, 5000);

    return () => window.clearInterval(timer);
  }, [activeConvId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter(
      (c) =>
        !q ||
        `${c.peer?.fullName || ''} ${c.peer?.college || ''} ${c.lastMessage || ''}`
          .toLowerCase()
          .includes(q)
    );
  }, [conversations, searchQuery]);

  const filteredQuickPeers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quickPeers.filter(
      (p) => !q || `${p.name} ${p.subtitle}`.toLowerCase().includes(q)
    );
  }, [quickPeers, searchQuery]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const handleStartConversation = async (peerId: string) => {
    if (startingConvPeerId) return;
    setStartingConvPeerId(peerId);
    setToastMsg(null);
    try {
      const res = await apiService.messaging.createOrGetConversation(peerId);
      const newConvId = res.conversation.id;
      setSearchParams({ conversationId: newConvId });
      await loadConversations();
      setActiveConvId(newConvId);
    } catch (err) {
      setToastMsg(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to start conversation.'
      );
    } finally {
      setStartingConvPeerId(null);
    }
  };

  const handleQuickConnect = async (peerId: string, name: string) => {
    if (connectingPeerId) return;
    setConnectingPeerId(peerId);
    setToastMsg(null);
    try {
      await apiService.connections.request({ receiverId: peerId });
      setDiscoverMembers((prev) =>
        prev.map((m) => (m.id === peerId ? { ...m, pendingSent: true } : m))
      );
      setToastMsg(`Connection request sent to ${name}.`);
    } catch (err) {
      setToastMsg(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to send connection request.'
      );
    } finally {
      setConnectingPeerId(null);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadConversations();
      if (activeConvId) {
        await loadMessages(activeConvId, true);
      }
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Refresh failed.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let sampleText = '';
    try {
      sampleText = await file.slice(0, 4096).text();
    } catch {
      sampleText = '';
    }
    setPendingAttachment({
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      sampleText,
    });
    e.target.value = '';
  };

  const submitMessage = async (confirmWarning = false) => {
    const text = confirmWarning && warningPrompt ? warningPrompt.draftText : inputText.trim();
    if ((!text && !pendingAttachment) || sending || !activeConvId) return;

    setSending(true);
    setToastMsg(null);
    const clientNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const res = await safeConnectApi.sendMessage(activeConvId, {
        content: text,
        attachment: pendingAttachment,
        confirmWarning,
        clientNonce,
      });

      if (res.outcome === 'WARNING') {
        setWarningPrompt({
          reason: res.reason || 'Please review your message before sending.',
          draftText: text,
        });
      } else {
        setWarningPrompt(null);
        setInputText('');
        setPendingAttachment(null);
        if (res.message) {
          setMessages((prev) => [...prev, res.message!]);
        }
        if (res.serviceUnavailable) {
          setToastMsg(
            res.reason ||
              'Moderation service is unavailable. Your message was held safely and was not delivered. Use Retry Moderation on the held message.'
          );
        } else if (res.profileBlocked || res.temporaryRestrictionApplied) {
          const notice =
            res.reason ||
            'Violent threat or severe abuse detected by SafeConnect AI. Your account has been blocked from messaging in this conversation and reported to Administrators.';
          setProfileBlocked(true);
          setRestrictionNotice(notice);
          setConnectionStatus('BLOCKED');
          setBlockedBy(activeConv?.peer?.id ?? 'SYSTEM');
          setToastMsg(notice);
        } else if (res.outcome === 'BLOCKED') {
          setToastMsg(res.reason || 'Message blocked by SafeConnect AI and reported to Administrators.');
        } else if (res.outcome === 'PENDING_REVIEW') {
          setToastMsg(res.reason || 'Message held for SafeConnect moderator review before delivery.');
        }
        loadConversations().catch(() => null);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setProfileBlocked(true);
        setRestrictionNotice(err.message);
        setConnectionStatus('BLOCKED');
        setBlockedBy('SYSTEM');
        setInputText('');
      }
      setToastMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleReport = async (messageId?: string) => {
    if (!activeConvId) return;
    try {
      await safeConnectApi.reportConversation(
        activeConvId,
        messageId
          ? 'Student reported a specific message for SafeConnect review.'
          : 'Student reported user behavior.',
        messageId
      );
      setToastMsg('Report submitted privately to authorized SafeConnect moderators.');
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  const handleBlockToggle = async () => {
    if (!activeConvId) return;
    try {
      if (connectionStatus === 'BLOCKED') {
        await safeConnectApi.unblockUser(activeConvId);
        setConnectionStatus('ACCEPTED');
        setBlockedBy(null);
        setToastMsg('User unblocked. Messaging restored.');
      } else {
        const res = await safeConnectApi.blockUser(activeConvId);
        setConnectionStatus('BLOCKED');
        setBlockedBy(res.blockedBy || currentUserId);
        setToastMsg('User blocked. They can no longer message you.');
      }
      loadConversations().catch(() => null);
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Could not update block status.');
    }
  };

  const handleRetryModeration = async (messageId: string) => {
    if (retryingId) return;
    setRetryingId(messageId);
    setToastMsg(null);
    try {
      const res = await safeConnectApi.retryMessageModeration(messageId);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.message : m)));
      if (res.serviceUnavailable) {
        setToastMsg('Moderation service is still unavailable. Message remains safely held.');
      } else if (res.outcome === 'SAFE') {
        setToastMsg('Moderation verified safe — message delivered to recipient.');
      } else {
        setToastMsg(res.reason || 'Message updated after moderation check.');
      }
      loadConversations().catch(() => null);
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Retry moderation failed.');
    } finally {
      setRetryingId(null);
    }
  };

  const handleAppeal = async (messageId: string) => {
    try {
      await safeConnectApi.appealMessage(
        messageId,
        'Requesting human moderator review of this message.'
      );
      setAppealedIds((prev) => new Set(prev).add(messageId));
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, appealStatus: 'APPEALED' } : m))
      );
      setToastMsg('Appeal submitted to authorized SafeConnect moderators.');
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to submit appeal.');
    }
  };

  return (
    <StudentShell
      headerRight={
        <div className="flex items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container border border-outline-variant font-mono text-label-sm text-cyan">
            <span className="material-symbols-outlined text-[14px]">verified_user</span>
            <span>
              {moderationHealth && !moderationHealth.available
                ? 'SafeConnect Fail-Closed (AI Offline)'
                : 'SafeConnect mDeBERTa Active'}
            </span>
          </span>
          {user?.role === 'ADMIN' && (
            <Link
              to="/admin/moderation"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-sm"
            >
              <span className="material-symbols-outlined text-[16px]">admin_panel_settings</span>
              <span>Moderation Queue</span>
            </Link>
          )}
        </div>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-display-md-mobile md:text-headline-lg text-on-surface">
              SafeConnect Inbox
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Moderated private messaging for accepted connections, skill exchanges, and mentorships.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm hover:border-cyan disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <Link
              to="/connections"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
            >
              <span className="material-symbols-outlined text-[16px]">group</span>
              <span>Connections</span>
            </Link>
          </div>
        </div>

        {toastMsg && (
          <div
            className="rounded-lg bg-surface-container border border-cyan px-4 py-3 flex items-center justify-between gap-3"
            role="status"
          >
            <span className="font-body text-body-md text-on-surface">{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              aria-label="Dismiss"
              className="text-on-surface-variant hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Sidebar: Conversations & Quick-Start Eligible Peers */}
          <section
            aria-label="Conversations"
            className="lg:col-span-4 bg-surface-container border border-outline-variant rounded-xl p-4 flex flex-col gap-4"
          >
            <div className="relative flex items-center">
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 pointer-events-none">
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations or peers..."
                className="w-full rounded bg-surface-container-low border border-outline-variant pl-9 pr-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus-visible:ring-2 focus-visible:ring-cyan focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-2">
              {loadingConvs && conversations.length === 0 ? (
                <div className="p-4 rounded-lg bg-surface border border-outline-variant text-body-sm text-on-surface-variant text-center">
                  Loading conversations...
                </div>
              ) : filteredConversations.length === 0 &&
                filteredQuickPeers.length === 0 &&
                discoverMembers.length === 0 ? (
                <div className="p-5 rounded-lg bg-surface border border-outline-variant text-center flex flex-col items-center gap-2">
                  <span className="material-symbols-outlined text-cyan text-[26px]">chat</span>
                  <p className="font-headline text-title-md text-on-surface">
                    No conversations yet
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Private messaging unlocks after accepting a connection or mentorship request.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      to="/connections"
                      className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                    >
                      Connections
                    </Link>
                    <Link
                      to="/mentorship"
                      className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                    >
                      Mentorship
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {filteredConversations.map((conv) => {
                    const isActive = conv.id === activeConvId;
                    const peerName = conv.peer?.fullName || 'Peer';
                    return (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => {
                          setActiveConvId(conv.id);
                          setSearchParams({ conversationId: conv.id });
                        }}
                        className={`w-full text-left p-3 rounded-lg border flex items-center gap-3 transition-colors ${
                          isActive
                            ? 'bg-primary-container/60 border-electric-violet/70'
                            : 'bg-surface border-outline-variant hover:border-electric-violet'
                        }`}
                      >
                        <div className="relative shrink-0 w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline text-label-md">
                          {getInitials(peerName)}
                          <span
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-surface ${
                              conv.connectionStatus === 'BLOCKED' ? 'bg-error' : 'bg-cyan'
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-headline text-title-md text-on-surface truncate">
                              {peerName}
                            </span>
                            {conv.connectionStatus === 'BLOCKED' && (
                              <span className="font-mono text-[10px] text-error">Blocked</span>
                            )}
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant truncate">
                            {conv.lastMessage || 'Start conversation'}
                          </p>
                        </div>
                      </button>
                    );
                  })}

                  {filteredQuickPeers.length > 0 && (
                    <div className="pt-3 mt-1 border-t border-outline-variant flex flex-col gap-2">
                      <span className="font-label text-label-sm text-cyan uppercase tracking-wider px-1">
                        Start New Chat ({filteredQuickPeers.length})
                      </span>
                      {filteredQuickPeers.map((peer) => (
                        <button
                          key={peer.id}
                          type="button"
                          disabled={startingConvPeerId === peer.id}
                          onClick={() => handleStartConversation(peer.id)}
                          className="w-full text-left p-2.5 rounded-lg border border-outline-variant bg-surface-container-low hover:border-cyan flex items-center justify-between gap-2 transition-colors disabled:opacity-60"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-headline text-label-sm shrink-0">
                              {getInitials(peer.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-label text-label-md text-on-surface truncate">
                                {peer.name}
                              </p>
                              <p className="font-body text-body-sm text-on-surface-variant truncate">
                                {peer.kind} · {peer.subtitle}
                              </p>
                            </div>
                          </div>
                          <span className="material-symbols-outlined text-cyan text-[18px] shrink-0">
                            {startingConvPeerId === peer.id ? 'progress_activity' : 'add_comment'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {discoverMembers.length > 0 && (
                    <div className="pt-3 mt-1 border-t border-outline-variant flex flex-col gap-2">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-1">
                        Connect With Members ({discoverMembers.length})
                      </span>
                      {discoverMembers.map((member) => (
                        <div
                          key={member.id}
                          className="p-2.5 rounded-lg border border-outline-variant bg-surface-container-low flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-headline text-label-sm shrink-0">
                              {getInitials(member.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-label text-label-md text-on-surface truncate">
                                {member.name}
                              </p>
                              <p className="font-body text-body-sm text-on-surface-variant truncate">
                                {member.isMentor ? 'Mentor · ' : ''}
                                {member.subtitle}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={member.pendingSent || connectingPeerId === member.id}
                            onClick={() => handleQuickConnect(member.id, member.name)}
                            className="shrink-0 px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm disabled:opacity-50"
                          >
                            {member.pendingSent
                              ? 'Pending'
                              : connectingPeerId === member.id
                              ? 'Sending...'
                              : 'Connect'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* Main Chat Area */}
          <section
            aria-label="Active Conversation"
            className="lg:col-span-8 bg-surface-container border border-outline-variant rounded-xl flex flex-col justify-between overflow-hidden min-h-[480px]"
          >
            {!activeConvId || !activeConv ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-3">
                <span className="material-symbols-outlined text-cyan text-[36px]">verified_user</span>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Select an Authorized Conversation
                </h2>
                <p className="font-body text-body-md text-on-surface-variant max-w-md">
                  Choose a conversation or connected peer on the left, or accept a connection/mentorship request to message under SafeConnect AI protection.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/connections"
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
                  >
                    Manage Connections
                  </Link>
                  <Link
                    to="/mentorship"
                    className="px-4 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
                  >
                    View Mentorships
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Chat Header with SafeConnect Shield + Report & Block */}
                <div className="p-4 border-b border-outline-variant bg-surface/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-primary-container border border-cyan/60 text-on-primary-container flex items-center justify-center font-headline text-title-md">
                      {getInitials(activeConv.peer?.fullName)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-headline text-title-lg text-on-surface">
                          {activeConv.peer?.fullName || 'Conversation'}
                        </h2>
                        <span
                          title="SafeConnect AI Active"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container-high border border-cyan/40 font-mono text-[11px] text-cyan"
                        >
                          <span className="material-symbols-outlined text-[13px]">shield</span>
                          SafeConnect
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border font-label text-label-sm ${
                            connectionStatus === 'BLOCKED'
                              ? 'bg-error-container border-error/60 text-on-error-container'
                              : 'bg-secondary-container border-cyan/60 text-on-secondary-container'
                          }`}
                        >
                          {connectionStatus === 'BLOCKED' ? 'Blocked' : 'Connected'}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {activeConv.peer
                          ? `${activeConv.peer.college} · ${activeConv.peer.department}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReport()}
                      className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-error-container hover:border-error font-label text-label-sm transition-colors"
                    >
                      Report User
                    </button>
                    <button
                      type="button"
                      onClick={handleBlockToggle}
                      disabled={connectionStatus === 'BLOCKED' && blockedBy !== currentUserId}
                      className="px-3 py-1.5 rounded bg-error-container border border-error/60 text-on-error-container font-label text-label-sm transition-colors disabled:opacity-50"
                    >
                      {connectionStatus === 'BLOCKED' ? 'Unblock User' : 'Block User'}
                    </button>
                  </div>
                </div>

                {profileBlocked && (
                  <div
                    role="alert"
                    className="mx-4 mt-4 rounded-lg bg-error-container border border-error p-4 flex items-start gap-3 text-on-error-container"
                  >
                    <span className="material-symbols-outlined text-error text-[20px] mt-0.5">
                      gpp_bad
                    </span>
                    <div className="flex-1">
                      <div className="font-headline text-title-md">
                        User Blocked &amp; Reported to Admin
                      </div>
                      <p className="font-body text-body-sm mt-0.5">
                        {restrictionNotice ||
                          'SafeConnect AI detected violent or severe abusive content. The sender has been blocked from messaging in this conversation and the incident was reported to SafeConnect Administrators for review.'}
                      </p>
                      {user?.role === 'ADMIN' && (
                        <Link
                          to="/admin/moderation"
                          className="inline-flex items-center gap-1 mt-2 text-label-sm font-label underline text-on-error-container"
                        >
                          Open Admin Moderation Queue
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                {!profileBlocked && connectionStatus === 'BLOCKED' && (
                  <div
                    role="status"
                    className="mx-4 mt-4 rounded-lg bg-error-container/60 border border-error/60 px-4 py-3 text-body-sm text-on-error-container"
                  >
                    {blockedBy === currentUserId
                      ? 'You blocked this user. Click "Unblock User" above if you want to restore messaging.'
                      : 'Messaging is disabled because the other participant or SafeConnect policy blocked this thread.'}
                  </div>
                )}

                {/* Message History */}
                <div className="flex-1 p-5 flex flex-col gap-4 max-h-[480px] overflow-y-auto">
                  {messages.length === 0 ? (
                    <div className="my-auto text-center text-body-sm text-on-surface-variant">
                      No messages yet. Say hello to start collaborating safely!
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderId === currentUserId;
                      const isHeldOrBlocked =
                        msg.moderationStatus === 'BLOCKED' ||
                        msg.moderationStatus === 'PENDING_REVIEW';
                      const isAppealed =
                        appealedIds.has(msg.id) || msg.appealStatus === 'APPEALED';
                      const isAppealRejected = msg.appealStatus === 'CONFIRMED_BLOCK';

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col gap-1 max-w-xl ${
                            isMine ? 'items-end ml-auto' : 'items-start'
                          }`}
                        >
                          <div
                            className={`p-3.5 rounded-xl border flex flex-col gap-2 ${
                              isHeldOrBlocked
                                ? 'bg-error-container/30 border-error/60 rounded-tr-sm'
                                : isMine
                                ? 'bg-primary-container border-electric-violet/60 rounded-tr-sm text-on-primary-container'
                                : 'bg-surface border-outline-variant rounded-tl-sm text-on-surface'
                            }`}
                          >
                            {isHeldOrBlocked && (
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span
                                  data-testid="moderation-status-badge"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container border border-warning/60 font-mono text-[11px] text-warning"
                                >
                                  <span className="material-symbols-outlined text-[13px]">
                                    gpp_maybe
                                  </span>
                                  {msg.moderationCategory === 'MODERATION_UNAVAILABLE'
                                    ? 'Moderation Unavailable — Safely Held'
                                    : msg.moderationStatus === 'BLOCKED'
                                      ? `Blocked (${msg.moderationCategory ?? 'POLICY'}) — Not Delivered`
                                      : `Held for Review (${msg.moderationCategory ?? 'REVIEW'}) — Not Delivered`}
                                </span>
                                {typeof msg.moderationConfidence === 'number' && (
                                  <span className="font-mono text-[10px] text-on-surface-variant">
                                    conf {Math.round(msg.moderationConfidence * 100)}%
                                  </span>
                                )}
                              </div>
                            )}

                            {!isHeldOrBlocked &&
                              msg.moderationCategory === 'EDUCATIONAL_OR_REPORTING_CONTEXT' && (
                                <div className="flex items-center gap-1 font-mono text-[10px] text-cyan">
                                  <span className="material-symbols-outlined text-[12px]">
                                    school
                                  </span>
                                  <span>Educational / Reporting Context Verified · Safe</span>
                                </div>
                              )}

                            {msg.content && (
                              <p className="font-body text-body-md break-words">
                                {renderContentWithSafeLinks(msg.content, msg.linkScans)}
                              </p>
                            )}

                            {msg.attachment && (
                              <div
                                className={`p-2.5 rounded-lg border flex items-center justify-between gap-3 ${
                                  msg.attachment.scanStatus === 'QUARANTINED'
                                    ? 'bg-error-container/50 border-error/60'
                                    : 'bg-surface-container-low border-outline-variant'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="material-symbols-outlined text-[20px] text-cyan">
                                    {msg.attachment.scanStatus === 'QUARANTINED'
                                      ? 'bug_report'
                                      : 'description'}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-label text-label-md text-on-surface truncate">
                                      {msg.attachment.name}
                                    </p>
                                    <p className="font-mono text-label-sm text-on-surface-variant">
                                      {Math.max(1, Math.round(msg.attachment.sizeBytes / 1024))} KB ·{' '}
                                      {msg.attachment.scanStatus === 'QUARANTINED'
                                        ? 'Quarantined'
                                        : 'Scanned Clean'}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}

                            {isHeldOrBlocked && msg.moderationReason && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-outline-variant/50">
                                <span className="font-body text-body-sm text-on-surface-variant">
                                  {msg.moderationReason}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  {msg.moderationCategory === 'MODERATION_UNAVAILABLE' && (
                                    <button
                                      type="button"
                                      disabled={retryingId === msg.id}
                                      onClick={() => handleRetryModeration(msg.id)}
                                      className="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm disabled:opacity-50"
                                    >
                                      {retryingId === msg.id ? 'Retrying...' : 'Retry Moderation'}
                                    </button>
                                  )}
                                  {isAppealRejected ? (
                                    <span className="font-mono text-label-sm text-error">
                                      Confirmed Blocked
                                    </span>
                                  ) : isAppealed ? (
                                    <span className="font-mono text-label-sm text-cyan">
                                      Appeal Pending
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleAppeal(msg.id)}
                                      className="px-2.5 py-1 rounded bg-surface-container border border-outline-variant hover:border-cyan font-label text-label-sm text-cyan"
                                    >
                                      {msg.moderationCategory === 'MODERATION_UNAVAILABLE'
                                        ? 'Request Support'
                                        : 'Appeal'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-3 px-1">
                            <span className="font-mono text-label-sm text-on-surface-variant">
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {!isMine && (
                              <button
                                type="button"
                                onClick={() => handleReport(msg.id)}
                                className="font-label text-label-sm text-on-surface-variant hover:text-on-error-container"
                              >
                                Report Message
                              </button>
                            )}
                            {isMine && msg.delivered && (
                              <span
                                className="material-symbols-outlined text-cyan text-[15px]"
                                title="Delivered"
                              >
                                done_all
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* WARNING Prompt (Sender must edit or confirm) */}
                {warningPrompt && (
                  <div className="mx-4 mb-3 p-4 rounded-lg bg-warning/10 border border-warning flex flex-col gap-2.5">
                    <div className="flex items-center gap-2 text-warning font-label text-label-md">
                      <span className="material-symbols-outlined text-[18px]">warning</span>
                      SafeConnect Policy Check
                    </div>
                    <p className="font-body text-body-sm text-on-surface">{warningPrompt.reason}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setWarningPrompt(null)}
                        className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm"
                      >
                        Edit Message
                      </button>
                      <button
                        type="button"
                        onClick={() => submitMessage(true)}
                        className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                      >
                        Confirm &amp; Send Anyway
                      </button>
                    </div>
                  </div>
                )}

                {/* Pending Attachment Pill */}
                {pendingAttachment && (
                  <div className="mx-4 mb-2 px-3 py-2 rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-cyan truncate">
                      Attached: {pendingAttachment.name} (
                      {Math.max(1, Math.round(pendingAttachment.sizeBytes / 1024))} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingAttachment(null)}
                      className="text-on-surface-variant hover:text-on-surface"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  </div>
                )}

                {/* Composer */}
                <div className="border-t border-outline-variant bg-surface/80">
                  <div className="px-4 pt-2 flex items-center gap-1.5 text-[11px] font-mono text-on-surface-variant">
                    <span className="material-symbols-outlined text-[14px] text-cyan">verified_user</span>
                    <span>
                      SafeConnect AI active: violence, unwanted abusive language, and unsafe links are blocked and automatically reported to Admin.
                    </span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitMessage(false);
                    }}
                    className="p-4 pt-2 flex items-center gap-2.5"
                  >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={handleFileSelected}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={connectionStatus === 'BLOCKED'}
                    aria-label="Share file"
                    className="w-10 h-10 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-cyan flex items-center justify-center transition-colors disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[20px]">attach_file</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setInputText((prev) =>
                        prev
                          ? `${prev} https://skillforge.ai/projects/campusgrid-pr42`
                          : 'https://skillforge.ai/projects/campusgrid-pr42'
                      )
                    }
                    disabled={connectionStatus === 'BLOCKED'}
                    aria-label="Share project link"
                    className="w-10 h-10 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-cyan flex items-center justify-center transition-colors disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[20px]">add_link</span>
                  </button>
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    disabled={connectionStatus === 'BLOCKED'}
                    placeholder={
                      connectionStatus === 'BLOCKED'
                        ? 'Messaging disabled for blocked connection'
                        : `Write a message to ${activeConv.peer?.fullName || 'recipient'}...`
                    }
                    className="flex-1 rounded bg-surface-container-low border border-outline-variant px-4 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus-visible:ring-2 focus-visible:ring-cyan focus:outline-none disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={sending || connectionStatus === 'BLOCKED'}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md transition-colors disabled:opacity-50"
                  >
                    <span>{sending ? 'Scanning...' : 'Send'}</span>
                    <span className="material-symbols-outlined text-[18px]">send</span>
                  </button>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </StudentShell>
  );
};
