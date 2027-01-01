"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { isHiring, useSession } from "@/components/AppShell";
import type { Job } from "@/components/JobCard";
import BadgeArt from "@/components/ui/BadgeArt";
import Button from "@/components/ui/Button";
import { Choice, Field, Notice, TextArea } from "@/components/ui/Field";
import SkillPicker from "@/components/ui/SkillPicker";
import { api } from "@/lib/api";

const types = ["Full-time", "Part-time", "Contract", "Internship"] as const;
type Draft = { title: string; description: string; location: string; employmentType: (typeof types)[number]; tags: string[] };

const toDraft = (job?: Job): Draft => ({
  title: job?.title ?? "",
  description: job?.summary ?? "",
  // The API fills a missing location with this text; don't save it as if someone wrote it.
  location: job?.location === "Remote / flexible" ? "" : (job?.location ?? ""),
  employmentType: types.find((t) => t === job?.employmentType) ?? "Full-time",
  tags: job?.tags ?? [],
});

const stateOf = (job: Job) =>
  job.status === "draft" ? "Draft" : job.status === "closed" ? "Closed" : job.isPublic === false ? "Hidden" : "Open";

function JobForm({ job, onDone, onCancel }: { job?: Job; onDone: (job: Job) => void; onCancel: () => void }) {
  const { explain } = useSession();
  const [draft, setDraft] = useState(() => toDraft(job));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const send = async (status?: "open" | "draft") => {
    setBusy(true);
    setError("");
    try {
      let body: object = { ...draft, status };
      if (job) {
        const before = toDraft(job);
        const changed = Object.fromEntries(
          (Object.keys(draft) as (keyof Draft)[]).filter((k) => String(draft[k]) !== String(before[k])).map((k) => [k, draft[k]]),
        );
        if (!Object.keys(changed).length) return onCancel();
        body = { jobId: job.id, ...changed };
      }
      onDone((await api<{ job: Job }>("/api/my-jobs", { method: job ? "PATCH" : "POST", body })).job);
    } catch (failure) {
      setError(explain(failure));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); void send(job ? undefined : "open"); }} className="space-y-5 rounded-badge bg-white p-5 shadow-badge sm:p-8">
      <h2 className="type-badge text-2xl">{job ? "Edit job" : "New job"}</h2>
      <Field label="Job title" required maxLength={160} autoFocus value={draft.title} onChange={(e) => set("title", e.target.value)} />
      <TextArea label="What the work is" maxLength={12000} hint="The first few lines show on the badge, so start with what matters most." value={draft.description} onChange={(e) => set("description", e.target.value)} />
      <Field label="Where" maxLength={160} placeholder="City, or remote" value={draft.location} onChange={(e) => set("location", e.target.value)} />
      <Choice legend="Type" name="type" value={draft.employmentType} onChange={(t) => set("employmentType", t)} options={types.map((t) => [t, t])} />
      <SkillPicker label="Skills it needs" value={draft.tags} onChange={(tags) => set("tags", tags)} />
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : job ? "Save changes" : "Post job"}</Button>
        {!job && <Button variant="secondary" size="lg" disabled={busy || !draft.title.trim()} onClick={() => send("draft")}>Save as draft</Button>}
        <Button variant="quiet" size="lg" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export default function JobsPage() {
  const { profile, explain } = useSession();
  const hiring = isHiring(profile);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async (cursor?: string) => {
    setError("");
    try {
      const data = await api<{ jobs: Job[]; nextCursor: string | null }>(`/api/my-jobs${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
      setJobs((old) => (cursor && old ? [...old, ...data.jobs] : data.jobs));
      setNext(data.nextCursor);
    } catch (failure) {
      setError(explain(failure));
    }
  }, [explain]);
  useEffect(() => { if (hiring) void load(); }, [hiring, load]);

  const change = async (job: Job, patch: object) => {
    setBusy(job.id);
    setError("");
    try {
      const { job: updated } = await api<{ job: Job }>("/api/my-jobs", { method: "PATCH", body: { jobId: job.id, ...patch } });
      setJobs((list) => list?.map((j) => (j.id === job.id ? updated : j)) ?? null);
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setBusy("");
    }
  };
  const finish = (job: Job) => {
    setJobs((list) => (list?.some((j) => j.id === job.id) ? list.map((j) => (j.id === job.id ? job : j)) : [job, ...(list ?? [])]));
    setEditing(null);
  };

  if (!hiring || !profile.employer?.companyName) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-8">
        <h1 className="type-poster text-[clamp(2.25rem,7vw,3.75rem)]">Post a job</h1>
        <p className="mt-4 max-w-[44ch] text-lg text-ink-soft">Candidates see your company on every job, so fill in the hiring side of your badge first.</p>
        <Link href="/profile" className="mt-6 inline-flex min-h-13 items-center rounded-control bg-ink px-6 font-semibold text-white hover:bg-[#22345c]">Fill in your badge</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="type-poster text-[clamp(2.25rem,7vw,3.75rem)]">Your jobs</h1>
        {editing !== "new" && <Button size="lg" onClick={() => setEditing("new")}>Post a job</Button>}
      </div>
      <div className="mt-8 space-y-4">
        {error && <Notice>{error} <button type="button" className="underline" onClick={() => load()}>Reload</button></Notice>}
        {editing === "new" && <JobForm onDone={finish} onCancel={() => setEditing(null)} />}
        {!jobs && !error && <p role="status" className="text-ink-soft">Loading your jobs…</p>}
        {jobs?.length === 0 && editing !== "new" && (
          <p className="max-w-[46ch] text-lg text-ink-soft">Nothing posted yet. Candidates can only match with you through an open job.</p>
        )}
        {jobs?.map((job) =>
          editing === job.id ? (
            <JobForm key={job.id} job={job} onDone={finish} onCancel={() => setEditing(null)} />
          ) : (
            <article key={job.id} className="flex overflow-hidden rounded-badge bg-white shadow-badge">
              <BadgeArt seed={job.id} kind="job" columns={2} rows={6} className={`w-14 shrink-0 self-stretch sm:w-20 ${stateOf(job) === "Open" ? "" : "opacity-30 grayscale"}`} />
              <div className="min-w-0 flex-1 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="type-badge min-w-0 text-xl [overflow-wrap:anywhere]">{job.title}</h2>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${stateOf(job) === "Open" ? "bg-like text-white" : "bg-mist"}`}>{stateOf(job)}</span>
                </div>
                <p className="mt-1.5 text-ink-soft">{[toDraft(job).location, job.employmentType].filter(Boolean).join(", ")}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" disabled={busy === job.id} onClick={() => setEditing(job.id)}>Edit</Button>
                  {job.status === "open" ? (
                    <>
                      <Button variant="secondary" disabled={busy === job.id} onClick={() => change(job, { isPublic: job.isPublic === false })}>
                        {job.isPublic === false ? "Show to candidates" : "Hide"}
                      </Button>
                      <Button variant="secondary" disabled={busy === job.id} onClick={() => change(job, { status: "closed" })}>Close job</Button>
                    </>
                  ) : (
                    <Button disabled={busy === job.id} onClick={() => change(job, { status: "open", isPublic: true })}>{job.status === "draft" ? "Post job" : "Reopen"}</Button>
                  )}
                </div>
              </div>
            </article>
          ),
        )}
        {next && <Button variant="secondary" onClick={() => load(next)}>Show more</Button>}
      </div>
    </div>
  );
}
