"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import TryIt from "@/components/TryIt";
import AuthFrame, { authLink } from "@/components/AuthFrame";
import Button from "@/components/ui/Button";
import { Choice, Field, Notice } from "@/components/ui/Field";
import { api, ApiFailure, messageOf } from "@/lib/api";
import type { ProfileMode } from "@/components/AppShell";

export default function RegisterForm({ start }: { start: ProfileMode }) {
  const [mode, setMode] = useState(start);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; resend: boolean } | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/register", { body: { email, password, profileMode: mode } });
      setDone(true);
    } catch (failure) {
      // 503: the account exists now, but its verification email did not go out.
      setError({ text: messageOf(failure), resend: failure instanceof ApiFailure && failure.status === 503 });
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthFrame title="Check your email" intro={`We sent a link to ${email}. Open it to confirm the address, then sign in and fill in your profile.`}>
        <Link href="/verify-email" className={authLink}>Send it again</Link>
        <br />
        <Link href="/login" className={authLink}>Go to sign in</Link>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Create your account" side={mode === "employer" ? "shop" : mode === "both" ? "both" : "home"}>
      <form onSubmit={submit} className="space-y-5">
        {error && (
          <Notice>
            {error.text}
            {error.resend && <Link href="/verify-email" className={`${authLink} mt-1 flex`}>Send the verification email</Link>}
          </Notice>
        )}
        <Choice legend="What are you here for?" name="mode" value={mode} onChange={setMode} options={[["candidate", "Finding work"], ["employer", "Hiring"], ["both", "Both"]]} />
        <Field label="Email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Creating account…" : "Create account"}</Button>
      </form>
      <p className="mt-5">Already have one? <Link href="/login" className={authLink}>Sign in</Link></p>
      <p className="mt-4 border-t border-line pt-4">Just looking? <TryIt as={mode === "employer" ? "employer" : "candidate"} className={authLink}>Try it without an account</TryIt></p>
    </AuthFrame>
  );
}
