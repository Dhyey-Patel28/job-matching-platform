"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import AuthFrame, { authLink } from "@/components/AuthFrame";
import Button from "@/components/ui/Button";
import { Field, Notice } from "@/components/ui/Field";
import { api, messageOf } from "@/lib/api";

function ResetPassword() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/reset-password", { body: { token, password } });
      setDone(true);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <AuthFrame title="This link is incomplete" intro="Open the full link from your email, or ask for a new one.">
        <Link href="/forgot-password" className={authLink}>Send a new link</Link>
      </AuthFrame>
    );
  }
  if (done) {
    return (
      <AuthFrame title="Password changed" intro="You’ve been signed out everywhere. Sign in with your new password.">
        <Link href="/login" className={authLink}>Go to sign in</Link>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title="Choose a new password">
      <form onSubmit={submit} className="space-y-5">
        {error && <Notice>{error} <Link href="/forgot-password" className="underline">Send a new link</Link></Notice>}
        <Field label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Saving…" : "Save new password"}</Button>
      </form>
    </AuthFrame>
  );
}

export default function ResetPasswordPage() {
  return <Suspense><ResetPassword /></Suspense>;
}
