/*
 * One evening breeze for everything that hangs or grows outside. A gust travels down the street from left to
 * right, so things move one after another. Each of them is a damped spring or pendulum: it is pushed, leans,
 * swings past upright and settles at its own pace, instead of following a sine wave.
 */

/** How hard the air pushes at a place and moment: about 0 when calm, 1 in a gust. */
export function gust(time: number, x: number) {
  const t = time - x / 5;
  // Slow swells with quiet stretches in between, and small unevenness inside each one.
  const swell = 0.5 + 0.3 * Math.sin(t * 0.43) + 0.2 * Math.sin(t * 0.71 + 1.9);
  const rough = 0.6 + 0.25 * Math.sin(t * 1.7 + 0.6) + 0.15 * Math.sin(t * 3.9 + 2.2);
  return 0.12 + 1.1 * swell * swell * rough;
}

type Swing = { x: number; beat: number; damping: number; give: number; shelter: number; lean: number; speed: number; force: number };

export function breeze() {
  const swings: Swing[] = [];
  let last = 0;
  return {
    /** `beat`: swings per second when left alone. `give`: how far a steady full gust leans it. `shelter`: 0 indoors to 1 in the open. */
    add(x: number, beat: number, damping: number, give: number, shelter = 1) {
      const swing: Swing = { x, beat, damping, give, shelter, lean: 0, speed: 0, force: 0 };
      swings.push(swing);
      return swing;
    },
    blow(time: number) {
      if (!time) {
        for (const s of swings) s.lean = s.speed = s.force = 0;
        last = 0;
        return;
      }
      // After a pause, carry on from here rather than catching up.
      const passed = last ? Math.min(0.1, Math.max(0, time - last)) : 0.016;
      last = time;
      const steps = Math.ceil(passed / 0.012);
      const dt = passed / Math.max(1, steps);
      for (const s of swings) {
        const w = s.beat * 2 * Math.PI;
        for (let i = 1; i <= steps; i++) {
          s.force = gust(time - passed + i * dt, s.x) * s.shelter;
          s.speed += (w * w * (s.force * s.give - s.lean) - 2 * s.damping * w * s.speed) * dt;
          s.lean += s.speed * dt;
        }
      }
    },
  };
}
export type Breeze = ReturnType<typeof breeze>;
