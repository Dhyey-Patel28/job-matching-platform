"use client";

import { useEffect, useState } from "react";
import SwipeDeck, { type SwipeDirection } from "./SwipeDeck";
import JobCard, { type Job } from "./JobCard";
import CandidateCard, { type Candidate } from "./CandidateCard";
import ChatDock from "./ChatDock";

type Tab = "jobs" | "candidates";

function Deck({
  tab,
  onMatch,
}: {
  tab: Tab;
  onMatch: (match: string) => void;
}) {
  const [items, setItems] = useState<(Job | Candidate)[]>([]);
  const [cursor, setCursor] = useState("");
  const [next, setNext] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    async function load() {
      const params = cursor ? "?cursor=" + encodeURIComponent(cursor) : "";
      const res = await fetch("/api/" + tab + params);
      const data = await res.json();
      if (!res.ok || !Array.isArray(data[tab]))
        throw new Error(data.error || "Could not load " + tab);
      if (active) {
        setItems(data[tab]);
        setNext(data.nextCursor);
      }
    }
    load()
      .catch((err) => {
        if (active)
          setError(
            err instanceof Error ? err.message : "Could not load cards.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, cursor, retry]);

  async function save(direction: SwipeDirection, item: Job | Candidate) {
    const response = await fetch("/api/swipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: tab === "jobs" ? "job" : "candidate",
        targetId: item.id,
        direction,
      }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok)
      throw new Error(data?.error || "Could not save swipe.");
    // A retry after a lost response can return the match created by the first request.
    if (data.matchId && (data.matchCreated || data.conversationId)) onMatch(data.matchId);
  }

  if (loading)
    return (
      <p role="status" className="text-white">
        Loading {tab}…
      </p>
    );
  if (error)
    return (
      <p role="alert" className="rounded-xl bg-white p-4 text-gray-900">
        {error}{" "}
        <button className="underline" onClick={() => setRetry((n) => n + 1)}>
          Try again
        </button>
      </p>
    );
  return (
    <SwipeDeck
      key={cursor}
      items={items}
      onSwipe={save}
      width="min(100%, 60ch)"
      showButtons
      emptyState={
        <div className="grid h-full place-content-center gap-4 text-gray-900">
          {next ? (
            <button
              className="rounded-lg bg-slate-900 p-3 text-white"
              onClick={() => setCursor(next)}
            >
              More {tab}
            </button>
          ) : (
            <p>No new {tab} right now. Check back later.</p>
          )}
        </div>
      }
      renderItem={(item) =>
        "title" in item ? (
          <JobCard job={item} />
        ) : (
          <CandidateCard candidate={item} />
        )
      }
    />
  );
}

export default function DiscoverView({
  profileMode,
  onLogout,
  onEditProfile,
}: {
  profileMode: "candidate" | "employer" | "both";
  onLogout: () => void;
  onEditProfile: () => void;
}) {
  const [tab, setTab] = useState<Tab>(
    profileMode === "employer" ? "candidates" : "jobs",
  );
  const [match, setMatch] = useState<string | null>(null);
  const [chat, setChat] = useState<string | null>(null);

  return (
    <div className="mx-auto grid h-[100dvh] max-w-6xl grid-rows-[auto_1fr_auto] gap-3 px-4 py-4">
      <header className="flex flex-wrap items-center justify-center gap-3 text-sm text-white">
        {profileMode === "both" ? (
          (["jobs", "candidates"] as const).map((t) => (
            <button
              key={t}
              className="rounded-full px-3 py-2 capitalize aria-pressed:bg-white aria-pressed:text-slate-950"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))
        ) : (
          <span>Discover {tab}</span>
        )}
        <button
          className="rounded-full border px-3 py-2"
          onClick={onEditProfile}
        >
          Edit profile
        </button>
        <ChatDock initialMatchId={chat} onClose={() => setChat(null)} />
        <button
          className="rounded-full bg-white px-3 py-2 text-gray-900"
          onClick={onLogout}
        >
          Logout
        </button>
      </header>
      <div className="flex min-h-0 items-start justify-center pt-2">
        <Deck key={tab} tab={tab} onMatch={setMatch} />
      </div>
      <footer className="text-center text-sm text-white">
        Swipe right to like or left to pass.
      </footer>
      {match && (
        <dialog
          aria-labelledby="match-title"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setMatch(null)}
          className="m-auto rounded-3xl bg-white p-8 text-center text-slate-950 backdrop:bg-slate-950/60"
        >
          <h2 id="match-title" className="text-2xl font-bold">
            It’s a match!
          </h2>
          <p className="my-3">
            You both liked each other. Start a conversation.
          </p>
          <button
            className="rounded-xl bg-slate-900 px-4 py-3 text-white"
            onClick={() => {
              setChat(match);
              setMatch(null);
            }}
          >
            Open chat
          </button>
          <button className="ml-3 p-3" onClick={() => setMatch(null)}>
            Keep swiping
          </button>
        </dialog>
      )}
    </div>
  );
}
