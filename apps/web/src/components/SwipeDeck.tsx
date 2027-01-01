"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Button from "./ui/Button";

export type SwipeDirection = "left" | "right";

const interactive = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest("a, button, input, select, textarea, [role=button]");

/** Drag, use the buttons, or press the arrow keys. A card only leaves for good once its swipe is saved. */
export default function SwipeDeck<T extends { id: string }>({ items, name, render, menu, onSwipe, onDone, explain, footer }: {
  items: T[];
  name: (item: T) => string;
  render: (item: T) => React.ReactNode;
  /** Sits in the corner of the top card. */
  menu?: (item: T) => React.ReactNode;
  onSwipe: (direction: SwipeDirection, item: T) => Promise<void>;
  onDone: (item: T) => void;
  explain: (error: unknown) => string;
  footer?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ direction: SwipeDirection; text: string } | null>(null);
  const [said, setSaid] = useState("");
  const card = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const top = items[0];

  const place = (dx: number, dy: number) => {
    const el = card.current;
    if (!el) return;
    el.style.transform = dx || dy ? `translate(${dx}px, ${dy}px) rotate(${dx / 40}deg)` : "";
    el.style.setProperty("--like", String(Math.max(0, Math.min(1, (dx - 20) / 90))));
    el.style.setProperty("--pass", String(Math.max(0, Math.min(1, (-dx - 20) / 90))));
  };

  const settle = useCallback((from: string) => {
    card.current?.animate([{ transform: from || "none" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,.7,.2,1)" });
    place(0, 0);
  }, []);

  const commit = useCallback(async (direction: SwipeDirection) => {
    const el = card.current;
    if (!el || !top || busy) return;
    setBusy(true);
    setFailure(null);
    const sign = direction === "right" ? 1 : -1;
    const from = el.style.transform || "none";
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.style.setProperty(sign > 0 ? "--like" : "--pass", "1");
    const flight = el.animate(
      [{ transform: from }, { transform: `translate(${sign * (window.innerWidth / 2 + 420)}px, ${(grab.current?.dy ?? 0) + 40}px) rotate(${sign * 9}deg)` }],
      { duration: still ? 0 : 420, easing: "cubic-bezier(.4,0,.7,.4)", fill: "forwards" },
    );
    try {
      await Promise.all([onSwipe(direction, top), flight.finished]);
      setSaid(`${direction === "right" ? "Liked" : "Passed"}: ${name(top)}`);
      onDone(top);
    } catch (error) {
      flight.cancel();
      settle(from);
      setFailure({ direction, text: explain(error) });
    } finally {
      setBusy(false);
    }
  }, [busy, explain, name, onDone, onSwipe, settle, top]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || interactive(e.target) || document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowLeft") void commit("left");
      if (e.key === "ArrowRight") void commit("right");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit]);

  const stop = (cancelled = false) => {
    const g = grab.current;
    const el = card.current;
    if (!g || !el) return;
    if (!cancelled && Math.abs(g.dx) > Math.min(130, el.offsetWidth * 0.3)) void commit(g.dx > 0 ? "right" : "left");
    else settle(el.style.transform);
    grab.current = null;
  };

  const word = "pointer-events-none absolute top-4 z-10 rounded-full px-5 py-2 text-lg font-bold text-white";

  return (
    <div className="flex w-full max-w-[26rem] flex-1 flex-col justify-center">
      <div className="relative mt-5 min-h-[24rem] flex-1 md:max-h-[42rem]">
        {items.slice(0, 3).map((item, i) => (
          <div
            key={item.id}
            ref={i === 0 ? card : undefined}
            inert={i > 0}
            aria-hidden={i > 0}
            role={i === 0 ? "group" : undefined}
            aria-label={i === 0 ? name(item) : undefined}
            className={`absolute inset-0 touch-pan-y select-none ${i === 0 ? "cursor-grab active:cursor-grabbing" : "transition-[translate,scale] duration-300"}`}
            style={{ zIndex: 3 - i, ...(i ? { translate: `0 ${i * 12}px`, scale: `${1 - i * 0.04}` } : {}) }}
            onPointerDown={i ? undefined : (e) => {
              if (busy || e.button !== 0 || interactive(e.target)) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              grab.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
            }}
            onPointerMove={i ? undefined : (e) => {
              const g = grab.current;
              if (!g || busy) return;
              g.dx = e.clientX - g.x;
              g.dy = (e.clientY - g.y) * 0.5;
              place(g.dx, g.dy);
            }}
            onPointerUp={i ? undefined : () => stop()}
            onPointerCancel={i ? undefined : () => stop(true)}
          >
            {render(item)}
            {i === 0 && (
              <>
                {menu && <div className="absolute right-2.5 top-2.5">{menu(item)}</div>}
                <span aria-hidden="true" className={`${word} left-4 bg-like`} style={{ opacity: "var(--like, 0)" }}>Like</span>
                <span aria-hidden="true" className={`${word} right-4 bg-pass`} style={{ opacity: "var(--pass, 0)" }}>Pass</span>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="relative z-10 pt-9">
        {failure && (
          <div role="alert" className="mb-3 rounded-control bg-ink px-4 py-3 text-white">
            <p className="font-medium">{failure.text}</p>
            <div className="flex gap-5">
              <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => commit(failure.direction)}>Try again</button>
              <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => { setFailure(null); onDone(top); }}>Skip this one</button>
            </div>
          </div>
        )}
        <div className="flex gap-3">
          <Button variant="pass" size="lg" className="flex-1 !min-h-14 !text-lg" disabled={busy} onClick={() => commit("left")}>Pass</Button>
          <Button variant="like" size="lg" className="flex-1 !min-h-14 !text-lg" disabled={busy} onClick={() => commit("right")}>Like</Button>
        </div>
        <p className="mt-3 text-center text-sm font-semibold max-md:hidden">Drag the card, or use the ← and → keys</p>
        {footer}
        <p role="status" className="sr-only">{said}</p>
      </div>
    </div>
  );
}
