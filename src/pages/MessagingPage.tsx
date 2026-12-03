import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StudentShell } from '../components/layout/StudentShell';
import { useAuth } from '../context/AuthContext';
import {
  ApiError,
  apiService,
  type ChatMessageItem,
  type ConversationSummary,
} from '../services/api';

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getInitials(name?: string): string {
  if (!name) return 'SF';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MessagingPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialConvId = searchParams.get('conversationId');

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConvId);
  const [activeDetails, setActiveDetails] = useState<{
    id: string;
    relationshipType: string;
    isBlocked: boolean;
    peer: { id: string; name: string; college: string; department: string } | null;
  } | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<
    Array<{ id: string; blockedUserId: string; name: string; reason: string | null }>
  >([]);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [convSearch, setConvSearch] = useState('');

  // Composer
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Safety Modals
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [showBlockedList, setShowBlockedList] = useState(false);

  const [reportTarget, setReportTarget] = useState<{
    reportedUserId?: string;
    conversationId?: string;
    messageId?: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or unwanted contact');
  const [reportDetails, setReportDetails] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3000);
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const [convRes, blockRes] = await Promise.all([
        apiService.messaging.listConversations(),
        apiService.safety.listBlocks(),
      ]);
      setConversations(convRes.conversations);
      setBlockedUsers(blockRes.blocks);
      setSelectedId((prev) => prev || convRes.conversations[0]?.id || null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load conversations.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadThread = useCallback(
    async (convId: string, markRead = true) => {
      setLoadingThread(true);
      try {
        const res = await apiService.messaging.getMessages(convId);
        setActiveDetails(res.conversation);
        setMessages(res.messages);
        if (markRead) {
          await apiService.messaging.markRead(convId).catch(() => null);
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
          );
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to load messages.');
      } finally {
        setLoadingThread(false);
      }
    },
    []
  );

  useEffect(() => {
    document.title = 'SafeConnect Messaging — SkillForge AI';
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) return;
    setSearchParams({ conversationId: selectedId });
    loadThread(selectedId, true);

    // Lightweight REST polling every 5 seconds (ready for WebSockets upgrade later)
    const timer = setInterval(() => {
      loadThread(selectedId, false);
    }, 5000);

    return () => clearInterval(timer);
  }, [selectedId, loadThread, setSearchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const res = await apiService.messaging.sendMessage(selectedId, draft.trim());
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
      await loadConversations();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmBlock = async () => {
    const peerId = activeDetails?.peer?.id;
    if (!peerId) return;
    try {
      await apiService.safety.blockUser(peerId, blockReason.trim() || undefined);
      setShowBlockConfirm(false);
      setBlockReason('');
      await loadConversations();
      if (selectedId) await loadThread(selectedId, false);
      showToast('User blocked. They can no longer send you messages.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to block user.');
    }
  };

  const handleUnblock = async (blockedUserId: string) => {
    try {
      await apiService.safety.unblockUser(blockedUserId);
      await loadConversations();
      if (selectedId) await loadThread(selectedId, false);
      showToast('User unblocked.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to unblock user.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await apiService.safety.submitReport({
        reportedUserId: reportTarget.reportedUserId,
        conversationId: reportTarget.conversationId,
        messageId: reportTarget.messageId,
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      setReportTarget(null);
      setReportDetails('');
      showToast('Report submitted privately for safety moderation.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to submit report.');
    }
  };

  const filteredConvs = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.peer?.name ?? ''} ${c.peer?.college ?? ''} ${c.lastMessage?.body ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [conversations, convSearch]);

  return (
    <StudentShell
      headerRight={
        <button
          type="button"
          onClick={() => setShowBlockedList((prev) => !prev)}
          className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface font-label text-label-sm"
        >
          Blocked ({blockedUsers.length})
        </button>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="font-headline text-headline-md text-on-surface">
              SafeConnect Messaging
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container border border-outline-variant font-mono text-label-sm text-cyan inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">verified_user</span>
              <span>Accepted Relationships Only</span>
            </span>
          </div>
          <Link
            to="/connections"
            className="font-label text-label-sm text-cyan hover:underline"
          >
            Manage Connections →
          </Link>
        </div>

        {showBlockedList && (
          <section className="p-4 rounded-xl bg-surface-container border border-outline-variant flex flex-col gap-2">
            <h2 className="font-headline text-title-md text-on-surface">Blocked Users</h2>
            {blockedUsers.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                You have not blocked any users.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {blockedUsers.map((b) => (
                  <div
                    key={b.id}
                    className="px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant flex items-center gap-3"
                  >
                    <span className="font-label text-label-sm text-on-surface">{b.name}</span>
                    <button
                      type="button"
                      onClick={() => handleUnblock(b.blockedUserId)}
                      className="font-label text-label-sm text-cyan hover:underline"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {error && (
          <div className="p-4 rounded-lg bg-error-container border border-error/50 text-on-error-container text-body-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-h-[540px]">
          {/* Left: Conversations List */}
          <section className="lg:col-span-4 bg-surface-container border border-outline-variant rounded-xl p-4 flex flex-col gap-4">
            <div className="relative flex items-center">
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 pointer-events-none">
                search
              </span>
              <input
                type="search"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded bg-surface-container-low border border-outline-variant pl-9 pr-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
              />
            </div>

            {loadingList ? (
              <div className="p-6 text-center text-on-surface-variant font-label text-label-sm">
                Loading conversations...
              </div>
            ) : filteredConvs.length === 0 ? (
              <div className="p-6 rounded-lg bg-surface border border-outline-variant text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-cyan text-[28px]">chat</span>
                <p className="font-headline text-title-md text-on-surface">
                  No active conversations
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Messaging unlocks after accepting a connection or mentorship request.
                </p>
                <Link
                  to="/connections"
                  className="mt-1 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                >
                  Open Connections
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredConvs.map((conv) => {
                  const active = conv.id === selectedId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedId(conv.id)}
                      className={
                        active
                          ? 'w-full text-left p-3 rounded-lg bg-primary-container/60 border border-electric-violet/70 flex items-center gap-3'
                          : 'w-full text-left p-3 rounded-lg bg-surface border border-outline-variant hover:border-electric-violet flex items-center gap-3 transition-colors'
                      }
                    >
                      <div className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline text-label-md shrink-0">
                        {getInitials(conv.peer?.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-headline text-title-md text-on-surface truncate">
                            {conv.peer?.name ?? 'Conversation'}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            {formatTime(conv.lastMessageAt)}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant truncate">
                          {conv.isBlocked
                            ? 'Blocked'
                            : conv.lastMessage?.body ?? 'Start the conversation'}
                        </p>
                      </div>
                      {conv.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-secondary text-on-secondary font-label text-label-sm tabular-nums">
                          {conv.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: Chat Thread */}
          <section className="lg:col-span-8 bg-surface-container border border-outline-variant rounded-xl flex flex-col justify-between overflow-hidden">
            {!selectedId || !activeDetails ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-3">
                <span className="material-symbols-outlined text-cyan text-[36px]">
                  forum
                </span>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Select a Conversation
                </h2>
                <p className="font-body text-body-md text-on-surface-variant max-w-md">
                  Choose a connected peer or mentor on the left to exchange safe text messages.
                </p>
              </div>
            ) : (
              <>
                <div className="p-4 border-b border-outline-variant bg-surface/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-headline text-label-lg">
                      {getInitials(activeDetails.peer?.name)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-headline text-title-lg text-on-surface">
                          {activeDetails.peer?.name ?? 'Participant'}
                        </h2>
                        <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-[11px]">
                          {activeDetails.relationshipType}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {activeDetails.peer?.college} · {activeDetails.peer?.department}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setReportTarget({
                          reportedUserId: activeDetails.peer?.id,
                          conversationId: activeDetails.id,
                          label: `Report ${activeDetails.peer?.name ?? 'Conversation'}`,
                        })
                      }
                      className="px-3 py-1.5 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-error font-label text-label-sm"
                    >
                      Report
                    </button>
                    {activeDetails.peer && !activeDetails.isBlocked && (
                      <button
                        type="button"
                        onClick={() => setShowBlockConfirm(true)}
                        className="px-3 py-1.5 rounded bg-error-container border border-error/60 text-on-error-container font-label text-label-sm"
                      >
                        Block User
                      </button>
                    )}
                    {activeDetails.peer && activeDetails.isBlocked && (
                      <button
                        type="button"
                        onClick={() => handleUnblock(activeDetails.peer!.id)}
                        className="px-3 py-1.5 rounded bg-surface-container-high border border-cyan text-cyan font-label text-label-sm"
                      >
                        Unblock User
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 p-5 flex flex-col gap-3 max-h-[420px] overflow-y-auto">
                  {loadingThread && messages.length === 0 ? (
                    <p className="text-center text-on-surface-variant font-label text-label-sm">
                      Loading messages...
                    </p>
                  ) : messages.length === 0 ? (
                    <div className="my-auto text-center text-body-sm text-on-surface-variant">
                      No messages yet. Say hello to start collaborating!
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderId === user?.id;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col gap-1 max-w-xl ${
                            isMine ? 'items-end ml-auto' : 'items-start'
                          }`}
                        >
                          <div
                            className={
                              isMine
                                ? 'p-3.5 rounded-xl rounded-tr-sm bg-primary-container border border-electric-violet/60'
                                : 'p-3.5 rounded-xl rounded-tl-sm bg-surface border border-outline-variant'
                            }
                          >
                            <p className="font-body text-body-md text-on-surface whitespace-pre-wrap break-words">
                              {msg.body}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 px-1">
                            <span className="font-mono text-[11px] text-on-surface-variant">
                              {formatTime(msg.createdAt)}
                            </span>
                            {!isMine && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReportTarget({
                                    reportedUserId: msg.senderId,
                                    conversationId: activeDetails.id,
                                    messageId: msg.id,
                                    label: 'Report Message',
                                  })
                                }
                                className="font-label text-[11px] text-on-surface-variant hover:text-error"
                              >
                                Report Message
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {/* Composer */}
                {activeDetails.isBlocked ? (
                  <div className="p-4 border-t border-outline-variant bg-error-container/30 text-center font-body text-body-sm text-on-error-container">
                    Messaging is disabled because a user block is active in this conversation.
                  </div>
                ) : (
                  <form
                    onSubmit={handleSend}
                    className="p-4 border-t border-outline-variant bg-surface/80 flex items-center gap-2.5"
                  >
                    <input
                      type="text"
                      maxLength={2000}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={`Write a message to ${activeDetails.peer?.name ?? 'peer'}...`}
                      className="flex-1 rounded bg-surface-container-low border border-outline-variant px-4 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md disabled:opacity-50"
                    >
                      <span>{sending ? 'Sending...' : 'Send'}</span>
                      <span className="material-symbols-outlined text-[18px]">send</span>
                    </button>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {/* Block Confirmation Modal */}
      {showBlockConfirm && activeDetails?.peer && (
        <div
          onClick={() => setShowBlockConfirm(false)}
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-surface-container border border-error/50 rounded-xl p-6 flex flex-col gap-4"
          >
            <h2 className="font-headline text-headline-md text-on-surface">
              Block {activeDetails.peer.name}?
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Blocking prevents new messages between you and excludes this user from your matches and connection requests.
            </p>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Optional reason..."
              className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBlockConfirm(false)}
                className="px-3.5 py-2 rounded bg-surface-container-low border border-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBlock}
                className="px-4 py-2 rounded bg-error text-on-error font-label text-label-sm"
              >
                Confirm Block
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div
          onClick={() => setReportTarget(null)}
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitReport}
            className="w-full max-w-md bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">
                {reportTarget.label}
              </h2>
              <button type="button" onClick={() => setReportTarget(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">Reason</span>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              >
                <option>Harassment or unwanted contact</option>
                <option>Spam or commercial solicitation</option>
                <option>Inappropriate content or threats</option>
                <option>Impersonation or academic dishonesty</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface">
                Additional Details (optional)
              </span>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Provide context for moderators..."
                className="rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
              />
            </label>
            <button
              type="submit"
              className="w-full px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-md"
            >
              Submit Safety Report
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
