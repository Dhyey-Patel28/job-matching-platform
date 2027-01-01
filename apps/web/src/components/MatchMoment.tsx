"use client";

import { useEffect, useRef } from "react";
import Button from "./ui/Button";
import WindowArt from "./ui/WindowArt";

export type Side = { kind: "job" | "candidate"; seed: string; title: string; detail?: string };

function Lit({ side, delay }: { side: Side; delay: number }) {
  return (
    <div className="w-[40vw] max-w-72">
      <div className="match-window h-32 overflow-hidden rounded-card sm:h-44" style={{ animationDelay: `${delay}ms` }}>
        <WindowArt kind={side.kind} seed={side.seed} about={`${side.detail ?? ""} ${side.title}`} className="h-full w-full" />
      </div>
      <p className="mt-3 line-clamp-2 text-lg font-bold leading-tight [overflow-wrap:anywhere]">{side.title}</p>
      {side.detail && <p className="mt-0.5 line-clamp-2 text-white/80">{side.detail}</p>}
    </div>
  );
}

const bulbs = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return { x: 20 + t * 560, y: 14 + 4 * 46 * t * (1 - t) }; });

/** The moment the app is about: both windows light up, then the string between them. */
export default function MatchMoment({ mine, theirs, onChat, onClose }: { mine: Side; theirs: Side; onChat: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="match-title" onClose={onClose} className="dusk dusk-deep m-0 h-dvh max-h-none w-screen max-w-none p-5 text-white">
      <div className="grid min-h-full place-content-center justify-items-center text-center">
        <h2 id="match-title" className="type-poster text-[clamp(3rem,11vw,6.5rem)]">You both said yes</h2>
        <div className="mt-8 w-full max-w-[38rem]" aria-hidden="true">
          <svg viewBox="0 0 600 76" className="w-full overflow-visible">
            <path d="M0 0L20 14Q300 106 580 14L600 0" fill="none" stroke="#0b0d28" strokeWidth="2.500" />
            {bulbs.map(({ x, y }, i) => (
              <g key={i} transform={`translate(${x} ${y + 5})`}>
                <circle r="5" fill="#3a2f4d" />
                <g className="match-bulb" style={{ animationDelay: `${1100 + i * 85}ms` }}><circle r="15" fill="#ffc766" opacity=".28" /><circle r="5.500" fill="#ffe9b0" /></g>
              </g>
            ))}
          </svg>
          <div className="mt-2 flex justify-between gap-6"><Lit side={mine} delay={200} /><Lit side={theirs} delay={650} /></div>
        </div>
        <p className="mt-8 max-w-[36ch] text-pretty text-lg font-semibold">Now you can talk. Someone has to write first.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button size="lg" variant="accent" autoFocus onClick={onChat}>Say hello</Button>
          <Button size="lg" variant="secondary" onClick={() => dialog.current?.close()}>Keep looking</Button>
        </div>
      </div>
    </dialog>
  );
}
