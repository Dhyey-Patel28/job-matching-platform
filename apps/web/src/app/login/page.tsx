"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import TryIt from "@/components/TryIt";
import AuthFrame, { authLink } from "@/components/AuthFrame";
import Button from "@/components/ui/Button";
import { Field, Notice } from "@/components/ui/Field";
import { api, ApiFailure, messageOf } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setUnverified(false);
    try {
      await api("/api/auth/login", { body: { email, password, remember } });
      router.replace("/discover");
    } catch (failure) {
      setError(messageOf(failure));
      setUnverified(
        failure instanceof ApiFailure && failure.status === 403 && !!(failure.data as { needsVerification?: boolean })?.needsVerification,
      );
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Welcome back">
      <form onSubmit={submit} className="space-y-5">
        {error && (
          <Notice>
            {error}
            {unverified && <Link href="/verify-email" className={`${authLink} mt-1 flex`}>Send the verification email again</Link>}
          </Notice>
        )}
        <Field label="Email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-medium">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-5 accent-ink" />
          Keep me signed in
        </label>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-x-6">
        <Link href="/register" className={authLink}>Create an account</Link>
        <Link href="/forgot-password" className={authLink}>Forgot your password?</Link>
      </div>
      <p className="mt-4 border-t border-line pt-4">Just looking? <TryIt className={authLink}>Try it without an account</TryIt></p>
    </AuthFrame>
  );
}
