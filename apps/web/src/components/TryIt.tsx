"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api, messageOf } from "@/lib/api";

/** Steps straight into the app as a made-up person or shop. No form, no account. */
export default function TryIt({ as = "candidate", className, children }: { as?: "candidate" | "employer"; className: string; children: ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    router.prefetch("/discover");
    // Wakes a sleeping database now, so it is ready by the time someone chooses this.
    fetch("/api/health").catch(() => {});
  }, [router]);

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/visit", { body: { as } });
      router.push("/discover");
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" disabled={busy} onClick={start} className={`${className} cursor-pointer disabled:cursor-wait`}>{busy ? "Opening…" : children}</button>
      {error && <span role="alert" className="basis-full font-semibold">{error}</span>}
    </>
  );
}
