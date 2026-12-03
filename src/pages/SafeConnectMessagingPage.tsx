import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import {
  ChatMessage,
  ConversationSummary,
  LinkScan,
  safeConnectApi,
} from '../services/safeConnectApi';

const AVATARS: Record<string, string> = {
  aarav:
    'https://lh3.googleusercontent.com/aida/ALJJyrAcrgOnWVpWGinx9Lj3-LB5j8zTUf8rPHtvDJzMdWxbfzYMjUxZulBgef0-CBQEx_C_sOhbaE4QYWeDDQUCGMbDMsrkEhneG3Dn4J9UTo_9A27DpmfNCw7wNnt01c6KDeWYeAn8UbjDW_XvO_2sVPxM_xu-BuJ1rSMyzMdPsPPAlKUR09kBwhUCuifxnqaTOR1j_kLM8cgq_hsU_agYz6Yxe3l0TdfhZaP--Zs03DAIINCJaRns',
  priya:
    'https://lh3.googleusercontent.com/aida/ALJJyrALJK1Htlf6lex2RVi6Y5hrLHA9kPS0ui_MqY4zLeB3c8odeC57KA2xqZuiYDRuHicTrkSv0bUGWImT6c5NBD4gs8FTNcty-aAVCMoKdKARHHUYh5Qcqn3Vnee9BkCpFOFGy9ui2w_YFxw3Gj1goT5zKkuoXaBnJlTAPRYfR8VwB9A5ew2T0qKuHHch1_DcTy84KgbB0rkUntCRqPYfW2BxKDJhETuWoK1IqJxh9jzinswgTJHA',
  lucas:
    'https://lh3.googleusercontent.com/aida/ALJJyrBWVuCv27M-jbex67dfjHEBQSn_1pS8k0702X-v_UE06tLxRcLr6WV5--idYqoYNZ5Dt8ep2sg-Dv443_rJO9wwIuuwT5u3lEylP0l6u7BsDMwMHRJb0ZhmRY00HPMQK8vARJrna4Cu33oUcW4T1q_PSbAf05wVTwv9EjSKEsmKMoRENIHvYTvGwnh_BVqma0jYtCu8rpl0Eiqw_ePEMvUbDv3DbWO8UmgYrC9-Y_hc_eN4Fckf',
};

