"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { isHiring, isLooking, needsProfile, useSession } from "@/components/AppShell";
import CandidateCard, { type Candidate } from "@/components/CandidateCard";
import JobCard, { type Job } from "@/components/JobCard";
import SafetyDialog, { MoreButton, type SafetyTarget } from "@/components/SafetyDialog";
import MatchMoment, { type Side } from "@/components/MatchMoment";
import SwipeDeck, { type SwipeDirection } from "@/components/SwipeDeck";
import Button from "@/components/ui/Button";
import { Choice } from "@/components/ui/Field";
import type { PersonSide } from "@/lib/fit";
import { chatHref, chatNames } from "@/lib/chats";
import { api, toSkills } from "@/lib/api";

type Tab = "jobs" | "candidates";
type Item = Job | Candidate;
const isJob = (item: Item): item is Job => "title" in item;
const nameOf = (item: Item) => (isJob(item) ? `${item.title} at ${item.company}` : item.name);

function Deck({ tab, onMatch }: { tab: Tab; onMatch: (match: { id: string; theirs: Side }) => void }) {
  const { profile, visiting, explain, refreshMatches } = useSession();
  const [items, setItems] = useState<Item[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Your own open jobs, so each person can be compared with real work. The deck is fine without them.
  const [jobs, setJobs] = useState<Job[]>([]);
  useEffect(() => {
    if (tab === "candidates") api<{ jobs: Job[] }>("/api/my-jobs").then((data) => setJobs(data.jobs.filter((job) => job.status === "open")), () => {});
  }, [tab]);

  const load = useCallback(async (cursor?: string | null) => {
    setError("");
    setItems(null);
    try {
      const data = await api<{ jobs?: Job[]; candidates?: Candidate[]; nextCursor: string | null }>(
        `/api/${tab}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
      );
      setItems(data[tab] ?? []);
      setNext(data.nextCursor);
    } catch (failure) {
      setError(explain(failure));
    }
  }, [explain, tab]);
  useEffect(() => void load(), [load]);

  const empty = items?.length === 0;
  useEffect(() => { if (empty && next) void load(next); }, [empty, next, load]);

  const swipe = useCallback(async (direction: SwipeDirection, item: Item) => {
    const data = await api<{ matchId: string | null; matchCreated: boolean; conversationId: string | null }>("/api/swipes", {
      body: { targetType: isJob(item) ? "job" : "candidate", targetId: item.id, direction },
    });
    // A retry after a lost reply returns the match the first request made.
    if (direction === "right" && data.matchId && (data.matchCreated || data.conversationId)) {
      onMatch({
        id: data.matchId,
        theirs: isJob(item)
          ? { kind: "job", seed: item.company, title: item.company, detail: item.title }
          : { kind: "candidate", seed: item.name, title: item.name, detail: item.headline },
      });
    }
  }, [onMatch]);
  const [safety, setSafety] = useState<SafetyTarget | null>(null);
  const targetOf = (item: Item): SafetyTarget | null =>
    !isJob(item) ? { userId: item.id, name: item.name } : item.employerId ? { userId: item.employerId, name: item.company, job: item } : null;
  const hide = (userId: string) => setItems((list) => list?.filter((item) => targetOf(item)?.userId !== userId) ?? null);
  const drop = useCallback((item: Item) => setItems((list) => list?.filter((i) => i.id !== item.id) ?? null), []);

  if (error) {
    return (
      <div role="alert" className="m-auto max-w-[36ch] text-center text-white">
        <p className="text-lg font-semibold">{error}</p>
        <Button className="mt-5" onClick={() => load()}>Try again</Button>
      </div>
    );
  }
  if (!items || (empty && next)) return <p role="status" className="m-auto font-semibold text-white">Finding {tab}…</p>;
  if (empty) {
    return (
      <div className="m-auto max-w-[24rem] text-center text-white">
        <h2 className="type-poster text-[clamp(2.25rem,8vw,3.5rem)]">That’s all for now</h2>
        <p className="mt-5 text-pretty text-lg font-medium">
          {tab === "jobs" ? "No new jobs right now. New ones show up here as employers post them." : "No new candidates right now. Meanwhile, an open job lets people find you first."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button variant="accent" onClick={() => load()}>Check again</Button>
          {tab === "candidates" && <Link href="/jobs" className="inline-flex min-h-11 items-center rounded-control border border-ink/25 bg-white px-4 text-sm font-semibold text-ink hover:border-ink">See your jobs</Link>}
        </div>
      </div>
    );
  }
  const me: PersonSide | undefined = isLooking(profile) && profile.candidate ? { ...profile.candidate, skills: toSkills(profile.candidate.interests) } : undefined;
  return (
    <>
    <SwipeDeck
      items={items}
      name={nameOf}
      explain={explain}
      onSwipe={swipe}
      onDone={drop}
      menu={(item) => {
        const target = targetOf(item);
        return target && <MoreButton name={target.name} onClick={() => setSafety(target)} className="bg-[#0a1230]/60 text-white hover:bg-[#0a1230]/85 focus-visible:outline-white focus-visible:-outline-offset-4" />;
      }}
      footer={!visiting && !(isHiring(profile) && isLooking(profile)) && (
        <p className="text-center">
          <Link href={isLooking(profile) ? "/profile?also=hiring" : "/profile?also=looking"} className="inline-flex min-h-11 items-center px-3 text-sm font-semibold underline underline-offset-4">
            {isLooking(profile) ? "Hiring too? Post a job" : "Looking for work too?"}
          </Link>
        </p>
      )}
      render={(item) => (isJob(item) ? <JobCard readable job={item} me={me} /> : <CandidateCard readable candidate={item} jobs={jobs} />)}
    />
    {safety && <SafetyDialog target={safety} onBlocked={() => { hide(safety.userId); void refreshMatches(); }} onClose={() => setSafety(null)} />}
    </>
  );
}

export default function DiscoverPage() {
  const { profile, matches, refreshMatches } = useSession();
  const router = useRouter();
  const both = isHiring(profile) && isLooking(profile);
  const [tab, setTab] = useState<Tab>(isLooking(profile) ? "jobs" : "candidates");
  const [match, setMatch] = useState<{ id: string; theirs: Side } | null>(null);

  if (needsProfile(profile)) return null; // The shell is on its way to the profile page.

  const mine: Side = match?.theirs.kind === "candidate"
    ? { kind: "job", seed: profile.employer?.companyName ?? "", title: profile.employer?.companyName ?? "You", detail: profile.employer?.hiringFor }
    : { kind: "candidate", seed: profile.candidate?.fullName ?? "", title: profile.candidate?.fullName ?? "You", detail: profile.candidate?.headline };

  return (
    <div className="flex flex-1 flex-col items-center dusk overflow-hidden px-4 pb-5">
      <h1 className="sr-only">Discover {tab}</h1>
      {both && (
        <div className="relative z-10 w-full max-w-[26rem] pt-4 text-ink">
          <Choice hideLegend legend="Show me" name="tab" value={tab} onChange={setTab} options={[["jobs", "Jobs"], ["candidates", "Candidates"]]} />
        </div>
      )}
      <Deck key={tab} tab={tab} onMatch={(m) => { setMatch(m); void refreshMatches(); }} />
      {match && <MatchMoment mine={mine} theirs={match.theirs} onChat={() => router.push(chatHref(chatNames(matches ?? []).get(match.id) ?? match.id))} onClose={() => setMatch(null)} />}
    </div>
  );
}
