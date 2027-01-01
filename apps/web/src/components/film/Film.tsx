"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import skyTall from "./sky-tall.webp";
import skyWide from "./sky-wide.webp";
import { startStreet } from "./start";
import type { Street } from "./street";

const LAST = 6;

const Start = () => (
  <div className="mt-6 flex flex-wrap justify-center gap-3">
    <Link href="/register" className="film-button bg-lanyard text-ink hover:bg-white">Find a job</Link>
    <Link href="/register?for=hiring" className="film-button bg-ink/70 text-white hover:bg-ink">Hire someone</Link>
  </div>
);

/** The opening of the landing page. Scrolling moves a camera from the sky down through one street; the words are normal page text. */
export default function Film() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [resets, setResets] = useState(0);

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

    // Sleep or a driver update can wipe the graphics card. Show the painted sky, then build the scene again.
    let again: ReturnType<typeof setTimeout> | undefined;
    const wiped = () => {
      delete surface.dataset.ready;
      if (!gone && resets < 3) again = setTimeout(() => setResets(resets + 1), 1200);
    };
    surface.addEventListener("webglcontextlost", wiped);

    // The page is complete before this starts: the picture of the sky is replaced by the live scene when it is ready.
    // Without 3D graphics the picture and the words still tell the story.
    void startStreet(surface, () => gone).then((built) => {
      if (gone) built?.dispose();
      if (gone || !built) return;
      street = built;
      street.draw(goal(), 0, 0);
      surface.dataset.ready = "";
      wake();
    });
    resize.observe(surface);
    seen.observe(el);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", wake);
    wake();
    return () => {
      gone = true;
      clearTimeout(again);
      surface.removeEventListener("webglcontextlost", wiped);
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      window.removeEventListener("scroll", wake);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", wake);
      street?.dispose();
    };
  }, [resets]);

  return (
    <section ref={root} aria-label="How it works" className="film">
      <div className="film-stage">
        <picture>
          <source media="(max-aspect-ratio: 85/100)" srcSet={skyTall.src} />
          <img src={skyWide.src} alt="" fetchPriority="high" className="film-sky" />
        </picture>
        <canvas key={resets} ref={canvas} aria-hidden="true" className="film-canvas" />
        <div data-scene-at="0" className="film-words film-open">
          <h1 className="type-film text-[clamp(2.75rem,min(8.2vw,13svh),7.5rem)]">Only talk when you both want to.</h1>
          <p className="film-line">{APP_NAME} is a job app that works by matching. You like a job, the employer likes you, and only then can either of you send a message.</p>
          <Start />
        </div>
        <div data-scene-at="1" className="film-words film-open">
          <h2 className="type-film text-[clamp(2.5rem,min(6.6vw,12svh),6.25rem)]">First, make a profile.</h2>
          <p className="film-line">Say what you do, where you are and what you’re good at. Employers read this instead of an application. If you’re the one hiring, you post a job.</p>
        </div>
        <div data-scene-at="2" className="film-words film-open">
          <h2 className="type-film text-[clamp(2.5rem,min(6.6vw,12svh),6.25rem)]">Then see jobs, one at a time.</h2>
          <p className="film-line">You get one job on the screen and decide yes or no before the next. Employers go through people’s profiles the same way.</p>
        </div>
        <div data-scene-at="3" className="film-words film-left">
          <h2 className="type-film text-[clamp(2.5rem,min(6vw,11svh),5.75rem)]">You find one you like.</h2>
          <p className="film-line">Say yes, and that’s all you do. There’s no form and no cover letter. If a job isn’t for you, pass, and nobody finds out.</p>
        </div>
        <div data-scene-at="4" className="film-words film-right">
          <h2 className="type-film text-[clamp(2.5rem,min(6vw,11svh),5.75rem)]">The employer likes you too.</h2>
          <p className="film-line">They come across your profile and say yes. You’ve now both chosen each other, and that’s a match.</p>
        </div>
        <div data-scene-at="5" className="film-words film-open">
          <h2 className="type-film text-[clamp(2.75rem,min(7.4vw,12svh),7rem)]">Now you can talk.</h2>
          <p className="film-line">The match opens a chat between the two of you. Ask what you want to know, then arrange the interview right there.</p>
        </div>
        <div data-scene-at="6" className="film-words film-open">
          <h2 className="type-film text-[clamp(2.75rem,min(7.4vw,12svh),7rem)]">No messages out of the blue.</h2>
          <p className="film-line">Only someone you’ve matched with can write to you, and we never show them your email. Make a profile and see who’s hiring.</p>
          <Start />
        </div>
      </div>
    </section>
  );
}
