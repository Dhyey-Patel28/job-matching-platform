"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useSession, type Match } from "./AppShell";
import SafetyDialog, { MoreButton } from "./SafetyDialog";
import WindowArt from "./ui/WindowArt";
import Button from "./ui/Button";
import { Field, Notice } from "./ui/Field";
import { api } from "@/lib/api";

type Message = { id: string; body: string; createdAt: string; senderId: string };
type Page = { conversationId: string; messages: Message[]; nextCursor: string | null };

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
const INVITE = "Interview invite: ";

function Body({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
    i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">{part}</a> : part,
  );
}

export default function Conversation({ match }: { match: Match }) {
  const { explain, refreshMatches } = useSession();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [older, setOlder] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const router = useRouter();
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [date, setDate] = useState("");
  const [link, setLink] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const heightBefore = useRef(0);

  const merge = (fresh: Message[]) =>
    setMessages((old) => {
      const seen = new Set(old?.map((m) => m.id));
      const added = fresh.filter((m) => !seen.has(m.id));
      return old && !added.length ? old : [...(old ?? []), ...added];
    });

  const load = useCallback(async (signal?: AbortSignal, first = false) => {
    try {
      const page = await api<Page>(`/api/messages?matchId=${match.id}`, { signal });
      merge(page.messages);
      if (first) { setOlder(page.nextCursor); void refreshMatches(); }
      setError("");
    } catch (failure) {
      if (!signal?.aborted) setError(explain(failure));
    }
  }, [explain, match.id, refreshMatches]);

  useEffect(() => {
    const stop = new AbortController();
    void load(stop.signal, true);
    const timer = window.setInterval(() => { if (!document.hidden) void load(stop.signal); }, 5000);
    return () => { stop.abort(); window.clearInterval(timer); };
  }, [load]);

  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    if (heightBefore.current) { el.scrollTop += el.scrollHeight - heightBefore.current; heightBefore.current = 0; }
    else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const loadOlder = async () => {
    try {
      const page = await api<Page>(`/api/messages?matchId=${match.id}&cursor=${encodeURIComponent(older!)}`);
      heightBefore.current = log.current?.scrollHeight ?? 0;
      setMessages((old) => [...page.messages, ...(old ?? [])]);
      setOlder(page.nextCursor);
    } catch (failure) {
      setError(explain(failure));
    }
  };

  const send = async (body: object, done: () => void) => {
    if (sending) return;
    setSending(true);
    setError("");
    try {
      const { message } = await api<{ message: Message }>("/api/messages", { body: { matchId: match.id, ...body } });
      stick.current = true;
      merge([message]);
      done();
      void refreshMatches();
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setSending(false);
    }
  };
  const sendText = () => { if (text.trim()) void send({ message: text.trim() }, () => { setText(""); input.current?.focus(); }); };
  const sendInvite = (e: FormEvent) => {
    e.preventDefault();
    const when = new Date(date).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
    void send({ invite: link ? { when, link } : { when } }, () => { setInviting(false); setDate(""); setLink(""); });
  };

  return (
    <section aria-label={`Chat with ${match.otherUser.name}`} className="flex min-h-0 min-w-0 flex-col bg-white md:border-r md:border-line">
      <header className="flex items-center gap-3 border-b border-line px-3 py-3 sm:px-5">
        <Link href="/matches" aria-label="Back to matches" className="grid h-11 w-11 shrink-0 place-items-center rounded-control hover:bg-mist md:hidden">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
        </Link>
        <WindowArt seed={match.otherUser.name} kind={match.otherUser.hiring ? "job" : "candidate"} about={match.job.title} close className="h-11 w-14 shrink-0 rounded-lg max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <h2 className="type-title truncate text-xl">{match.otherUser.name}</h2>
          <p className="truncate text-sm text-ink-soft">{match.job.title}</p>
        </div>
        {match.canMessage && <><Button variant="secondary" aria-expanded={inviting} onClick={() => setInviting((v) => !v)}><span className="sm:hidden">Invite</span><span className="max-sm:hidden">Invite to interview</span></Button>
        <MoreButton name={match.otherUser.name} onClick={() => setSafetyOpen(true)} className="-mx-1 hover:bg-mist" /></>}
      </header>

      {safetyOpen && (
        <SafetyDialog
          target={{ userId: match.otherUser.id, name: match.otherUser.name, matched: true, messages: messages?.filter((m) => m.senderId === match.otherUser.id).reverse() }}
          onBlocked={() => { router.replace("/matches"); void refreshMatches(); }}
          onClose={() => setSafetyOpen(false)}
        />
      )}

      {inviting && match.canMessage && (
        <form onSubmit={sendInvite} className="space-y-4 border-b border-line bg-mist p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="When" type="datetime-local" required value={date} onChange={(e) => setDate(e.target.value)} />
            <Field label="Video call link (optional)" type="url" placeholder="https://" maxLength={2048} value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
          <div className="flex gap-3">
            <Button type="submit" disabled={sending}>Send invite</Button>
            <Button variant="quiet" onClick={() => setInviting(false)}>Cancel</Button>
          </div>
        </form>
      )}

      <div
        ref={log}
        role="log"
        aria-label="Messages"
        tabIndex={0}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-5 sm:px-5"
      >
        {older && <Button variant="quiet" className="self-center" onClick={loadOlder}>Show earlier messages</Button>}
        {!messages && !error && <p className="m-auto text-ink-soft">Loading messages…</p>}
        {messages?.length === 0 && match.canMessage && (
          <div className="m-auto max-w-[32ch] text-center">
            <p className="type-title text-2xl">You both said yes</p>
            <p className="mt-2 text-pretty text-ink-soft">Ask about the work, or say when you’re free to talk.</p>
          </div>
        )}
        {messages?.map((message, i) => {
          const mine = message.senderId !== match.otherUser.id;
          const day = dayOf(message.createdAt);
          const newDay = i === 0 || day !== dayOf(messages[i - 1].createdAt);
          const invite = message.body.startsWith(INVITE);
          const [headline, ...rest] = (invite ? message.body.slice(INVITE.length) : "").split("\n");
          return (
            <div key={message.id} className="contents">
              {newDay && <p className="my-3 text-center text-sm font-medium text-ink-soft">{day}</p>}
              <div className={`max-w-[85%] sm:max-w-[70%] ${mine ? "self-end" : "self-start"}`}>
                <div className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 leading-relaxed [overflow-wrap:anywhere] ${mine ? "rounded-br-sm" : "rounded-bl-sm"} ${invite ? "border-2 border-ink bg-white" : mine ? "bg-ink text-white" : "bg-lamp/45"}`}>
                  <span className="sr-only">{mine ? "You" : match.otherUser.name}: </span>
                  {invite ? <><strong className="block">Interview, {headline}</strong><Body text={rest.join("\n")} /></> : <Body text={message.body} />}
                </div>
                <p className={`mt-0.5 px-1 text-xs text-ink-soft ${mine ? "text-right" : ""}`}>
                  {new Date(message.createdAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-line p-3 sm:p-4">
        {error && <div className="mb-3"><Notice>{error}</Notice></div>}
        {!match.canMessage ? <p className="py-2 text-center text-ink-soft">This person deleted their account, so you can’t reply.</p> : <form onSubmit={(e) => { e.preventDefault(); sendText(); }} className="flex items-end gap-2">
          <label htmlFor="message" className="sr-only">Message to {match.otherUser.name}</label>
          <textarea
            id="message"
            ref={input}
            rows={1}
            maxLength={4000}
            placeholder="Write a message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sendText(); }
            }}
            className="field-sizing-content max-h-36 min-h-12 min-w-0 flex-1 resize-none rounded-control border-2 border-ink/25 px-3.5 py-2.5 text-base placeholder:text-ink-soft focus:border-ink"
          />
          <Button type="submit" className="!min-h-12" disabled={sending || !text.trim()}>{sending ? "Sending…" : "Send"}</Button>
        </form>}
      </div>
    </section>
  );
}
