"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import evening from "./evening.webp";
import { startStreet } from "./start";
import type { Room, Street } from "./street";

export type Side = "home" | "shop" | "both";

const ROOMS: Record<Side, Room> = {
  home: { side: -1, home: 1, shop: 0.1, talk: 0 },
  shop: { side: 1, home: 0.1, shop: 1, talk: 0 },
  both: { side: 0, home: 1, shop: 1, talk: 1 },
};
const KEYS = ["side", "home", "shop"] as const;
// The string lights wait a moment in the dark, then come on one after another.
const DARK = -0.08;
const LIGHTING = 2200;

type Scene = { canvas: HTMLCanvasElement; street: Promise<Street | null>; now: Room; soft: Room; shown: boolean; left: boolean; timer?: ReturnType<typeof setTimeout> };

// Going from "Create account" to "Sign in" keeps the same evening instead of building it again.
let kept: Scene | null = null;

function open(side: Side): Scene {
  if (kept) {
    clearTimeout(kept.timer);
    return kept;
  }
  const canvas = document.createElement("canvas");
  canvas.className = "film-canvas";
  const scene: Scene = { canvas, now: { ...ROOMS[side] }, soft: { ...ROOMS[side] }, shown: false, left: false, street: Promise.resolve(null) };
  scene.street = startStreet(canvas, () => scene.left);
  kept = scene;
  return scene;
}

function close(scene: Scene) {
  scene.timer = setTimeout(() => drop(scene), 2000);
}

function drop(scene: Scene) {
  clearTimeout(scene.timer);
  scene.left = true;
  if (kept === scene) kept = null;
  void scene.street.then((street) => street?.dispose());
}

/** The street from the landing page, live, beside the signed-out forms. The lights follow what the person picks. */
export default function Evening({ side }: { side: Side }) {
  const root = useRef<HTMLDivElement>(null);
  const goal = useRef(side);
  const wake = useRef(() => {});
  const [picture, setPicture] = useState(false);

  useEffect(() => {
    goal.current = side;
    wake.current();
  }, [side]);

  useEffect(() => {
    const el = root.current;
    // The panel is only there on wide screens; phones never load the scene.
    const wide = window.matchMedia("(min-width: 64rem)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!el) return;
    let stop = () => {};

    const show = () => {
      const scene = open(goal.current);
      const { canvas, now, soft } = scene;
      let street: Street | null = null;
      let frame = 0;
      let last = 0;
      let pointer = 0;
      let sway = 0;
      let late = 0;
      let drawn = 0;
      let gone = false;
      el.append(canvas);

      const tick = (time: number) => {
        frame = 0;
        const dt = last && time > last ? Math.min(64, time - last) : 16;
        last = time;
        if (dt > 26) late++;
        if (++drawn === 45) {
          if (late > 30) street?.slower();
          late = drawn = 0;
        }
        const to = ROOMS[goal.current];
        const k = still.matches ? 1 : 1 - Math.exp(-dt / 380);
        // Followed twice, so the camera eases away as gently as it arrives.
        for (const key of KEYS) {
          soft[key] += (to[key] - soft[key]) * k;
          now[key] += (soft[key] - now[key]) * k;
        }
        // Only once the camera has all but come to rest, so the lights are seen coming on.
        if (still.matches) now.talk = to.talk;
        else if (!to.talk) now.talk = Math.max(DARK, now.talk - dt / 450);
        else if (Math.abs(now.side - to.side) < 0.08) now.talk = Math.min(1, now.talk + dt / LIGHTING);
        sway += (pointer - sway) * (1 - Math.exp(-dt / 700));
        street?.draw(5, still.matches ? 0 : time / 1000, still.matches ? 0 : sway, now);
        if (!still.matches && !document.hidden) frame = requestAnimationFrame(tick);
      };
      const go = () => {
        if (frame || !street || gone) return;
        last = 0;
        frame = requestAnimationFrame(tick);
      };
      const move = (e: PointerEvent) => {
        if (e.pointerType === "mouse") pointer = e.clientX / window.innerWidth - 0.5;
      };
      const resize = new ResizeObserver(() => {
        street?.resize();
        go();
      });
      const wiped = () => {
        gone = true;
        setPicture(true);
        drop(scene);
        canvas.remove();
      };
      canvas.addEventListener("webglcontextlost", wiped);
      window.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("visibilitychange", go);
      wake.current = go;
      void scene.street.then((built) => {
        if (gone) return;
        if (!built) {
          setPicture(true);
          return;
        }
        street = built;
        // Open on whatever is chosen by now, instead of travelling there.
        if (!scene.shown) {
          Object.assign(soft, ROOMS[goal.current]);
          Object.assign(now, soft, { talk: DARK });
          scene.shown = true;
        }
        street.resize();
        resize.observe(canvas);
        tick(performance.now());
        canvas.dataset.ready = "";
      });

      stop = () => {
        const lost = gone;
        gone = true;
        cancelAnimationFrame(frame);
        resize.disconnect();
        canvas.removeEventListener("webglcontextlost", wiped);
        window.removeEventListener("pointermove", move);
        document.removeEventListener("visibilitychange", go);
        wake.current = () => {};
        if (lost) return;
        canvas.remove();
        close(scene);
      };
    };

    const change = () => {
      stop();
      stop = () => {};
      if (wide.matches) show();
    };
    change();
    wide.addEventListener("change", change);
    return () => {
      wide.removeEventListener("change", change);
      stop();
    };
  }, []);

  return (
    <div ref={root} aria-hidden="true" className="evening relative hidden overflow-hidden lg:block">
      {picture && <Image src={evening} alt="" fill sizes="65vw" className="object-cover object-bottom" />}
    </div>
  );
}
