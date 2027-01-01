"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useSession, type Match } from "@/components/AppShell";
import Conversation from "@/components/Conversation";
import WindowArt from "@/components/ui/WindowArt";
import Button from "@/components/ui/Button";

const when = (iso: string) => {
  const date = new Date(iso);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(undefined, today ? { hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric" });
};

function Row({ match, here }: { match: Match; here: boolean }) {
  const last = match.lastMessage;
  const unread = !here && match.unreadCount > 0;
  return (
    <li>
      <Link
        href={`/matches?chat=${match.id}`}
        aria-current={here ? "true" : undefined}
        className={`flex min-h-20 items-center gap-3.5 px-4 py-3 ${here ? "bg-lamp/30" : "hover:bg-mist"}`}
      >
        <WindowArt seed={match.otherUser.name} kind={match.otherUser.hiring ? "job" : "candidate"} about={match.job.title} close className="h-13 w-16 shrink-0 rounded-lg" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-bold">{match.otherUser.name}</span>
            {last && <span className={`shrink-0 text-sm ${here ? "" : "text-ink-soft"}`}>{when(last.createdAt)}</span>}
          </span>
          <span className={`block truncate text-sm ${here ? "" : "text-ink-soft"}`}>{match.job.title}</span>
          <span className={`block truncate text-sm ${unread ? "font-bold" : ""}`}>
            {last ? `${last.senderId === match.otherUser.id ? "" : "You: "}${last.body}` : "Say hello"}
          </span>
        </span>
        {unread && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-coral px-1.5 text-sm font-bold">{match.unreadCount}<span className="sr-only"> unread</span></span>}
      </Link>
    </li>
  );
}

function Matches() {
  const { matches, matchesError, refreshMatches } = useSession();
  const id = useSearchParams().get("chat");
  const open = matches?.find((m) => m.id === id);

  if (!matches) {
    return matchesError ? (
      <div role="alert" className="m-auto p-6 text-center">
        <p className="text-lg font-semibold">{matchesError}</p>
        <Button className="mt-5" onClick={refreshMatches}>Try again</Button>
      </div>
    ) : <p role="status" className="m-auto p-6 text-ink-soft">Loading your matches…</p>;
  }
  if (!matches.length) {
    return (
      <div className="m-auto max-w-[26rem] p-6 text-center">
        <h1 className="type-poster text-[clamp(2.5rem,9vw,4rem)]">No matches yet</h1>
        <p className="mt-5 text-pretty text-lg text-ink-soft">When you like someone and they like you back, your chat opens here.</p>
        <Link href="/discover" className="mt-6 inline-flex min-h-13 items-center rounded-control bg-ink px-6 font-semibold text-white hover:bg-[#22345c]">Start looking</Link>
      </div>
    );
  }
  return (
    <div className="mx-auto grid h-[calc(100dvh-4rem-2px)] w-full max-w-6xl grid-cols-1 max-md:h-[calc(100dvh-8rem-4px-env(safe-area-inset-bottom))] md:grid-cols-[21rem_minmax(0,1fr)]">
      <div className={`flex min-h-0 min-w-0 flex-col bg-white md:border-x md:border-line ${id ? "max-md:hidden" : ""}`}>
        <h1 className="type-poster px-4 pb-4 pt-6 text-4xl">Matches</h1>
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto border-t border-line">
          {matches.map((match) => <Row key={match.id} match={match} here={match.id === id} />)}
        </ul>
      </div>
      {open ? (
        <Conversation key={open.id} match={open} />
      ) : (
        <div className={`grid place-content-center p-6 text-center ${id ? "" : "max-md:hidden"}`}>
          <p className="text-lg text-ink-soft">{id ? "We couldn’t find that match." : "Pick a match to open the chat."}</p>
          {id && <Link href="/matches" className="mt-3 font-semibold underline underline-offset-4">See all matches</Link>}
        </div>
      )}
    </div>
  );
}

export default function MatchesPage() {
  return <Suspense><Matches /></Suspense>;
}
