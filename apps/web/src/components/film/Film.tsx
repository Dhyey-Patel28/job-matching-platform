"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Street } from "./street";

const LAST = 3;

const Start = () => (
  <div className="mt-6 flex flex-wrap justify-center gap-3">
    <Link href="/register" className="film-button bg-lanyard text-ink hover:bg-white">Find a job</Link>
    <Link href="/register?for=hiring" className="film-button bg-ink/70 text-white hover:bg-ink">Hire someone</Link>
  </div>
);

/** The opening of the landing page. Scrolling moves a camera through one street; the words are normal page text. */
export default function Film() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = root.current;
    const surface = canvas.current;
    if (!el || !surface) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const captions = [...el.querySelectorAll<HTMLElement>("[data-scene-at]")];
    let street: Street | null = null;
    let frame = 0;
    let last = 0;
    let shown = -1;
    let sway = 0;
    let pointer = 0;
    let visible = true;
    let gone = false;
    let late = 0;
    let drawn = 0;

    const goal = () => {
      const box = el.getBoundingClientRect();
      const at = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - window.innerHeight))) * LAST;
      return still.matches ? Math.round(at) : at;
    };
    const words = () => {
      captions.forEach((caption, i) => {
        const away = shown - i;
        // Each caption is gone before the camera is halfway to the next shot.
        const seen = i === LAST && away > 0 ? 1 : Math.min(1, Math.max(0, 1 - (Math.abs(away) - 0.16) / 0.2));
        caption.style.opacity = String(seen);
        caption.style.transform = still.matches ? "" : `translateY(${(-away * 5).toFixed(2)}rem)`;
        // Links must not be reachable while they are invisible.
        caption.style.visibility = seen || !caption.querySelector("a") ? "visible" : "hidden";
      });
    };
    const tick = (now: number) => {
      frame = 0;
      const dt = last && now > last ? Math.min(64, now - last) : 16;
      last = now;
      if (street && dt > 26) late++;
      if (street && ++drawn === 45) {
        if (late > 30) street.slower();
        late = drawn = 0;
      }
      const to = goal();
      shown = shown < 0 || still.matches ? to : shown + (to - shown) * (1 - Math.exp(-dt / 140));
      sway += (pointer - sway) * (1 - Math.exp(-dt / 500));
      words();
      street?.draw(shown, still.matches ? 0 : now / 1000, still.matches ? 0 : sway);
      if (visible && !still.matches && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!frame && visible && !gone) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "mouse") pointer = e.clientX / window.innerWidth - 0.5;
    };
    const resize = new ResizeObserver(() => {
      street?.resize();
      wake();
    });
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });

    void document.fonts.ready
      .then(() => import("./street"))
      .then(({ buildStreet }) => {
        if (gone) return;
        street = buildStreet(surface);
        street.draw(goal(), 0, 0);
        surface.dataset.ready = "";
        wake();
      })
      // Without 3D graphics the painted sky and the words still tell the story.
      .catch(() => {});
    resize.observe(surface);
    seen.observe(el);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", wake);
    wake();
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      window.removeEventListener("scroll", wake);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", wake);
      street?.dispose();
    };
  }, []);

  return (
    <section ref={root} aria-label="How it works" className="film">
      <div className="film-stage">
        <canvas ref={canvas} aria-hidden="true" className="film-canvas" />
        <div data-scene-at="0" className="film-words film-open">
          <h1 className="type-film text-[clamp(2.75rem,min(8.2vw,13svh),7.5rem)]">Only talk when you both want to.</h1>
          <p className="film-line">A job app where nobody can message you until you’ve each said yes.</p>
          <Start />
        </div>
        <div data-scene-at="1" className="film-words film-left">
          <h2 className="type-film text-[clamp(2.5rem,min(6vw,11svh),5.75rem)]">You like a job.</h2>
          <p className="film-line">See one at a time. Say yes or pass. Nobody is told when you pass.</p>
        </div>
        <div data-scene-at="2" className="film-words film-right">
          <h2 className="type-film text-[clamp(2.5rem,min(6vw,11svh),5.75rem)]">They like you back.</h2>
          <p className="film-line">Employers look through people the same way, one at a time.</p>
        </div>
        <div data-scene-at="3" className="film-words film-open">
          <h2 className="type-film text-[clamp(2.75rem,min(7.4vw,12svh),7rem)]">Now you can talk.</h2>
          <p className="film-line">Your chat opens, and you can set up the interview right there.</p>
          <Start />
        </div>
      </div>
    </section>
  );
}
