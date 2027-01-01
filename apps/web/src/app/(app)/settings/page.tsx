"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSession } from "@/components/AppShell";
import { authLink } from "@/components/AuthFrame";
import Button from "@/components/ui/Button";
import { Field, Notice } from "@/components/ui/Field";
import { api } from "@/lib/api";
import { APP_NAME } from "@/lib/brand";

type Blocked = { userId: string; name: string; blockedAt: string };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-10 border-t border-line pt-8">
      <h2 className="type-title text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Password({ email }: { email: string }) {
  const { explain } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setDone("");
    try {
      const { message } = await api<{ message: string }>("/api/account/password", { body: { currentPassword: current, newPassword: next } });
      setDone(message);
      setCurrent("");
      setNext("");
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Password">
      <form onSubmit={submit} className="mt-5 max-w-md space-y-5">
        {/* Tells password managers which account this is. */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <Field label="Current password" type="password" autoComplete="current-password" required maxLength={72} value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Field label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters. Your other devices will be signed out." value={next} onChange={(e) => setNext(e.target.value)} />
        {error && <Notice>{error}</Notice>}
        {done && <Notice tone="good">{done}</Notice>}
        <div className="flex flex-wrap items-center gap-x-5">
          <Button type="submit" disabled={busy}>{busy ? "Changing…" : "Change password"}</Button>
          <Link href="/forgot-password" className={authLink}>Forgot it?</Link>
        </div>
      </form>
    </Section>
  );
}

function BlockedPeople() {
  const { explain, refreshMatches } = useSession();
  const [people, setPeople] = useState<Blocked[] | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (cursor?: string) => {
    setError("");
    try {
      const data = await api<{ blocks: Blocked[]; nextCursor: string | null }>(`/api/blocks${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
      setPeople((old) => [...(cursor ? old ?? [] : []), ...data.blocks]);
      setMore(data.nextCursor);
    } catch (failure) {
      setError(explain(failure));
    }
  }, [explain]);
  useEffect(() => void load(), [load]);

  const unblock = async ({ userId, name }: Blocked) => {
    setBusy(userId);
    setError("");
    setSaid("");
    try {
      await api("/api/blocks", { method: "DELETE", body: { userId } });
      setPeople((old) => old?.filter((p) => p.userId !== userId) ?? null);
      setSaid(`${name} is unblocked.`);
      void refreshMatches();
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setBusy("");
    }
  };

  return (
    <Section title="Blocked people">
      <p className="mt-2 text-pretty text-ink-soft">
        {people?.length === 0 ? "You haven’t blocked anyone. To block someone, use the three dots on their card or in your chat." : "You don’t see each other. If you unblock someone, your chat with them comes back."}
      </p>
      {!people && !error && <p role="status" className="mt-5 text-ink-soft">Loading…</p>}
      {!!people?.length && (
        <ul className="mt-5 divide-y divide-line rounded-card border border-line bg-white">
          {people.map((person) => (
            <li key={person.userId} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{person.name}</p>
                <p className="text-sm text-ink-soft">Blocked {new Date(person.blockedAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</p>
              </div>
              <Button variant="secondary" aria-label={`Unblock ${person.name}`} disabled={!!busy} onClick={() => unblock(person)}>{busy === person.userId ? "Unblocking…" : "Unblock"}</Button>
            </li>
          ))}
        </ul>
      )}
      {more && <Button variant="quiet" className="mt-3" onClick={() => load(more)}>Show more</Button>}
      {error && <div className="mt-4 space-y-3"><Notice>{error}</Notice>{!people && <Button onClick={() => load()}>Try again</Button>}</div>}
      <p role="status" className="mt-3 font-medium text-like">{said}</p>
    </Section>
  );
}

function DeleteAccount({ email }: { email: string }) {
  const { explain } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/account/delete", { body: { password } });
      router.replace("/goodbye");
    } catch (failure) {
      setError(explain(failure));
      setBusy(false);
    }
  };

  return (
    <Section title="Delete your account">
      <p className="mt-2 max-w-[60ch] text-pretty leading-relaxed text-ink-soft">
        Your profile, likes and jobs are removed, and your messages are erased. People you matched with still see the chat, under the name “Deleted account”. This can’t be undone.
      </p>
      {open ? (
        <form onSubmit={submit} className="mt-5 max-w-md space-y-5">
          <input type="email" autoComplete="username" value={email} readOnly hidden />
          <Field label="Your password, to confirm" type="password" autoComplete="current-password" autoFocus required maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy} className="!bg-pass hover:!bg-[#a12822]">{busy ? "Deleting…" : "Delete my account"}</Button>
            <Button variant="quiet" disabled={busy} onClick={() => { setOpen(false); setPassword(""); setError(""); }}>Keep it</Button>
          </div>
        </form>
      ) : (
        <Button variant="pass" className="mt-5" onClick={() => setOpen(true)}>Delete account</Button>
      )}
    </Section>
  );
}

export default function SettingsPage() {
  const { visiting, email } = useSession();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="max-w-2xl">
        <Link href="/profile" className={authLink}>Back to your profile</Link>
        <h1 className="type-poster mt-3 text-[clamp(2.25rem,7vw,3.75rem)]">Settings</h1>
        <p className="mt-4 text-pretty text-lg text-ink-soft [overflow-wrap:anywhere]">
          {visiting ? <>You’re just trying {APP_NAME}, so there’s no email or password yet. <Link href="/register" className="font-semibold text-ink underline underline-offset-4">Create an account</Link> to keep what you do.</> : <>Signed in as {email}</>}
        </p>
        {!visiting && <Password email={email} />}
        <BlockedPeople />
        {!visiting && <DeleteAccount email={email} />}
      </div>
    </div>
  );
}
