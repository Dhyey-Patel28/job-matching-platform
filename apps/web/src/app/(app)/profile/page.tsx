"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { needsProfile, useSession, type CandidateProfile, type EmployerProfile, type Profile } from "@/components/AppShell";
import CandidateCard from "@/components/CandidateCard";
import JobCard from "@/components/JobCard";
import Button from "@/components/ui/Button";
import { Choice, Field, Notice, PayFields, TextArea, toAmount } from "@/components/ui/Field";
import SkillPicker from "@/components/ui/SkillPicker";
import { api, toSkills } from "@/lib/api";

const noCandidate: CandidateProfile = { fullName: "", headline: "", location: "", interests: "", resumeUrl: "", about: "", pastWork: "", availability: "", payMin: null, payPer: null };
const noEmployer: EmployerProfile = { companyName: "", roleTitle: "", location: "", website: "", hiringFor: "" };

function ProfileForm() {
  const { profile, setProfile, explain } = useSession();
  const router = useRouter();
  const first = needsProfile(profile);
  // "Hiring too?" links land here with the other side already open.
  const also = useSearchParams().get("also");
  const adding = (also === "hiring" && profile.profileMode === "candidate") || (also === "looking" && profile.profileMode === "employer");
  const [mode, setMode] = useState(adding ? "both" : profile.profileMode);
  const [facing, setFacing] = useState<"candidate" | "employer">(also === "hiring" || profile.profileMode === "employer" ? "employer" : "candidate");
  const [candidate, setCandidate] = useState(profile.candidate ?? noCandidate);
  const [employer, setEmployer] = useState(profile.employer ?? noEmployer);
  const [pay, setPay] = useState({ min: String(profile.candidate?.payMin ?? ""), max: "", per: profile.candidate?.payPer ?? ("hour" as const) });
  const [dirty, setDirty] = useState(adding);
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
  const editCandidate = (key: keyof CandidateProfile) => (value: string) => { setCandidate((c) => ({ ...c, [key]: value })); setFacing("candidate"); touch(); };
  const editEmployer = (key: keyof EmployerProfile) => (value: string) => { setEmployer((c) => ({ ...c, [key]: value })); setFacing("employer"); touch(); };

  const looking = mode !== "employer";
  const hiring = mode !== "candidate";
  const shown = { ...candidate, payMin: toAmount(pay.min), payPer: pay.min.trim() ? pay.per : null };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api<{ profile: Profile }>("/api/profile", {
        body: { profileMode: mode, candidate: looking ? shown : null, employer: hiring ? employer : null },
      });
      setProfile(data.profile);
      setDirty(false);
      setSaved(true);
      if (adding && also === "hiring") router.push("/jobs");
      else if (first) router.push(mode === "employer" ? "/jobs" : "/discover");
    } catch (failure) {
      setError(explain(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-x-16 gap-y-10 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1fr_24rem]">
      <form onSubmit={save} className="min-w-0 max-w-2xl">
        <h1 className="type-poster text-[clamp(2.25rem,7vw,3.75rem)]">{first ? "Tell people who you are" : "Your profile"}</h1>
        <p className="mt-4 text-lg text-ink-soft">This is what the other side sees before they decide.</p>
        {!first && <Link href="/settings" className="mt-4 inline-flex min-h-11 items-center rounded-control border border-ink/25 bg-white px-4 text-sm font-semibold hover:border-ink">Account settings</Link>}

        <div className="mt-8">
          <Choice legend="What are you here for?" name="mode" value={mode} onChange={(m) => { setMode(m); touch(); }} options={[["candidate", "Finding work"], ["employer", "Hiring"], ["both", "Both"]]} />
        </div>

        {looking && (
          <section aria-label="Finding work" className="mt-10 space-y-5 border-t border-line pt-8">
            {hiring && <h2 className="type-title text-2xl">Finding work</h2>}
            <Field label="Name" autoComplete="name" required maxLength={120} value={candidate.fullName} onChange={(e) => editCandidate("fullName")(e.target.value)} />
            <Field label="What you do" maxLength={200} placeholder="Line cook, web developer, nurse…" value={candidate.headline} onChange={(e) => editCandidate("headline")(e.target.value)} />
            <Field label="Where you are" maxLength={160} placeholder="City, or remote" value={candidate.location} onChange={(e) => editCandidate("location")(e.target.value)} />
            <TextArea label="A line or two about you" rows={3} maxLength={600} placeholder="What you like doing, and what people can count on you for." value={candidate.about} onChange={(e) => editCandidate("about")(e.target.value)} />
            <SkillPicker label="What you’re good at" value={toSkills(candidate.interests)} onChange={(skills) => editCandidate("interests")(skills.join(", "))} />
            <TextArea label="Work so far" rows={3} maxLength={600} placeholder={"Line cook, Harbor Grill, 3 years\nPrep cook, school kitchen, 1 year"} value={candidate.pastWork} onChange={(e) => editCandidate("pastWork")(e.target.value)} />
            <Field label="When you can work" maxLength={160} placeholder="Weekday mornings, from next month" value={candidate.availability} onChange={(e) => editCandidate("availability")(e.target.value)} />
            <PayFields name="candidate-pay" labels={["Pay you want, from ($, employers see this)"]} value={pay} onChange={(next) => { setPay(next); setFacing("candidate"); touch(); }} />
            <Field label="Résumé link (optional)" type="url" maxLength={2048} placeholder="https://" value={candidate.resumeUrl} onChange={(e) => editCandidate("resumeUrl")(e.target.value)} />
          </section>
        )}

        {hiring && (
          <section aria-label="Hiring" className="mt-10 space-y-5 border-t border-line pt-8">
            {looking && <h2 className="type-title text-2xl">Hiring</h2>}
            <Field label="Company" autoComplete="organization" required maxLength={120} value={employer.companyName} onChange={(e) => editEmployer("companyName")(e.target.value)} />
            <Field label="Your role there" maxLength={120} autoComplete="organization-title" value={employer.roleTitle} onChange={(e) => editEmployer("roleTitle")(e.target.value)} />
            <Field label="Where the company is" maxLength={160} value={employer.location} onChange={(e) => editEmployer("location")(e.target.value)} />
            <Field label="Website (optional)" type="url" maxLength={2048} placeholder="https://" value={employer.website} onChange={(e) => editEmployer("website")(e.target.value)} />
            <TextArea label="What the company does" rows={3} maxLength={2000} value={employer.hiringFor} onChange={(e) => editEmployer("hiringFor")(e.target.value)} />
          </section>
        )}

        <div className="mt-8 space-y-4">
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" disabled={busy || (!dirty && !first)}>{busy ? "Saving…" : first ? "Save and continue" : "Save changes"}</Button>
            <p role="status" className="font-medium text-like">{saved && "Saved"}</p>
          </div>
        </div>
      </form>

      <aside aria-label="How others see you" className="max-lg:hidden">
        <div className="sticky top-24">
          <p className="mb-3 text-sm font-semibold">How others see you</p>
          <div className="h-[min(40rem,calc(100dvh-10rem))]">
            {looking && (facing === "candidate" || !hiring) ? (
              <CandidateCard readable candidate={{ ...shown, id: "me", name: candidate.fullName || "Your name", headline: candidate.headline || "What you do", location: candidate.location || "Where you are" }} />
            ) : (
              <JobCard readable job={{ id: "me", title: "Your job goes here", company: employer.companyName || "Your company", location: employer.location || "Where it is", summary: employer.hiringFor }} />
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default function ProfilePage() {
  return <Suspense><ProfileForm /></Suspense>;
}
