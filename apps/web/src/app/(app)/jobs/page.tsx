"use client";

import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { isHiring, useSession } from "@/components/AppShell";
import type { Job } from "@/components/JobCard";
import WindowArt from "@/components/ui/WindowArt";
import Button from "@/components/ui/Button";
import { Choice, Field, Notice, PayFields, TextArea, toAmount, type PayDraft } from "@/components/ui/Field";
import SkillPicker from "@/components/ui/SkillPicker";
import { api } from "@/lib/api";
import { payText } from "@/lib/fit";

const types = ["Full-time", "Part-time", "Contract", "Internship"] as const;
const places = ["On-site", "Hybrid", "Remote"] as const;
type Draft = {
  title: string; description: string; location: string; employmentType: (typeof types)[number]; remoteType: (typeof places)[number]; tags: string[];
  pay: PayDraft; schedule: string; startDate: string; experience: string; benefits: string;
};

const toDraft = (job?: Job): Draft => ({
  title: job?.title ?? "",
  description: job?.summary ?? "",
  location: job?.location ?? "",
  employmentType: types.find((t) => t === job?.employmentType) ?? "Full-time",
  remoteType: places.find((p) => p === job?.remoteType) ?? "On-site",
  tags: job?.tags ?? [],
  pay: { min: String(job?.payMin ?? ""), max: String(job?.payMax ?? ""), per: job?.payPer ?? "hour" },
  schedule: job?.schedule ?? "",
  startDate: job?.startDate ?? "",
  experience: job?.experience ?? "",
  benefits: job?.benefits ?? "",
});

/** What the form holds, in the shape the server stores. */
const toBody = ({ pay, ...draft }: Draft) => ({
  ...draft,
  payMin: toAmount(pay.min),
  payMax: toAmount(pay.max),
  payPer: pay.min.trim() ? pay.per : null,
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
      let body: object = { ...toBody(draft), status };
      if (job) {
        const [before, after] = [toBody(toDraft(job)), toBody(draft)];
        const differs = (k: keyof typeof after) => String(after[k]) !== String(before[k]);
        const pay = ["payMin", "payMax", "payPer"] as const;
        const payChanged = pay.some(differs); // The three are saved together.
        const changed = Object.fromEntries(
          (Object.keys(after) as (keyof typeof after)[]).filter((k) => ((pay as readonly string[]).includes(k) ? payChanged : differs(k))).map((k) => [k, after[k]]),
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
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); void send(job ? undefined : "open"); }} className="space-y-5 rounded-card bg-white p-5 shadow-card sm:p-8">
      <h2 className="type-title text-2xl">{job ? "Edit job" : "New job"}</h2>
      <Field label="Job title" required maxLength={160} autoFocus value={draft.title} onChange={(e) => set("title", e.target.value)} />
      <TextArea label="What the work is" maxLength={12000} hint="Say what a normal day looks like." value={draft.description} onChange={(e) => set("description", e.target.value)} />
      <Field label="Where" maxLength={160} placeholder="City, or remote" value={draft.location} onChange={(e) => set("location", e.target.value)} />
      <Choice legend="Where the work happens" name="place" value={draft.remoteType} onChange={(p) => set("remoteType", p)} options={places.map((p) => [p, p])} />
      <PayFields name="pay" labels={["Pay from ($)", "Up to ($, optional)"]} required={!job || job.status === "open"} value={draft.pay} onChange={(pay) => set("pay", pay)} />
      <Choice legend="Type" name="type" value={draft.employmentType} onChange={(t) => set("employmentType", t)} options={types.map((t) => [t, t])} />
      <Field label="Days and hours" maxLength={160} placeholder="Mon to Fri, 7am to 3pm" value={draft.schedule} onChange={(e) => set("schedule", e.target.value)} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Start date" maxLength={80} placeholder="Right away" value={draft.startDate} onChange={(e) => set("startDate", e.target.value)} />
        <Field label="Experience needed" maxLength={160} placeholder="None, we train you" value={draft.experience} onChange={(e) => set("experience", e.target.value)} />
      </div>
      <TextArea label="Benefits" rows={2} maxLength={400} placeholder="Health insurance, paid time off, free meals…" value={draft.benefits} onChange={(e) => set("benefits", e.target.value)} />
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
        <p className="mt-4 max-w-[44ch] text-lg text-ink-soft">Candidates see your company on every job, so add your company details first.</p>
        <Link href="/profile?also=hiring" className="mt-6 inline-flex min-h-13 items-center rounded-control bg-ink px-6 font-semibold text-white hover:bg-[#22345c]">Add company details</Link>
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
            <article key={job.id} className="flex overflow-hidden rounded-card bg-white shadow-card">
              <div className="relative w-20 shrink-0 self-stretch overflow-hidden sm:w-36" style={{ "--pass": stateOf(job) === "Open" ? 0 : 1 } as CSSProperties}><WindowArt seed={job.company} kind="job" about={`${job.title} ${job.company}`} close className="absolute inset-0 h-full w-full" /></div>
              <div className="min-w-0 flex-1 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="type-title min-w-0 text-xl [overflow-wrap:anywhere]">{job.title}</h2>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${stateOf(job) === "Open" ? "bg-like text-white" : "bg-mist"}`}>{stateOf(job)}</span>
                </div>
                <p className="mt-1.5 text-ink-soft">{[job.location, job.employmentType, payText(job)].filter(Boolean).join(", ")}</p>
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
