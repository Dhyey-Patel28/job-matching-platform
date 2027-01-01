"use client";

import { useEffect, useRef } from "react";
import BadgeArt from "./ui/BadgeArt";
import Button from "./ui/Button";

export type Side = { kind: "job" | "candidate"; seed: string; title: string; detail?: string };

function MiniBadge({ side, className }: { side: Side; className: string }) {
  return (
    <div className={`w-40 overflow-hidden rounded-badge bg-white text-left shadow-badge sm:w-52 ${className}`}>
      <div className={`h-6 ${side.kind === "job" ? "bg-lanyard" : "bg-ink"}`} />
      <BadgeArt seed={side.seed} kind={side.kind} columns={6} rows={2} className="h-16 w-full" />
      <div className="min-h-28 p-4">
        <p className="type-badge line-clamp-3 text-xl [overflow-wrap:anywhere]">{side.title}</p>
        {side.detail && <p className="mt-1 line-clamp-2 text-sm font-medium text-ink-soft">{side.detail}</p>}
      </div>
    </div>
  );
}

/** The one loud moment in the app: both badges slide together and get stamped. */
export default function MatchMoment({ mine, theirs, onChat, onClose }: { mine: Side; theirs: Side; onChat: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="match-title" onClose={onClose} className="m-0 h-dvh max-h-none w-screen max-w-none bg-coral p-5 text-ink">
      <div className="grid min-h-full place-content-center justify-items-center text-center">
        <h2 id="match-title" className="type-poster match-title text-[clamp(3.25rem,15vw,8.5rem)]">It’s a match</h2>
        <div className="relative my-8 flex justify-center" aria-hidden="true">
          <MiniBadge side={mine} className="match-left" />
          <MiniBadge side={theirs} className="match-right -ml-6" />
        </div>
        <p className="max-w-[36ch] text-pretty text-lg font-semibold">You and {theirs.title} both said yes. Someone has to write first.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button size="lg" autoFocus onClick={onChat}>Say hello</Button>
          <Button size="lg" variant="secondary" onClick={() => dialog.current?.close()}>Keep looking</Button>
        </div>
      </div>
    </dialog>
  );
}
