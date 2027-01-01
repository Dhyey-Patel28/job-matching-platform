import * as THREE from "three";

/** The part of the sky something flies in: its middle and half its size. */
export type Air = { x: number; y: number; z: number; w: number; h: number; d: number };

type Flyer = { at: THREE.Vector3; going: THREE.Vector3; push: THREE.Vector3; pace: number; lean: number };

const UP = new THREE.Vector3(0, 1, 0);
const BIRDS = 19;
const FLOCKS = 3;

const flyer = (random: () => number, air: Air, pace: number): Flyer => ({
  at: new THREE.Vector3(air.x + (random() * 2 - 1) * air.w, air.y + (random() * 2 - 1) * air.h, air.z + (random() * 2 - 1) * air.d),
  going: new THREE.Vector3(random() * 2 - 1, (random() - 0.5) * 0.3, random() - 0.5).setLength(pace),
  push: new THREE.Vector3(),
  pace,
  lean: 0,
});

/** Somewhere new to head for. */
const elsewhere = (goal: THREE.Vector3, random: () => number, air: Air) =>
  goal.set(air.x + (random() * 2 - 1) * air.w, air.y + (random() * 2 - 1) * air.h, air.z + (random() * 2 - 1) * air.d);

const wish = new THREE.Vector3();
/** Turn towards a point, no faster than wings or wind allow. */
function steer(f: Flyer, goal: THREE.Vector3, turn: number, dt: number) {
  wish.copy(goal).sub(f.at).setLength(f.pace).sub(f.going);
  f.push.add(wish.multiplyScalar(0.55)).clampLength(0, turn);
  f.going.addScaledVector(f.push, dt);
  const speed = f.going.length();
  f.going.setLength(speed + (f.pace - speed) * Math.min(1, dt * 1.5));
  f.at.addScaledVector(f.going, dt);
}

/**
 * Birds that steer for themselves: each keeps near its flock, matches its neighbours and leaves
 * them room, while the flock picks new places to go. They beat their wings to climb and glide down.
 */
export function buildBirds(random: () => number, air: Air, color: string) {
  const birds = Array.from({ length: BIRDS }, (_, i) => ({
    ...flyer(random, air, 4.2 + random() * 1.4),
    flock: i % FLOCKS,
    size: 0.85 + random() * 0.45,
    beat: random() * 6,
    effort: 0.5,
    mood: random() * 100,
  }));
  const goals = Array.from({ length: FLOCKS }, () => ({ at: elsewhere(new THREE.Vector3(), random, air), left: 3 + random() * 6 }));

  // One mesh for all of them: 12 triangles each, moved every frame.
  const faces = [0, 1, 3, 0, 3, 2, 1, 4, 3, 2, 3, 4, 5, 7, 8, 5, 8, 6, 7, 9, 8, 10, 12, 13, 10, 13, 11, 12, 14, 13, 4, 15, 16];
  const points = 17;
  const position = new THREE.BufferAttribute(new Float32Array(BIRDS * points * 3), 3);
  const geometry = new THREE.BufferGeometry().setAttribute("position", position);
  geometry.setIndex(birds.flatMap((_, i) => faces.map((f) => f + i * points)));
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  const [ahead, right, up, apart, middle, pace] = Array.from({ length: 6 }, () => new THREE.Vector3());
  const step = (dt: number, area: Air) => {
    for (const goal of goals) {
      goal.left -= dt;
      if (goal.left < 0) {
        elsewhere(goal.at, random, area);
        goal.left = 5 + random() * 8;
      }
      // Follow the viewer when the sky they can see moves.
      goal.at.y = Math.min(area.y + area.h, Math.max(area.y - area.h, goal.at.y));
    }
    for (const bird of birds) {
      apart.set(0, 0, 0);
      middle.set(0, 0, 0);
      pace.set(0, 0, 0);
      let near = 0;
      for (const other of birds) {
        if (other === bird) continue;
        const gap = wish.copy(bird.at).sub(other.at).length();
        if (gap < 3.4) apart.addScaledVector(wish, (3.4 - gap) / (gap * gap + 0.2));
        if (other.flock === bird.flock && gap < 16) {
          near++;
          middle.add(other.at);
          pace.add(other.going);
        }
      }
      bird.push.copy(apart).multiplyScalar(2.6);
      if (near) {
        bird.push.add(middle.divideScalar(near).sub(bird.at).multiplyScalar(0.16));
        bird.push.add(pace.divideScalar(near).sub(bird.going).multiplyScalar(0.5));
      }
      // Its own small changes of mind.
      bird.mood += dt;
      bird.push.x += Math.sin(bird.mood * 0.9) * 0.7;
      bird.push.y += Math.sin(bird.mood * 1.37 + 2) * 0.6;
      bird.push.z += Math.cos(bird.mood * 0.71) * 0.7;
      const before = Math.atan2(bird.going.x, bird.going.z);
      steer(bird, goals[bird.flock].at, 3.4, dt);
      bird.going.y = Math.max(-1.7, Math.min(1.5, bird.going.y));
      let turned = Math.atan2(bird.going.x, bird.going.z) - before;
      turned = Math.atan2(Math.sin(turned), Math.cos(turned)) / dt;
      bird.lean += (Math.max(-0.95, Math.min(0.95, turned * 0.85)) - bird.lean) * Math.min(1, dt * 2.5);
      const climbing = Math.min(1, Math.max(0, 0.35 + bird.going.y * 0.75 + Math.sin(bird.mood * 0.6) * 0.45));
      bird.effort += (climbing - bird.effort) * Math.min(1, dt * 1.6);
      bird.beat += dt * (6 + bird.effort * 5) / bird.size;
    }
  };
  // Let them find each other before anyone is watching.
  for (let i = 0; i < 700; i++) step(1 / 30, air);

  const pose = () => {
    let n = 0;
    for (const bird of birds) {
      ahead.copy(bird.going).normalize();
      right.crossVectors(ahead, UP).normalize();
      up.crossVectors(right, ahead).applyAxisAngle(ahead, bird.lean);
      right.applyAxisAngle(ahead, bird.lean);
      const s = bird.size;
      const put = (a: number, r: number, u: number) =>
        position.setXYZ(n++, bird.at.x + (ahead.x * a + right.x * r + up.x * u) * s, bird.at.y + (ahead.y * a + right.y * r + up.y * u) * s, bird.at.z + (ahead.z * a + right.z * r + up.z * u) * s);
      // Body: beak, sides, back and tail.
      put(0.5, 0, 0.02);
      put(0.08, 0.1, 0);
      put(0.08, -0.1, 0);
      put(0.02, 0, 0.11);
      put(-0.38, 0, 0.02);
      // The outer wing follows the inner one, which is what makes a beat look like a beat.
      const inner = 0.16 + Math.sin(bird.beat) * 0.62 * bird.effort;
      const outer = inner - 0.24 + Math.sin(bird.beat - 1.1) * 0.6 * bird.effort;
      for (const side of [1, -1]) {
        const [r, u] = [0.06 + Math.cos(inner) * 0.55, Math.sin(inner) * 0.55];
        put(0.19, side * 0.05, 0.04);
        put(-0.16, side * 0.05, 0.04);
        put(0.28, side * r, 0.04 + u);
        put(-0.05, side * r, 0.04 + u);
        put(-0.12, side * (r + Math.cos(outer) * 0.78), 0.04 + u + Math.sin(outer) * 0.78);
      }
      put(-0.62, 0.13, 0.02);
      put(-0.62, -0.13, 0.02);
    }
    position.needsUpdate = true;
  };
  return { mesh, material, step, pose };
}

