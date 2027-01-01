"use client";

import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import TryIt from "@/components/TryIt";
import JobCard, { type Job } from "@/components/JobCard";
import Button from "@/components/ui/Button";
import Logo from "@/components/ui/Logo";
import { api, messageOf } from "@/lib/api";

/** Open jobs for people without an account. Liking one takes an account. */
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
    <div className="min-h-dvh bg-mist">
      <div className="dusk dusk-deep text-white">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-x-2 px-4 py-4 sm:px-8">
        <Link href="/" aria-label={`${APP_NAME} home`} className="mr-auto rounded-control py-1"><Logo /></Link>
        <TryIt className="min-h-11 rounded-control px-4 text-sm font-semibold hover:bg-white/10">Try it</TryIt>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-control bg-white px-4 text-sm font-semibold text-ink">Sign in</Link>
      </header>
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-8 sm:px-8">
        <h1 className="type-poster text-[clamp(2.75rem,9vw,5.5rem)]">Open jobs</h1>
        {jobs && <p className="mt-5 max-w-[44ch] text-lg font-medium">{jobs.length ? "See one you’d take? Create an account to like it. If they like you back, you can talk." : "Nobody is hiring here right now. Create an account and you’ll be ready when they are."}</p>}
        {jobs && <Link href="/register" className={`${action} mt-6`}>Create an account</Link>}
      </div>
      </div>
      <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-8">
        {error && <div role="alert" className="mt-8"><p className="mb-4 text-lg font-medium">{error}</p><Button onClick={() => load()}>Try again</Button></div>}
        {!jobs && !error && <p role="status" className="mt-8 text-lg font-medium">Loading jobs…</p>}
        <ul className="-mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {jobs?.map((job) => <li key={job.id} className="h-[36rem]"><JobCard readable job={job} /></li>)}
        </ul>
        {next && <Button className="mt-8" onClick={() => load(next)}>Show more jobs</Button>}
      </main>
    </div>
  );
}