const DEFAULT_AVATAR = AVATARS.aarav;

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
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedConvId = searchParams.get('conversationId') || '';

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [currentUserName, setCurrentUserName] = useState<string>('Student');
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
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
  const [profileBlocked, setProfileBlocked] = useState(false);
  const [warningPrompt, setWarningPrompt] = useState<{ reason: string; draftText: string } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [appealedIds, setAppealedIds] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const data = await safeConnectApi.getConversations();
      setCurrentUserId(data.user.id);
      setCurrentUserName(data.user.fullName);
      setConversations(data.conversations);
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

  const loadMessages = useCallback(async (convId: string) => {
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
  }, []);

  useEffect(() => {
    document.title = 'SafeConnect Messaging — SkillForge AI';
    loadConversations().catch((e) => setToastMsg(e.message));
  }, [loadConversations]);

  useEffect(() => {
    if (activeConvId) {
      loadMessages(activeConvId).catch((e) => setToastMsg(e.message));
      setWarningPrompt(null);
    } else {
      setMessages([]);
    }
  }, [activeConvId, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => !q || (c.peer?.fullName || '').toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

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
        if (res.profileBlocked) {
          setProfileBlocked(true);
          setConnectionStatus('BLOCKED');
          setToastMsg(
            res.reason ||
              'Violence or abusive language detected. Your profile has been blocked and reported to SafeConnect Administrators.'
          );
        } else if (res.outcome === 'BLOCKED') {
          setToastMsg('Message blocked by SafeConnect and logged for moderation.');
        } else if (res.outcome === 'PENDING_REVIEW') {
          setToastMsg('Message held for SafeConnect moderator review before delivery.');
        }
      }
    } catch (err) {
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
        messageId ? 'Student reported a specific message for SafeConnect review.' : 'Student reported user behavior.',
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
        await safeConnectApi.blockUser(activeConvId);
        setConnectionStatus('BLOCKED');
        setBlockedBy(currentUserId);
        setToastMsg('User blocked. They can no longer message you.');
      }
      loadConversations();
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Could not update block status.');
    }
  };

  const handleAppeal = async (messageId: string) => {
    try {
      await safeConnectApi.appealMessage(messageId, 'Requesting human moderator review of this message.');
      setAppealedIds((prev) => new Set(prev).add(messageId));
      setToastMsg('Appeal submitted to authorized SafeConnect moderators.');
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to submit appeal.');
    }
  };

  return (
    <div className="bg-background text-on-background font-body antialiased min-h-screen relative">
      <NeuralBackground />
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 lg:hidden"
        />
      )}

      <div className="relative z-10 min-h-screen flex">
        {/* Left Student Sidebar (Preserved Stitch Structure) */}
        <aside
          className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[260px] shrink-0 bg-surface border-r border-outline-variant flex flex-col justify-between transition-transform duration-surface-enter ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <div className="p-5 flex flex-col gap-6 overflow-y-auto">
            <div className="flex items-center justify-between">
              <Link to="/" className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-primary-container border border-electric-violet/50 flex items-center justify-center">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M12 2L20 7V17L12 22L4 17V7L12 2Z" stroke="#27D8E8" strokeWidth="1.8" />
                    <circle cx="12" cy="12" r="3" fill="#815BFF" />
                  </svg>
                </div>
                <span className="font-headline text-title-md text-on-surface">SkillForge AI</span>
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="lg:hidden text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <nav aria-label="Student Navigation" className="flex flex-col gap-1">
              <Link
                to="/student/dashboard"
                className="flex items-center gap-3 px-3 py-2.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">dashboard</span>
                <span>Dashboard</span>
              </Link>
              <Link
                to="/ai-matching"
                className="flex items-center gap-3 px-3 py-2.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
                <span>AI Skill Matching</span>
              </Link>
              <Link
                to="/connections"
                className="flex items-center gap-3 px-3 py-2.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">group</span>
                <span>Connections</span>
              </Link>
              <Link
                to="/messaging"
                className="flex items-center gap-3 px-3 py-2.5 rounded bg-primary-container/80 border border-electric-violet/50 text-on-primary-container font-label text-label-md"
              >
                <span className="material-symbols-outlined text-[18px] text-cyan">chat</span>
                <span>SafeConnect Inbox</span>
              </Link>
              <Link
                to="/teamforge"
                className="flex items-center gap-3 px-3 py-2.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">workspaces</span>
                <span>TeamForge</span>
              </Link>
              <Link
                to="/proof-of-work"
                className="flex items-center gap-3 px-3 py-2.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">verified</span>
                <span>Proof of Work</span>
              </Link>
            </nav>
          </div>

          <div className="p-4 border-t border-outline-variant">
            <div className="bg-surface-container rounded-md p-3 border border-outline-variant flex items-center justify-between gap-2">
              <div>
                <p className="font-label text-label-sm text-on-surface">SafeConnect</p>
                <p className="font-mono text-label-sm text-cyan">Active · Moderated Pipeline</p>
              </div>
              <span className="material-symbols-outlined text-cyan text-[18px]">shield</span>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Navigation Bar */}
          <header className="sticky top-0 z-30 h-16 bg-surface/90 backdrop-blur-md border-b border-outline-variant px-gutter-md md:px-gutter-lg flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container border border-outline-variant text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">menu</span>
              </button>
              <span className="font-headline text-title-md text-on-surface">Messages</span>
              <span className="px-2.5 py-0.5 rounded-full bg-surface-container border border-outline-variant font-mono text-label-sm text-on-surface-variant inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-cyan text-[14px]">verified_user</span>
                <span>Protected by SafeConnect</span>
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/admin/moderation"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-[16px]">admin_panel_settings</span>
                <span>Moderation Queue</span>
              </Link>
              <Link
                to="/student/profile"
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded bg-surface-container border border-outline-variant"
              >
                <span className="w-7 h-7 rounded-full bg-primary-container flex items-center justify-center font-label text-label-sm text-cyan">
                  {currentUserName.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden sm:inline font-label text-label-md text-on-surface">{currentUserName}</span>
              </Link>
            </div>
          </header>

          {/* Messaging Shell */}
          <main className="flex-1 p-gutter-md md:p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-4">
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
              {/* Left Sidebar: Connected Conversations */}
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
                    placeholder="Search conversations..."
                    className="w-full rounded bg-surface-container-low border border-outline-variant pl-9 pr-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus-visible:ring-2 focus-visible:ring-cyan focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  {loadingConvs && conversations.length === 0 ? (
                    <div className="p-4 rounded-lg bg-surface border border-outline-variant text-body-sm text-on-surface-variant text-center">
                      Loading conversations...
                    </div>
                  ) : filteredConversations.length === 0 ? (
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
                    filteredConversations.map((conv) => {
                      const isActive = conv.id === activeConvId;
                      const avatar = AVATARS[conv.id] || DEFAULT_AVATAR;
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
                          <div className="relative shrink-0">
                            <img
                              src={avatar}
                              alt={conv.peer?.fullName || 'Peer'}
                              className="w-11 h-11 rounded-full object-cover"
                            />
                            <span
                              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-surface ${
                                conv.connectionStatus === 'BLOCKED' ? 'bg-error' : 'bg-cyan'
                              }`}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-headline text-title-md text-on-surface truncate">
                                {conv.peer?.fullName || conv.id}
                              </span>
                              {conv.connectionStatus === 'BLOCKED' && (
                                <span className="font-mono text-[10px] text-error">Blocked</span>
                              )}
                            </div>
                            <p className="font-body text-body-sm text-on-surface-variant truncate">{conv.lastMessage || 'Start conversation'}</p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Main Chat Area */}
              <section
                aria-label="Active Conversation"
                className="lg:col-span-8 bg-surface-container border border-outline-variant rounded-xl flex flex-col justify-between overflow-hidden min-h-[420px]"
              >
                {!activeConvId || !activeConv ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-3">
                    <span className="material-symbols-outlined text-cyan text-[36px]">verified_user</span>
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Select an Authorized Conversation
                    </h2>
                    <p className="font-body text-body-md text-on-surface-variant max-w-md">
                      Choose a connected peer on the left or accept a connection/mentorship request to start messaging under SafeConnect AI protection.
                    </p>
                    <Link
                      to="/connections"
                      className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
                    >
                      Manage Connections
                    </Link>
                  </div>
                ) : (
                  <>
                {/* Chat Header with SafeConnect Shield + Report & Block */}
                <div className="p-4 border-b border-outline-variant bg-surface/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={AVATARS[activeConvId] || DEFAULT_AVATAR}
                      alt={activeConv?.peer?.fullName || 'Peer'}
                      className="w-11 h-11 rounded-full object-cover border border-cyan/60"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h1 className="font-headline text-title-lg text-on-surface">
                          {activeConv?.peer?.fullName || 'Conversation'}
                        </h1>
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
                        {activeConv?.peer ? `${activeConv.peer.college} · ${activeConv.peer.department}` : ''}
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
                    <span className="material-symbols-outlined text-error text-[20px] mt-0.5">gpp_bad</span>
                    <div>
                      <div className="font-headline text-title-md">Profile Blocked &amp; Reported to Admin</div>
                      <p className="font-body text-body-sm mt-0.5">
                        SafeConnect AI detected violence or abusive language. Your profile has been blocked from
                        messaging and this incident has been reported to SafeConnect Administrators.
                      </p>
                    </div>
                  </div>
                )}

                {/* Message History */}
                <div className="p-5 flex flex-col gap-4 max-h-[480px] overflow-y-auto">
                  {messages.map((msg) => {
                    const isMine = msg.senderId === currentUserId;
                    const isHeldOrBlocked =
                      msg.moderationStatus === 'BLOCKED' || msg.moderationStatus === 'PENDING_REVIEW';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col gap-1 max-w-xl ${isMine ? 'items-end ml-auto' : 'items-start'}`}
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
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container border border-warning/60 font-mono text-[11px] text-warning">
                                <span className="material-symbols-outlined text-[13px]">gpp_maybe</span>
                                {msg.moderationStatus === 'BLOCKED'
                                  ? 'Blocked — Not Delivered'
                                  : 'Pending Moderator Review — Not Delivered'}
                              </span>
                            </div>
                          )}

                          {msg.content && (
                            <p className="font-body text-body-md">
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
                                  {msg.attachment.scanStatus === 'QUARANTINED' ? 'bug_report' : 'description'}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-label text-label-md text-on-surface truncate">
                                    {msg.attachment.name}
                                  </p>
                                  <p className="font-mono text-label-sm text-on-surface-variant">
                                    {Math.max(1, Math.round(msg.attachment.sizeBytes / 1024))} KB ·{' '}
                                    {msg.attachment.scanStatus === 'QUARANTINED' ? 'Quarantined' : 'Scanned Clean'}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}

                          {isHeldOrBlocked && msg.moderationReason && (
                            <div className="flex items-center justify-between gap-3 pt-1 border-t border-outline-variant/50">
                              <span className="font-body text-body-sm text-on-surface-variant">
                                {msg.moderationReason}
                              </span>
                              {!appealedIds.has(msg.id) ? (
                                <button
                                  type="button"
                                  onClick={() => handleAppeal(msg.id)}
                                  className="shrink-0 px-2.5 py-1 rounded bg-surface-container border border-outline-variant hover:border-cyan font-label text-label-sm text-cyan"
                                >
                                  Appeal
                                </button>
                              ) : (
                                <span className="font-mono text-label-sm text-cyan">Appeal Pending</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 px-1">
                          <span className="font-mono text-label-sm text-on-surface-variant">
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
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
                            <span className="material-symbols-outlined text-cyan text-[15px]" title="Delivered">
                              done_all
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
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
                        Confirm & Send Anyway
                      </button>
                    </div>
                  </div>
                )}

                {/* Pending Attachment Pill */}
                {pendingAttachment && (
                  <div className="mx-4 mb-2 px-3 py-2 rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2">
                    <span className="font-mono text-label-sm text-cyan truncate">
                      Attached: {pendingAttachment.name} ({Math.max(1, Math.round(pendingAttachment.sizeBytes / 1024))} KB)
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
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitMessage(false);
                  }}
                  className="p-4 border-t border-outline-variant bg-surface/80 flex items-center gap-2.5"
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
                        prev ? `${prev} https://skillforge.ai/projects/campusgrid-pr42` : 'https://skillforge.ai/projects/campusgrid-pr42'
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
                        : `Write a message to ${activeConv?.peer?.fullName || 'recipient'}...`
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
                  </>
                )}
              </section>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};
