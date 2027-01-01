"use client";

import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import JobCard, { type Job } from "@/components/JobCard";
import Button from "@/components/ui/Button";
import Logo from "@/components/ui/Logo";
import { api, messageOf } from "@/lib/api";

/** Open jobs for people without an account. Liking one takes a badge. */
export default function BrowsePage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async (cursor?: string) => {
    setError("");
    try {
      const data = await api<{ jobs: Job[]; nextCursor: string | null }>(`/api/jobs${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
      setJobs((old) => (cursor && old ? [...old, ...data.jobs] : data.jobs));
      setNext(data.nextCursor);
    } catch (failure) {
      setError(messageOf(failure));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const action = "inline-flex min-h-13 items-center rounded-control bg-ink px-6 font-semibold text-white hover:bg-[#22345c]";
  return (
    <div className="min-h-dvh bg-sky">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <Link href="/" aria-label={`${APP_NAME} home`} className="rounded-control py-1"><Logo /></Link>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-control bg-white px-4 text-sm font-semibold">Sign in</Link>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-8">
        <h1 className="type-poster text-[clamp(2.75rem,9vw,5.5rem)]">Open jobs</h1>
        {error && <div role="alert" className="mt-8"><p className="mb-4 text-lg font-medium">{error}</p><Button onClick={() => load()}>Try again</Button></div>}
        {!jobs && !error && <p role="status" className="mt-8 text-lg font-medium">Loading jobs…</p>}
        {jobs?.length === 0 && (
          <p className="mt-6 max-w-[44ch] text-lg font-medium">Nobody is hiring here right now. Make your badge now and you’ll be ready when they are.</p>
        )}
        {jobs && jobs.length > 0 && <p className="mt-6 max-w-[44ch] text-lg font-medium">See one you’d take? Make a badge to like it. If they like you back, you can talk.</p>}
        {jobs && <Link href="/register" className={`${action} mt-6`}>Create your badge</Link>}
        <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {jobs?.map((job) => <li key={job.id} className="h-[28rem]"><JobCard readable job={job} /></li>)}
        </ul>
        {next && <Button className="mt-8" onClick={() => load(next)}>Show more jobs</Button>}
      </main>
    </div>
  );
}
