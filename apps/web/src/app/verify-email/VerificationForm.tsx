"use client";

import Link from "next/link";
import { useState } from "react";

export default function VerificationForm({ token }: { token?: string }) {
  const [resending, setResending] = useState(!token);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [verified, setVerified] = useState(false);

  return (
    <>
      <h1 className="text-xl font-semibold">
        {resending ? "Request a verification email" : "Verify your email"}
      </h1>
      {!verified && (
        <form
          className="my-4 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const email = new FormData(e.currentTarget).get("email");
            setBusy(true);
            setStatus("");
            try {
              const response = await fetch(
                resending
                  ? "/api/auth/resend-verification"
                  : "/api/auth/verify-email",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(resending ? { email } : { token }),
                },
              );
              const data = await response.json();
              setStatus(data.ok ? data.message : data.error);
              if (data.ok && !resending) setVerified(true);
            } catch {
              setStatus("Could not reach the service. Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {resending ? (
            <label className="block">
              Account email
              <input
                required
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                className="mt-1 block w-full rounded-lg border p-3"
              />
            </label>
          ) : (
            <p>Confirm that you created this account to finish signing up.</p>
          )}
          <button
            disabled={busy}
            className="rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white"
          >
            {busy
              ? "Please wait…"
              : resending
                ? "Resend verification email"
                : "Verify my email"}
          </button>
          {!resending && (
            <button
              className="block underline"
              type="button"
              disabled={busy}
              onClick={() => {
                setResending(true);
                setStatus("");
              }}
            >
              Request another link
            </button>
          )}
        </form>
      )}
      <p className="my-4" role="status">
        {status}
      </p>
      <Link className="underline" href="/">
        Return to Job Fair Match
      </Link>
    </>
  );
}
