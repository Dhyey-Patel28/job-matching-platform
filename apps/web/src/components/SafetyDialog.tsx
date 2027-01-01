"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useSession } from "./AppShell";
import Button from "./ui/Button";
import { Notice, TextArea } from "./ui/Field";
import { api } from "@/lib/api";

export type SafetyTarget = {
  /** Who would be blocked. */
  userId: string;
  name: string;
  /** What is reported. Without a job, it is the person. */
  job?: { id: string; title: string };
  /** Their messages, newest first, so one can be sent along with the report. */
  messages?: { id: string; body: string }[];
  /** Already matched, so there is a chat to lose. */
  matched?: boolean;
};

const reasons = [
  ["spam", "Spam or advertising"],
  ["scam", "A scam, or asks for money"],
  ["harassment", "Harassment or threats"],
  ["discrimination", "Discrimination"],
  ["fake", "Fake, or pretending to be someone"],
  ["inappropriate", "Offensive or sexual"],
  ["other", "Something else"],
] as const;

const choice = "flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 font-medium hover:bg-mist";

export function MoreButton({ name, onClick, className = "" }: { name: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-haspopup="dialog" aria-label={`Block or report ${name}`} title="Block or report" onClick={onClick} className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-full ${className}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="currentColor"><circle cx="5.5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="18.5" cy="12" r="1.9" /></svg>
    </button>
  );
}

/** Block or report someone. Opens as soon as it is on the page. */
export default function SafetyDialog({ target, onBlocked, onClose }: { target: SafetyTarget; onBlocked: () => void; onClose: () => void }) {
  const { visiting, explain } = useSession();
  const { userId, name, job, messages = [], matched } = target;
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [step, setStep] = useState<"choose" | "report" | "sent">("choose");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [messageId, setMessageId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  // Each step replaces the last, so its heading is read out from the top.
  useEffect(() => title.current?.focus(), [step]);

  const run = async (work: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    setError("");
    try {
      await work();
      done();
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setBusy(false);
    }
  };
  const block = () => run(() => api("/api/blocks", { body: { userId } }), () => { dialog.current?.close(); onBlocked(); });
  const report = (e: FormEvent) => {
    e.preventDefault();
    const [targetType, targetId] = messageId ? ["message", messageId] : job ? ["job", job.id] : ["user", userId];
    void run(() => api("/api/reports", { body: { targetType, targetId, reason, ...(note.trim() && { note: note.trim() }) } }), () => setStep("sent"));
  };

  const close = <Button variant="quiet" onClick={() => dialog.current?.close()}>{step === "sent" ? "Done" : "Cancel"}</Button>;
  const blockButton = <Button variant="pass" disabled={busy} onClick={block} className="min-w-0 !whitespace-normal [overflow-wrap:anywhere]">{busy && step !== "report" ? "Blocking…" : `Block ${name}`}</Button>;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="m-auto w-[min(31rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-card bg-white text-ink shadow-card backdrop:bg-[#0a1230]/70"
    >
      <div className="p-5 sm:p-6">
        <h2 ref={title} id={id} tabIndex={-1} className="type-title text-2xl outline-none [overflow-wrap:anywhere]">
          {step === "choose" ? name : step === "sent" ? "Report sent" : job ? `Report “${job.title}”` : `Report ${name}`}
        </h2>

        {step === "choose" && (
          <>
            <p className="mt-3 text-pretty leading-relaxed text-ink-soft">
              If you block them, you won’t see each other again{matched ? ", and your chat is hidden for both of you" : ""}. They aren’t told, and you can undo it in Settings.
            </p>
            {error && <div className="mt-4"><Notice>{error}</Notice></div>}
            <div className="mt-5 flex flex-wrap gap-3">
              {blockButton}
              {!visiting && <Button variant="secondary" disabled={busy} onClick={() => { setError(""); setStep("report"); }}>{job ? "Report this job" : "Report them"}</Button>}
              {close}
            </div>
            {visiting && <p className="mt-4 border-t border-line pt-4 text-sm text-ink-soft">Everyone you meet here is made up, so there’s nobody to report. <Link href="/register" className="font-semibold text-ink underline underline-offset-4">Create an account</Link> to report real people.</p>}
          </>
        )}

        {step === "report" && (
          <form onSubmit={report} className="mt-4 space-y-5">
            <fieldset>
              <legend className="text-sm font-semibold">What’s wrong?</legend>
              <div className="-mx-2 mt-1">
                {reasons.map(([value, label]) => (
                  <label key={value} className={choice}>
                    <input type="radio" name="reason" required value={value} checked={reason === value} onChange={() => setReason(value)} className="size-5 shrink-0 accent-ink" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            {messages.length > 0 && (
              <div>
                <label htmlFor={`${id}-message`} className="text-sm font-semibold">Is it about a message?</label>
                <select id={`${id}-message`} value={messageId} onChange={(e) => setMessageId(e.target.value)} className="mt-1.5 block min-h-12 w-full rounded-control border-2 border-ink/25 bg-white px-3 text-base font-medium hover:border-ink/50 focus:border-ink">
                  <option value="">No, it’s about them</option>
                  {messages.slice(0, 20).map((m) => <option key={m.id} value={m.id}>{m.body.length > 60 ? `${m.body.slice(0, 60)}…` : m.body}</option>)}
                </select>
              </div>
            )}
            <TextArea label="Anything to add? (optional)" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
            {error && <Notice>{error}</Notice>}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={busy || !reason}>{busy ? "Sending…" : "Send report"}</Button>
              {close}
            </div>
          </form>
        )}

        {step === "sent" && (
          <>
            <p className="mt-3 text-pretty leading-relaxed text-ink-soft">{name} won’t be told. You can block them too, so you don’t see each other again.</p>
            {error && <div className="mt-4"><Notice>{error}</Notice></div>}
            <div className="mt-5 flex flex-wrap gap-3">{blockButton}{close}</div>
          </>
        )}
      </div>
    </dialog>
  );
}
