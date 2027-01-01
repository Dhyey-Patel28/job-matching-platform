"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import AuthFrame, { authLink } from "@/components/AuthFrame";
import Button from "@/components/ui/Button";
import { Field, Notice } from "@/components/ui/Field";
import { api, messageOf } from "@/lib/api";

export default function VerificationForm({ token }: { token?: string }) {
  const [resending, setResending] = useState(!token);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ good: boolean; text: string } | null>(null);
  const [verified, setVerified] = useState(false);

  // Confirming takes a click, so mail scanners that open links can't use the token up.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const data = await api<{ message?: string }>(
        resending ? "/api/auth/resend-verification" : "/api/auth/verify-email",
        { body: resending ? { email } : { token } },
      );
      if (resending) setNote({ good: true, text: data.message ?? "Check your email for the link." });
      else setVerified(true);
    } catch (failure) {
      setNote({ good: false, text: messageOf(failure) });
    } finally {
      setBusy(false);
    }
  };

  if (verified) {
    return (
      <AuthFrame title="Email confirmed" intro="Sign in and fill in your profile.">
        <Link href="/login" className={authLink}>Go to sign in</Link>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      title={resending ? "Get a new link" : "Confirm your email"}
      intro={resending ? "Enter your account’s email and we’ll send another verification link." : "One click and your account is ready."}
    >
      <form onSubmit={submit} className="space-y-5">
        {note && <Notice tone={note.good ? "good" : "error"}>{note.text}</Notice>}
        {resending && <Field label="Email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />}
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? "One moment…" : resending ? "Send verification email" : "Confirm my email"}
        </Button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-x-6">
        {!resending && (
          <button type="button" className={authLink} onClick={() => { setResending(true); setNote(null); }}>Send a new link</button>
        )}
        <Link href="/login" className={authLink}>Back to sign in</Link>
      </div>
    </AuthFrame>
  );
}