/** A kite on a line: it sails across the wind, swoops, climbs back, and its tail trails behind. */
export function buildFlight(random: () => number, air: Air) {
  const kite = flyer(random, air, 3);
  kite.at.set(air.x, air.y, air.z);
  const goal = elsewhere(new THREE.Vector3(), random, air);
  const tail = Array.from({ length: 22 }, (_, i) => ({ at: kite.at.clone().add(new THREE.Vector3(-0.1 * i, -0.28 * i, 0)), was: new THREE.Vector3() }));
  for (const p of tail) p.was.copy(p.at);
  const link = new THREE.Vector3();
  const state = { at: kite.at, going: kite.going, roll: 0, gust: 0, tail };
  let [left, clock] = [4, 0];

  const step = (dt: number, area: Air, hook: THREE.Vector3) => {
    clock += dt;
    left -= dt;
    if (left < 0 || kite.at.distanceTo(goal) < 2) {
      elsewhere(goal, random, area);
      left = 3 + random() * 4;
    }
    // Gusts come and go: it runs in a strong one and hangs back in a lull.
    state.gust = 0.5 + 0.3 * Math.sin(clock * 0.47) + 0.2 * Math.sin(clock * 1.13 + 1);
    kite.pace = 1.5 + state.gust * 3.2 + Math.max(0, -kite.going.y) * 0.35;
    // The line and the wind bring it back when it strays.
    const stray = (at: number, middle: number, half: number) => Math.sign(middle - at) * Math.max(0, Math.abs(middle - at) - half);
    kite.push.set(stray(kite.at.x, area.x, area.w), stray(kite.at.y, area.y, area.h), 0).multiplyScalar(1.4);
    if (Math.abs(goal.x - area.x) > area.w + 0.1 || Math.abs(goal.y - area.y) > area.h + 0.1) elsewhere(goal, random, area);
    steer(kite, goal, 3.4, dt);
    kite.at.z += (area.z - kite.at.z) * Math.min(1, dt);
    const roll = -0.3 - kite.going.x * 0.15 + Math.sin(clock * 3.1) * 0.05 * state.gust;
    state.roll += (Math.max(-1.25, Math.min(0.75, roll)) - state.roll) * Math.min(1, dt * 2.2);

    // The tail is a light rope: it keeps its own speed, falls slowly and blows downwind.
    for (const [i, p] of tail.entries()) {
      link.copy(p.at).sub(p.was).multiplyScalar(0.965);
      p.was.copy(p.at);
      p.at.add(link);
      p.at.x += (-2.4 * state.gust + Math.sin(clock * 4.2 - i * 0.55) * 1.6) * dt * dt * 2;
      p.at.y -= 5.2 * dt * dt;
    }
    for (let pass = 0; pass < 6; pass++) {
      tail[0].at.copy(hook);
      for (let i = 1; i < tail.length; i++) {
        const [a, b] = [tail[i - 1].at, tail[i].at];
        link.copy(b).sub(a);
        const off = (link.length() - 0.29) / Math.max(0.001, link.length());
        if (i > 1) a.addScaledVector(link, off * 0.5);
        b.addScaledVector(link, i > 1 ? -off * 0.5 : -off);
      }
    }
  };
  return { ...state, state, step };
}
