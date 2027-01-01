"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import AuthFrame, { authLink } from "@/components/AuthFrame";
import Button from "@/components/ui/Button";
import { Field, Notice } from "@/components/ui/Field";
import { api, messageOf } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSent(false);
    setError("");
    try {
      await api("/api/auth/forgot-password", { body: { email } });
      setSent(true);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Reset your password" intro="Enter your account’s email and we’ll send you a link to choose a new password.">
      <form onSubmit={submit} className="space-y-5">
        {error && <Notice>{error}</Notice>}
        {sent && <Notice tone="good">If {email} has an account, the link is on its way. Check your spam folder too.</Notice>}
        <Field label="Email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => { setEmail(e.target.value); setSent(false); }} />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Sending link…" : "Send reset link"}</Button>
      </form>
      <Link href="/login" className={`${authLink} mt-5`}>Back to sign in</Link>
    </AuthFrame>
  );
}
