// apps/web/src/components/ChatDock.tsx
"use client";

import { useEffect, useRef, useState } from "react";

type MatchStatus = "active" | "interviewing" | "rejected" | "hired";

type MatchSummary = {
  id: string;
  status: MatchStatus;
  job: { id: string; title: string };
  otherUser: {
    id: string;
    name: string;
  };
  conversationId: string | null;
  lastMessage: {
    id: string;
    body: string;
    createdAt: string;
    senderId: string;
  } | null;
  unreadCount: number;
};

type ChatMessage = {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  readAt: string | null;
};

type MatchesResponse = {
  ok: boolean;
  error?: string;
  matches: MatchSummary[];
  summary: { total: number; totalUnread: number };
};

type MessagesResponse = {
  ok: boolean;
  error?: string;
  conversationId: string;
  matchId: string;
  messages: ChatMessage[];
  nextCursor: string | null;
};

// Turn URLs into clickable links
function renderMessageBody(text: string) {
  const urlPattern = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlPattern);

  return parts.map((part, idx) => {
    const isUrl = part.startsWith("http://") || part.startsWith("https://");

    if (isUrl) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="underline break-all"
        >
          {part}
        </a>
      );
    }

    return <span key={idx}>{part}</span>;
  });
}

export default function ChatDock({
  initialMatchId,
  onClose,
}: {
  initialMatchId?: string | null;
  onClose?: () => void;
}) {
  const [invite, setInvite] = useState(false);
  const [older, setOlder] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [open, setOpen] = useState(false);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [summary, setSummary] = useState<{
    total: number;
    totalUnread: number;
  } | null>(null);

  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendText, setSendText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMatch = matches.find((m) => m.id === activeMatchId) ?? null;

  // Refs for scrolling
  const matchRowRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollMatches = (direction: "left" | "right") => {
    const el = matchRowRef.current;
    if (!el) return;
    const amount = 180;
    el.scrollBy({
      left: direction === "left" ? -amount : amount,
      behavior: "smooth",
    });
  };

  const scrollMessagesToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }
  };

  // Load match list
  const loadMatches = async (selectId?: string) => {
    try {
      setLoadingMatches(true);
      setError(null);

      const res = await fetch("/api/matches");
      const data = (await res
        .json()
        .catch(() => null)) as MatchesResponse | null;

      if (!res.ok || !data?.ok) {
        throw new Error(data?.error ?? "Failed to load matches");
      }

      setMatches(data.matches);
      setSummary(data.summary);

      if (selectId) {
        const selected = data.matches.find((m) => m.id === selectId);
        if (selected) await loadMessagesForMatch(selected);
        return;
      }

      // Keep existing active match if still present
      if (activeMatchId) {
        const stillExists = data.matches.some((m) => m.id === activeMatchId);
        if (!stillExists) {
          setActiveMatchId(null);
          setActiveConversationId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      console.error("Error loading matches:", err);
      setError("Could not load matches.");
      setMatches([]);
      setSummary(null);
    } finally {
      setLoadingMatches(false);
    }
  };

  // Load messages for a given match
  const loadMessagesForMatch = async (match: MatchSummary) => {
    if (!match) return;
    try {
      setLoadingMessages(true);
      setActiveConversationId(null);
      setActiveMatchId(null);
      setInvite(false);
      setSendText("");
      setOlder(null);
      setError(null);

      const params = new URLSearchParams();
      if (match.conversationId) {
        params.set("conversationId", match.conversationId);
      } else {
        params.set("matchId", match.id);
      }

      const res = await fetch(`/api/messages?${params.toString()}`);
      const data = (await res
        .json()
        .catch(() => null)) as MessagesResponse | null;

      if (!res.ok || !data?.ok) {
        throw new Error(data?.error ?? "Failed to load messages");
      }

      setActiveMatchId(match.id);
      setActiveConversationId(data.conversationId);
      setMessages(data.messages);
      setOlder(data.nextCursor);
      // Scroll to bottom on first load
      setTimeout(scrollMessagesToBottom, 0);
    } catch (err) {
      console.error("Error loading messages:", err);
      setError("Could not load messages.");
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSend = async (invitation?: { when: string; link: string }) => {
    if (sending || (!invitation && !sendText.trim()) || !activeMatchId) return;

    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConversationId ?? undefined,
          matchId: activeMatchId,
          ...(invitation
            ? { invite: invitation }
            : { message: sendText.trim() }),
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: ChatMessage;
        error?: string;
        conversationId?: string;
      } | null;

      if (
        !res.ok ||
        !data ||
        !data.ok ||
        !data.message ||
        !data.conversationId
      ) {
        throw new Error(data?.error ?? "Failed to send message");
      }

      const newMessage: ChatMessage = data.message;
      const newConversationId = data.conversationId;

      setActiveConversationId(newConversationId);
      setMessages((prev) =>
        prev.some((m) => m.id === newMessage.id) ? prev : [...prev, newMessage],
      );
      if (invitation) setInvite(false);
      else setSendText("");

      // After sending, refresh matches so unread counts stay correct
      void loadMatches();

      // Scroll to bottom after sending
      setTimeout(scrollMessagesToBottom, 0);
    } catch (err) {
      console.error("Error sending message:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Could not send message. Please try again.",
      );
    } finally {
      setSending(false);
    }
  };

  async function loadOlder() {
    if (!older || !activeConversationId) return;
    setLoadingOlder(true);
    try {
      const params = new URLSearchParams({
        conversationId: activeConversationId,
        cursor: older,
      });
      const res = await fetch("/api/messages?" + params);
      const data: MessagesResponse = await res.json();
      if (!res.ok || !data.ok) throw new Error();
      setMessages((prev) => [...data.messages, ...prev]);
      setOlder(data.nextCursor);
    } catch {
      setError("Unable to load earlier messages. Please retry.");
    } finally {
      setLoadingOlder(false);
    }
  }

  useEffect(() => {
    if (initialMatchId) setOpen(true);
  }, [initialMatchId]);

  useEffect(() => {
    void loadMatches(open ? (initialMatchId ?? undefined) : undefined);
    // Refresh on opening, including when a new match was created in Discover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMatchId]);

  useEffect(() => {
    if (!open || !activeConversationId) return;
    const controller = new AbortController();
    const intervalId = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const params = new URLSearchParams({
          conversationId: activeConversationId,
        });
        const res = await fetch("/api/messages?" + params, {
          signal: controller.signal,
        });
        const data: MessagesResponse = await res.json();
        if (!res.ok || !data.ok || controller.signal.aborted) return;
        setMessages((prev) => {
          const seen = new Set(prev.map((message) => message.id));
          const fresh = data.messages.filter(
            (message) => !seen.has(message.id),
          );
          return fresh.length ? [...prev, ...fresh] : prev;
        });
      } catch {
        if (!controller.signal.aborted) setError("Unable to refresh messages.");
      }
    }, 4000);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [open, activeConversationId]);

  return (
    <>
      {/* Chat icon + badge in header */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-white/15 text-sm text-white shadow-sm backdrop-blur transition hover:bg-white/25 active:translate-y-px"
        aria-label="Open messages"
      >
        <span className="text-lg leading-none">💬</span>
        {summary && summary.total > 0 && (
          <span className="pointer-events-none absolute -top-1 -right-1 inline-flex min-h-[16px] min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-semibold text-white shadow">
            {summary.total > 9 ? "9+" : summary.total}
          </span>
        )}
      </button>

      {/* Full-screen overlay + centered modal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Messages"
          className="fixed inset-0 z-[400] flex items-center justify-center bg-black/30"
        >
          <div className="flex w-full max-w-[520px] max-h-[80vh] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl ring-1 ring-black/5">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5">
              <div>
                <p className="text-xs font-semibold text-gray-900">
                  Matches &amp; messages
                </p>
                <p className="text-[11px] text-gray-500">
                  {summary
                    ? `${summary.total} match${
                        summary.total === 1 ? "" : "es"
                      } · ${summary.totalUnread} unread`
                    : "No matches yet"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onClose?.();
                }}
                className="rounded-full p-1 text-[10px] text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            {/* Body: match list + messages */}
            <div className="flex flex-1 flex-col overflow-hidden">
              {/* Match list with carousel controls */}
              <div className="border-b border-gray-100 px-3 py-2">
                <div className="flex items-center gap-1">
                  {matches.length > 3 && (
                    <button
                      type="button"
                      onClick={() => scrollMatches("left")}
                      className="hidden h-6 w-6 items-center justify-center rounded-full border border-gray-200 text-[11px] text-gray-500 hover:bg-gray-100 sm:flex"
                    >
                      ‹
                    </button>
                  )}

                  <div
                    ref={matchRowRef}
                    className="flex gap-1 overflow-x-auto pb-1"
                  >
                    {loadingMatches && (
                      <span className="px-2 py-1 text-[11px] text-gray-500">
                        Loading…
                      </span>
                    )}

                    {!loadingMatches && matches.length === 0 && (
                      <span className="px-2 py-1 text-[11px] text-gray-500">
                        No matches yet. Keep swiping!
                      </span>
                    )}

                    {matches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={sending || loadingMessages || loadingOlder}
                        onClick={() => loadMessagesForMatch(m)}
                        className={[
                          "relative inline-flex min-w-[140px] flex-col items-start rounded-xl border px-2 py-1.5 text-left",
                          m.id === activeMatchId
                            ? "border-gray-900 bg-gray-900 text-white"
                            : "border-gray-200 bg-gray-50 text-gray-800 hover:border-gray-400",
                        ].join(" ")}
                      >
                        <span className="line-clamp-1 text-[11px] font-semibold">
                          {m.otherUser.name}
                        </span>
                        <span className="line-clamp-1 text-[10px] opacity-80">
                          {m.job.title}
                        </span>
                        {m.unreadCount > 0 && (
                          <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-semibold text-white">
                            {m.unreadCount > 9 ? "9+" : m.unreadCount}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  {matches.length > 3 && (
                    <button
                      type="button"
                      onClick={() => scrollMatches("right")}
                      className="hidden h-6 w-6 items-center justify-center rounded-full border border-gray-200 text-[11px] text-gray-500 hover:bg-gray-100 sm:flex"
                    >
                      ›
                    </button>
                  )}
                </div>
              </div>

              {/* Messages area */}
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Fixed-height scrollable messages list */}
                <div className="flex-1 overflow-y-auto px-4 py-3 max-h-[52vh]">
                  {error && (
                    <p className="mb-2 rounded-lg bg-rose-50 px-2 py-1 text-[11px] text-rose-700">
                      {error}
                    </p>
                  )}

                  {older && (
                    <button
                      type="button"
                      className="p-2 text-xs text-gray-900 underline"
                      disabled={loadingOlder}
                      onClick={loadOlder}
                    >
                      Earlier messages
                    </button>
                  )}
                  {loadingMessages && (
                    <p className="text-[11px] text-gray-500">
                      Loading messages…
                    </p>
                  )}

                  {!loadingMessages && !activeMatch && (
                    <p className="text-[11px] text-gray-500">
                      Select a match above to start chatting.
                    </p>
                  )}

                  {!loadingMessages &&
                    activeMatch &&
                    messages.map((msg) => {
                      const isFromOther =
                        msg.senderId === activeMatch.otherUser.id;

                      return (
                        <div
                          key={msg.id}
                          className={[
                            "mb-1.5 flex",
                            isFromOther ? "justify-start" : "justify-end",
                          ].join(" ")}
                        >
                          <div
                            className={[
                              "max-w-[80%] rounded-2xl px-3 py-1.5 text-[11px]",
                              isFromOther
                                ? "bg-gray-100 text-gray-900"
                                : "bg-emerald-500 text-white",
                            ].join(" ")}
                          >
                            <p className="whitespace-pre-wrap break-words">
                              {renderMessageBody(msg.body)}
                            </p>
                            <p
                              className={[
                                "mt-0.5 text-[9px]",
                                isFromOther ? "text-gray-500" : "text-white/70",
                              ].join(" ")}
                            >
                              {new Date(msg.createdAt).toLocaleString(
                                undefined,
                                {
                                  month: "short",
                                  day: "numeric",
                                  hour: "numeric",
                                  minute: "2-digit",
                                },
                              )}
                            </p>
                          </div>
                        </div>
                      );
                    })}

                  <div ref={messagesEndRef} />
                </div>

                {/* Composer */}
                {activeMatch && (
                  <>
                    <div className="border-t border-gray-100 px-4 py-2">
                      <button
                        type="button"
                        onClick={() => setInvite((v) => !v)}
                        disabled={sending}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-50 px-3 py-1.5 text-[10px] font-medium text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span aria-hidden="true">📅</span>
                        <span>
                          {invite ? "Cancel invite" : "Send interview invite"}
                        </span>
                      </button>
                      {invite && (
                        <form
                          className="mt-2 grid gap-2 text-sm text-slate-950"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const form = new FormData(e.currentTarget);
                            const when = String(form.get("when")).trim();
                            const link = String(form.get("link")).trim();
                            if (!when)
                              return setError("Enter a time and time zone.");
                            if (link && !/^https?:\/\//i.test(link))
                              return setError(
                                "Use an http or https meeting link.",
                              );
                            void handleSend({ when, link });
                          }}
                        >
                          <label>
                            Time and time zone
                            <input
                              className="block w-full rounded border p-2"
                              name="when"
                              required
                              maxLength={160}
                              placeholder="Friday at 3 PM ET"
                            />
                          </label>
                          <label>
                            Meeting link (optional)
                            <input
                              className="block w-full rounded border p-2"
                              name="link"
                              type="url"
                              maxLength={2048}
                              pattern="https?://.+"
                            />
                          </label>
                          <button
                            disabled={sending}
                            className="rounded-lg bg-slate-900 p-2 text-white"
                          >
                            Send invitation
                          </button>
                        </form>
                      )}
                    </div>
                    <form
                      className="flex items-center gap-2 border-t border-gray-100 px-4 py-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSend();
                      }}
                    >
                      <input
                        disabled={sending}
                        type="text"
                        maxLength={4000}
                        value={sendText}
                        onChange={(e) => setSendText(e.target.value)}
                        placeholder="Type a message…"
                        className="flex-1 rounded-full border border-gray-200 px-3 py-1.5 text-[11px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                      />
                      <button
                        type="submit"
                        disabled={sending || !sendText.trim()}
                        className="inline-flex items-center justify-center rounded-full bg-gray-900 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {sending ? "…" : "Send"}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
