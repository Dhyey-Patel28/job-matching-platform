"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { needsBadge, useSession, type CandidateProfile, type EmployerProfile, type Profile } from "@/components/AppShell";
import CandidateCard from "@/components/CandidateCard";
import JobCard from "@/components/JobCard";
import Button from "@/components/ui/Button";
import { Choice, Field, Notice, TextArea } from "@/components/ui/Field";
import SkillPicker from "@/components/ui/SkillPicker";
import { api, toSkills } from "@/lib/api";

const noCandidate: CandidateProfile = { fullName: "", headline: "", location: "", interests: "", resumeUrl: "" };
const noEmployer: EmployerProfile = { companyName: "", roleTitle: "", location: "", website: "", hiringFor: "" };

export default function ProfilePage() {
  const { profile, setProfile, explain } = useSession();
  const router = useRouter();
  const first = needsBadge(profile);
  const [mode, setMode] = useState(profile.profileMode);
  const [candidate, setCandidate] = useState(profile.candidate ?? noCandidate);
  const [employer, setEmployer] = useState(profile.employer ?? noEmployer);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = () => { setDirty(true); setSaved(false); };
  const editCandidate = (key: keyof CandidateProfile) => (value: string) => { setCandidate((c) => ({ ...c, [key]: value })); touch(); };
  const editEmployer = (key: keyof EmployerProfile) => (value: string) => { setEmployer((c) => ({ ...c, [key]: value })); touch(); };

  const looking = mode !== "employer";
  const hiring = mode !== "candidate";

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api<{ profile: Profile }>("/api/profile", {
        body: { profileMode: mode, candidate: looking ? candidate : null, employer: hiring ? employer : null },
      });
      setProfile(data.profile);
      setDirty(false);
      setSaved(true);
      if (first) router.push(mode === "employer" ? "/jobs" : "/discover");
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-x-16 gap-y-10 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1fr_18.5rem]">
      <form onSubmit={save} className="min-w-0 max-w-2xl">
        <h1 className="type-poster text-[clamp(2.25rem,7vw,3.75rem)]">{first ? "Fill in your badge" : "Your badge"}</h1>
        <p className="mt-4 text-lg text-ink-soft">This is what the other side sees before they decide.</p>

        <div className="mt-8">
          <Choice legend="What are you here for?" name="mode" value={mode} onChange={(m) => { setMode(m); touch(); }} options={[["candidate", "Finding work"], ["employer", "Hiring"], ["both", "Both"]]} />
        </div>

        {looking && (
          <section aria-label="Your candidate badge" className="mt-10 space-y-5 border-t-8 border-ink pt-6">
            {hiring && <h2 className="type-badge text-2xl">Finding work</h2>}
            <Field label="Name" autoComplete="name" required maxLength={120} value={candidate.fullName} onChange={(e) => editCandidate("fullName")(e.target.value)} />
            <Field label="What you do" maxLength={200} placeholder="Line cook, web developer, nurse…" value={candidate.headline} onChange={(e) => editCandidate("headline")(e.target.value)} />
            <Field label="Where you are" maxLength={160} placeholder="City, or remote" value={candidate.location} onChange={(e) => editCandidate("location")(e.target.value)} />
            <SkillPicker label="What you’re good at" value={toSkills(candidate.interests)} onChange={(skills) => editCandidate("interests")(skills.join(", "))} />
            <Field label="Résumé link (optional)" type="url" maxLength={2048} placeholder="https://" value={candidate.resumeUrl} onChange={(e) => editCandidate("resumeUrl")(e.target.value)} />
          </section>
        )}

        {hiring && (
          <section aria-label="Your employer badge" className="mt-10 space-y-5 border-t-8 border-lanyard pt-6">
            {looking && <h2 className="type-badge text-2xl">Hiring</h2>}
            <Field label="Company" autoComplete="organization" required maxLength={120} value={employer.companyName} onChange={(e) => editEmployer("companyName")(e.target.value)} />
            <Field label="Your role there" maxLength={120} autoComplete="organization-title" value={employer.roleTitle} onChange={(e) => editEmployer("roleTitle")(e.target.value)} />
            <Field label="Where the company is" maxLength={160} value={employer.location} onChange={(e) => editEmployer("location")(e.target.value)} />
            <Field label="Website (optional)" type="url" maxLength={2048} placeholder="https://" value={employer.website} onChange={(e) => editEmployer("website")(e.target.value)} />
            <TextArea label="Who you’re looking for" rows={3} maxLength={2000} value={employer.hiringFor} onChange={(e) => editEmployer("hiringFor")(e.target.value)} />
          </section>
        )}

        <div className="mt-8 space-y-4">
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" disabled={busy || (!dirty && !first)}>{busy ? "Saving…" : first ? "Save my badge" : "Save changes"}</Button>
            <p role="status" className="font-medium text-like">{saved && "Saved"}</p>
          </div>
        </div>
      </form>

      <aside aria-label="Preview of your badge" className="max-lg:hidden">
        <div className="sticky top-16 -mt-12">
          {looking && (
            <div>
              <div aria-hidden="true" className="mx-auto h-16 w-6 bg-ink" />
              <div className="h-[25rem]">
                <CandidateCard candidate={{ id: "me", name: candidate.fullName || "Your name", headline: candidate.headline || "What you do", location: candidate.location || "Where you are", interests: candidate.interests }} />
              </div>
            </div>
          )}
          {hiring && !looking && (
            <div>
              <div aria-hidden="true" className="mx-auto h-16 w-6 bg-lanyard" />
              <div className="h-[25rem]">
                <JobCard job={{ id: "me", title: "Your job goes here", company: employer.companyName || "Your company", location: employer.location || "Where it is" }} />
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
