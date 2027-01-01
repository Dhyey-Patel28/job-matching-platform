import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as THREE from "three";

/*
 * Real human heads for the people in the film. The shape is the MakeHuman base model and its face
 * shapes, which are in the public domain (CC0). A face here is a mix of those shapes plus an expression;
 * the skin colour, eyes, brows, beard and hair are added on top.
 * Lengths are in metres. The origin is the joint of the neck; +z is the way the face looks.
 */

export type Face = {
  /** How much of each face shape goes into the mix. */
  shape: Record<string, number>;
  skin: string; blush: string; lips: string; hair: string; grey: number; eyes: string;
  cut: "crop" | "parted"; beard: boolean; glasses: boolean;
  /** Where the eyes look: down and to the side, in radians. */
  gaze: [number, number];
};
type V3 = [number, number, number];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const soft = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// The head and the right hand of the model, and the shapes used below, in their original text form.
const files: Record<string, string> = JSON.parse(gunzipSync(readFileSync(new URL("./human.json.gz", import.meta.url))).toString());
const lines = (name: string) => {
  if (!(name in files)) throw new Error(`${name} is not in human.json.gz: add it from github.com/makehumancommunity/makehuman`);
  return files[name].split("\n");
};

/** Where things are on the head, in metres from the point between the eyes. */
const EYES: V3 = [0, 0.0747, 0.082];

/** The arm's bones, as the points around each joint, and the skin each one moves. */
export const rig: { bones: Record<string, { parent: string; head: number[]; tail: number[] }>; weights: Record<string, [number, number][]> } = JSON.parse(files["rig.json"]);

export const base = (() => {
  const points: number[] = [];
  const faces: number[][] = [];
  let group = "";
  for (const line of lines("3dobjs/base.obj")) {
    const [kind, ...rest] = line.trim().split(/\s+/);
    if (kind === "v") points.push(...rest.map(Number));
    else if (kind === "g") group = rest[0];
    else if (kind === "f" && group === "body") faces.push(rest.map((c) => parseInt(c) - 1));
  }
  return { points: Float64Array.from(points), faces };
})();

const targets = new Map<string, [number, number, number, number][]>();
function target(name: string) {
  let moves = targets.get(name);
  if (!moves) {
    moves = lines(`targets/${name}.target`).filter((l) => /^\d/.test(l)).map((l) => l.trim().split(/\s+/).map(Number) as [number, number, number, number]);
    targets.set(name, moves);
  }
  return moves;
}
export const bend = (points: Float64Array, mix: Record<string, number>) => {
  const out = points.slice();
  for (const [name, much] of Object.entries(mix)) for (const [v, x, y, z] of target(name)) {
    out[v * 3] += x * much;
    out[v * 3 + 1] += y * much;
    out[v * 3 + 2] += z * much;
  }
  return out;
};

const X = "expression/units/caucasian/";
const EXPRESSIONS: Record<"smile" | "blink" | "brows", Record<string, number>> = {
  smile: { [`${X}mouth-corner-puller`]: 0.75, [`${X}eye-left-slit`]: 0.12, [`${X}eye-right-slit`]: 0.12 },
  blink: { [`${X}eye-left-closure`]: 1, [`${X}eye-right-closure`]: 1 },
  brows: { [`${X}eyebrows-left-up`]: 0.7, [`${X}eyebrows-right-up`]: 0.7 },
};

/** One round of Catmull-Clark smoothing, kept as weights so every expression can follow the same recipe. */
export function smoothing(count: number, faces: number[][]) {
  type Mix = Map<number, number>;
  const add = (to: Mix, from: Mix, w: number) => from.forEach((v, k) => to.set(k, (to.get(k) ?? 0) + v * w));
  const recipes: Mix[] = [];
  const own = (v: number): Mix => new Map([[v, 1]]);
  const middle = faces.map((f) => {
    const m: Mix = new Map();
    f.forEach((v) => add(m, own(v), 1 / f.length));
    return m;
  });
  const edges = new Map<string, { a: number; b: number; faces: number[]; at: number }>();
  const around = Array.from({ length: count }, () => ({ faces: [] as number[], edges: [] as string[] }));
  faces.forEach((f, i) => f.forEach((a, c) => {
    const b = f[(c + 1) % f.length];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let edge = edges.get(key);
    if (!edge) {
      edges.set(key, (edge = { a, b, faces: [], at: 0 }));
      around[a].edges.push(key);
      around[b].edges.push(key);
    }
    edge.faces.push(i);
    around[a].faces.push(i);
  }));
  for (let v = 0; v < count; v++) {
    const m: Mix = new Map();
    const open = around[v].edges.map((k) => edges.get(k)!).filter((e) => e.faces.length < 2);
    const n = around[v].faces.length;
    if (open.length || !n) {
      add(m, own(v), open.length ? 0.75 : 1);
      open.slice(0, 2).forEach((e) => add(m, own(e.a === v ? e.b : e.a), 0.125));
    } else {
      add(m, own(v), (n - 3) / n);
      around[v].faces.forEach((f) => add(m, middle[f], 1 / (n * n)));
      around[v].edges.forEach((k) => {
        const e = edges.get(k)!;
        add(m, own(e.a), 1 / (n * n));
        add(m, own(e.b), 1 / (n * n));
      });
    }
    recipes.push(m);
  }
  const mids = middle.map((m) => recipes.push(m) - 1);
  for (const e of edges.values()) {
    const m: Mix = new Map();
    if (e.faces.length < 2) for (const v of [e.a, e.b]) add(m, own(v), 0.5);
    else {
      for (const v of [e.a, e.b]) add(m, own(v), 0.25);
      for (const f of e.faces.slice(0, 2)) add(m, middle[f], 0.25);
    }
    e.at = recipes.push(m) - 1;
  }
  const finer = faces.flatMap((f, i) => f.map((v, c) => {
    const key = (a: number, b: number) => edges.get(a < b ? `${a},${b}` : `${b},${a}`)!.at;
    return [v, key(v, f[(c + 1) % f.length]), mids[i], key(f[(c + f.length - 1) % f.length], v)];
  }));
  const apply = (p: Float64Array) => {
    const out = new Float64Array(recipes.length * 3);
    recipes.forEach((m, i) => m.forEach((w, v) => { for (let c = 0; c < 3; c++) out[i * 3 + c] += p[v * 3 + c] * w; }));
    return out;
  };
  return { faces: finer, apply };
}

export function normalsOf(p: Float64Array, tris: number[]) {
  const n = new Float64Array(p.length);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i] * 3, tris[i + 1] * 3, tris[i + 2] * 3];
    const [ux, uy, uz, vx, vy, vz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) n[v + k] += cross[k];
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    for (let k = 0; k < 3; k++) n[i + k] /= l;
  }
  return n;
}

/** How closed-in each point is: 1 in the open, 0 deep in a nostril. */
export function openness(p: Float64Array, n: Float64Array, tris: number[]) {
  const cell = 0.0025;
  const full = new Set<number>();
  const id = (x: number, y: number, z: number) => Math.floor(x / cell + 100) + 256 * (Math.floor(y / cell + 100) + 256 * Math.floor(z / cell + 100));
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i] * 3, tris[i + 1] * 3, tris[i + 2] * 3];
    for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4 - u; v++) {
      const w = 4 - u - v;
      full.add(id((p[a] * u + p[b] * v + p[c] * w) / 4, (p[a + 1] * u + p[b + 1] * v + p[c + 1] * w) / 4, (p[a + 2] * u + p[b + 2] * v + p[c + 2] * w) / 4));
    }
  }
  const rays = Array.from({ length: 90 }, (_, i) => {
    const y = 1 - (2 * i + 1) / 90;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(i * 2.399963) * r, y, Math.sin(i * 2.399963) * r];
  });
  return Float32Array.from({ length: p.length / 3 }, (_, i) => {
    let [seen, all] = [0, 0];
    for (const [x, y, z] of rays) {
      const facing = x * n[i * 3] + y * n[i * 3 + 1] + z * n[i * 3 + 2];
      if (facing < 0.25) continue;
      all += facing;
      let hit = 0;
      for (let far = 0.006; far < 0.034; far += 0.0025) if (full.has(id(p[i * 3] + x * far + n[i * 3] * 0.002, p[i * 3 + 1] + y * far + n[i * 3 + 1] * 0.002, p[i * 3 + 2] + z * far + n[i * 3 + 2] * 0.002))) { hit = 1 - far / 0.05; break; }
      seen += facing * (1 - hit);
    }
    return seen / all;
  });
}

const line = (stops: [number, number][], at: number) => {
  for (let i = 1; i < stops.length; i++) if (at <= stops[i][0]) {
    const [[a, x], [b, y]] = [stops[i - 1], stops[i]];
    return x + (y - x) * soft(a, b, at);
  }
  return stops[stops.length - 1][1];
};
// The edge of the hair, going round from the forehead over the ear to the nape: angle, then height above the eyes.
const HAIRLINE: [number, number][] = [[0, 0.066], [0.45, 0.066], [0.72, 0.054], [0.95, 0.036], [1.1, 0.03], [1.2, -0.004], [1.42, -0.008], [1.52, 0.022], [1.85, 0.018], [2.08, -0.03], [2.5, -0.056], [3.2, -0.062]];

export type Baked = { geometry: THREE.BufferGeometry; morphs?: Float32Array[]; material: "flesh" | "hair" | "brows" | "eyes" };

export function humanHead(face: Face): Baked[] {
  const shaped = bend(base.points, face.shape);
  // Only the head and neck: the rest is under clothes.
  const faces = base.faces.filter((f) => f.every((v) => shaped[v * 3 + 1] > 6.93 || (shaped[v * 3 + 1] > 6.3 && shaped[v * 3 + 2] < 1.4 && Math.abs(shaped[v * 3]) < 0.5 + 0.4 * (shaped[v * 3 + 1] - 6.3))));
  const names = new Map<number, number>();
  const kept = faces.map((f) => f.map((v) => names.get(v) ?? (names.set(v, names.size), names.size - 1)));
  const balls = eyeballs(shaped);
  const origin = [(balls[0].at[0] + balls[1].at[0]) / 2, (balls[0].at[1] + balls[1].at[1]) / 2, balls[0].at[2]];
  const place = (p: Float64Array) => {
    const out = new Float64Array(names.size * 3);
    names.forEach((to, from) => { for (let c = 0; c < 3; c++) out[to * 3 + c] = (p[from * 3 + c] - origin[c]) * 0.1 + EYES[c]; });
    return out;
  };
  const once = smoothing(names.size, kept);
  const points = once.apply(place(shaped));
  const tris = once.faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  const normals = normalsOf(points, tris);
  const open = openness(points, normals, tris);
  const count = points.length / 3;
  const morphs = Object.values(EXPRESSIONS).map((mix) => {
    const moved = once.apply(place(bend(shaped, mix)));
    return Float32Array.from(moved, (v, i) => v - points[i]);
  });
  // Which points belong to the lips, read off the shapes that only change those.
  const mask = (list: string[], full: number) => {
    const much = new Float64Array(shaped.length);
    for (const name of list) for (const [v, x, y, z] of target(name)) much[v * 3] = Math.max(much[v * 3], clamp(Math.hypot(x, y, z) / full));
    const small = new Float64Array(names.size * 3);
    names.forEach((to, from) => { small[to * 3] = much[from * 3]; });
    const out = once.apply(small);
    return (i: number) => out[i * 3];
  };
  const lips = mask(["mouth/mouth-upperlip-volume-incr", "mouth/mouth-lowerlip-volume-incr"], 0.03);

  const [skin, blush, lip, dark] = [face.skin, face.blush, face.lips, face.hair].map((c) => new THREE.Color(c));
  const spot = (i: number): V3 => [points[i * 3], points[i * 3 + 1] - EYES[1], points[i * 3 + 2] - EYES[2]];
  const ears = (i: number) => {
    const [x, y, z] = spot(i);
    return soft(1.12, 0.92, Math.hypot((y + 0.014) / 0.036, (z + 0.091) / 0.025)) * soft(0.056, 0.062, Math.abs(x));
  };
  const angle = ([x, , z]: V3) => Math.atan2(Math.abs(x), z + 0.08);
  const scalp = (i: number) => {
    const at = spot(i);
    return soft(-0.002, 0.009, at[1] - line(HAIRLINE, angle(at)) + 0.002 * Math.sin(at[0] * 420) + 0.0015 * Math.sin(at[2] * 510)) * (1 - soft(0.35, 0.75, ears(i)));
  };
  // A beard grows from the sideburn along the jaw, under the nose and round the mouth.
  const beard = (i: number) => {
    const [x, y, z] = spot(i);
    const s = Math.abs(x);
    const cheek = -0.0535 + 0.046 * soft(0.042, 0.07, s) + 0.002 * soft(0.026, 0.0, s);
    const under = soft(-0.135, -0.118, y + 0.25 * Math.min(0, z + 0.02));
    return soft(cheek + 0.006, cheek - 0.007, y) * under * soft(-0.082, -0.07, z + 0.3 * Math.min(0, y + 0.045)) * (1 - soft(0.12, 0.42, lips(i))) * (1 - soft(0.35, 0.75, ears(i)));
  };

  const colors = new Float32Array(count * 3);
  const tint = new THREE.Color();
  const shade = dark.clone().lerp(new THREE.Color("#8d8883"), face.grey * 0.5);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = spot(i);
    const s = Math.abs(x);
    tint.copy(skin);
    const spotOf = (cx: number, cy: number, cz: number, r: number) => 1 - soft(r * 0.25, r, Math.hypot(s - cx, y - cy, z - cz));
    tint.lerp(blush, 0.3 * spotOf(0.036, -0.03, 0.01, 0.03) + 0.34 * spotOf(0, -0.036, 0.038, 0.02));
    tint.lerp(blush, 0.4 * soft(0.2, 0.9, ears(i)));
    // The skin around the eyes is thinner and a little darker.
    tint.lerp(blush, 0.22 * spotOf(0.03, -0.004, 0.012, 0.02));
    tint.multiplyScalar(1 + 0.02 * Math.sin(x * 310 + 3 * Math.sin(y * 170)) * Math.sin(y * 290 + 2 * Math.sin(z * 210)));
    tint.lerp(lip, 0.8 * soft(0.12, 0.55, lips(i)));
    tint.lerp(shade, 0.72 * scalp(i));
    if (face.beard) tint.lerp(shade, 0.8 * beard(i));
    else tint.lerp(shade, 0.1 * beard(i)); // A shaved jaw is never quite the colour of the cheek.
    // A soft base under the brow hairs.
    const along = (s - 0.0125) / 0.0345;
    const brow = 0.0204 - 0.0034 * (1 - soft(0, 0.45, along)) + 0.0036 * Math.sin(Math.min(1, along * 1.35) * 1.75) - 0.0036 * soft(0.66, 1, along);
    if (z > -0.02) tint.lerp(dark, 0.42 * soft(0.0045, 0.001, Math.abs(y - brow)) * soft(-0.05, 0.1, along) * soft(1.05, 0.85, along));
    const light = 0.1 + 0.9 * open[i];
    tint.toArray(colors, i * 3);
    colors[i * 3] *= 0.22 + 0.78 * light;
    colors[i * 3 + 1] *= light;
    colors[i * 3 + 2] *= light;
  }
  const surface = (p: ArrayLike<number>, n: ArrayLike<number>, c: ArrayLike<number>, index: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(index);
    return g;
  };
  const parts: Baked[] = [{ geometry: surface(points, normals, colors, tris), morphs, material: "flesh" }];

  // Eyes: a ball with an iris, a pupil and the small reflection that makes someone look awake.
  for (const { at, r } of balls) {
    const g = new THREE.SphereGeometry(r * 0.1, 28, 40);
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position;
    const c: number[] = [];
    const [white, iris, ring] = [new THREE.Color("#d8cdc6"), new THREE.Color(face.eyes), new THREE.Color(face.eyes).multiplyScalar(0.25)];
    for (let i = 0; i < p.count; i++) {
      const off = Math.hypot(p.getX(i), p.getY(i)) / (r * 0.1);
      const front = p.getZ(i) > 0;
      tint.copy(white).multiplyScalar(1 - 0.35 * soft(0.55, 1, off));
      if (front && off < 0.47) tint.copy(ring).lerp(iris, soft(0.46, 0.36, off));
      if (front && off < 0.2) tint.set("#070505");
      c.push(tint.r, tint.g, tint.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    const middle = at.map((v, k) => (v - origin[k]) * 0.1 + EYES[k]) as V3;
    g.rotateX(face.gaze[0]).rotateY(face.gaze[1]).translate(...middle);
    parts.push({ geometry: g, material: "eyes" });
    const glint = new THREE.SphereGeometry(0.0008, 8, 6);
    const look = new THREE.Vector3(0.28, 0.3, 0.93).normalize().multiplyScalar(r * 0.1 + 0.0002);
    glint.scale(1, 1, 0.4).translate(middle[0] + look.x, middle[1] + look.y, middle[2] + look.z);
    glint.setAttribute("color", new THREE.Float32BufferAttribute(new Array(glint.attributes.position.count * 3).fill(1), 3));
    parts.push({ geometry: glint, material: "eyes" });
  }

  // Long on top, cut closer towards the ears and neck.
  const onTop = (i: number) => soft(0.03, 0.075, spot(i)[1] + 0.12 * Math.max(0, -spot(i)[2] - 0.12));
  // A close layer of hair over the scalp and jaw, so no skin shows between the locks.
  const thick = (i: number) => {
    const top = onTop(i);
    return Math.max(scalp(i) * (0.0014 + (face.cut === "crop" ? 0.0085 : 0.0075) * top), face.beard ? beard(i) * 0.0032 : 0);
  };
  const under = once.faces.filter((f) => f.every((i) => thick(i) > 0.0004) && f.some((i) => thick(i) > 0.001));
  const layer = { p: [] as number[], n: [] as number[], c: [] as number[], from: [] as number[] };
  const moved = new Map<number, number>();
  const cover = under.map((f) => f.map((i) => {
    if (!moved.has(i)) {
      moved.set(i, moved.size);
      const out = thick(i) - 0.0006;
      for (let k = 0; k < 3; k++) layer.p.push(points[i * 3 + k] + normals[i * 3 + k] * out);
      layer.n.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
      tint.copy(shade).multiplyScalar(0.8).toArray(layer.c, layer.c.length);
      layer.from.push(i);
    }
    return moved.get(i)!;
  }));
  const coverIndex = cover.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  const settled = Float64Array.from(layer.p);
  parts.push({ geometry: surface(layer.p, normalsOf(settled, coverIndex), layer.c, coverIndex), material: "hair", morphs: morphs.map((m) => Float32Array.from(layer.p, (_, k) => m[layer.from[Math.floor(k / 3)] * 3 + (k % 3)])) });

  // Hair, brows and beard: locks that start on the skin and follow the way hair grows.
  const rnd = random(face.beard ? 5 : 9);
  const none = () => ({ p: [] as number[], n: [] as number[], c: [] as number[], index: [] as number[], from: [] as number[] });
  const [locks, brows] = [none(), none()];
  let strands = locks;
  const nearest = (q: V3) => {
    let [best, far] = [0, Infinity];
    for (let i = 0; i < count; i++) {
      const d = (points[i * 3] - q[0]) ** 2 + (points[i * 3 + 1] - q[1]) ** 2 + (points[i * 3 + 2] - q[2]) ** 2;
      if (d < far && normals[i * 3] * (q[0]) + normals[i * 3 + 2] * (q[2]) > -0.05) [best, far] = [i, d];
    }
    return best;
  };
  const lock = (start: number, flow: (at: V3, t: number) => V3, long: number, wide: number, lift: (t: number) => number, color: THREE.Color, steps: number) => {
    let at: V3 = [points[start * 3], points[start * 3 + 1], points[start * 3 + 2]];
    let on = start;
    const first = strands.p.length / 3;
    const tone = 0.8 + rnd() * 0.4;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const n: V3 = [normals[on * 3], normals[on * 3 + 1], normals[on * 3 + 2]];
      const way = new THREE.Vector3(...flow([at[0], at[1] - EYES[1], at[2] - EYES[2]], t));
      const up = new THREE.Vector3(...n);
      way.addScaledVector(up, -way.dot(up)).normalize();
      const side = way.clone().cross(up).normalize();
      // Height above the skin, and rounded across so light runs along it.
      const rise = lift(t);
      const w = wide * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.2))) * (1 - 0.82 * soft(0.55, 1, t));
      const skinAt = [points[on * 3], points[on * 3 + 1], points[on * 3 + 2]];
      const above = (at[0] - skinAt[0]) * n[0] + (at[1] - skinAt[1]) * n[1] + (at[2] - skinAt[2]) * n[2];
      const base = at.map((v, k) => v + n[k] * (rise - above)) as V3;
      for (const [across, high] of [[-1, 0], [0, 0.2], [1, 0]]) {
        strands.p.push(...base.map((v, k) => v + side.getComponent(k) * across * w * 0.5 + n[k] * high * w));
        const m = up.clone().addScaledVector(side, across * 0.45).normalize();
        strands.n.push(m.x, m.y, m.z);
        const dim = tone * (0.55 + 0.45 * soft(0, 0.5, t)) * (across ? 0.86 : 1.08);
        strands.c.push(color.r * dim, color.g * dim, color.b * dim);
        strands.from.push(on);
      }
      if (s < steps) {
        const a = first + s * 3;
        for (const k of [0, 1]) strands.index.push(a + k, a + k + 1, a + k + 3, a + k + 1, a + k + 4, a + k + 3);
      }
      at = base.map((v, k) => v + way.getComponent(k) * (long / steps)) as V3;
      on = nearest(at);
    }
  };
  const pick = (chance: (i: number) => number, apart: number) => {
    const chosen: number[] = [];
    const order = Array.from({ length: count }, (_, i) => i).map((i) => [rnd(), i]).sort((a, b) => a[0] - b[0]);
    for (const [, i] of order) {
      const want = chance(i);
      if (want < 0.35) continue;
      const gap = apart / Math.sqrt(want);
      if (chosen.every((j) => (points[j * 3] - points[i * 3]) ** 2 + (points[j * 3 + 1] - points[i * 3 + 1]) ** 2 + (points[j * 3 + 2] - points[i * 3 + 2]) ** 2 > gap * gap)) chosen.push(i);
    }
    return chosen;
  };
  const hairColor = (i: number) => {
    const [, y, z] = spot(i);
    const temple = soft(0.055, 0.01, y) * soft(-0.15, -0.05, z);
    return dark.clone().lerp(new THREE.Color("#a9a39c"), clamp(face.grey * (0.2 + 0.8 * temple) * (0.7 + 0.4 * rnd())));
  };
  for (const i of pick((i) => scalp(i) * soft(0.0, 0.3, onTop(i) + 0.12), 0.0056)) {
    const top = onTop(i);
    const [x, , z] = spot(i);
    const messy = (rnd() - 0.5) * (face.cut === "crop" ? 0.9 : 0.35);
    const flow = (at: V3, t: number): V3 => {
      const sides: V3 = [0.12 * Math.sign(at[0]) , -1, -0.55];
      const over: V3 = face.cut === "crop" ? [0.55 + messy, 0, 0.75 - 1.1 * soft(-0.06, -0.14, z)] : [(x < -0.028 ? -0.7 : 1) + messy, 0, -0.35 + 0.3 * t];
      return sides.map((v, k) => v + (over[k] - v) * top) as V3;
    };
    const long = (0.012 + (face.cut === "crop" ? 0.026 : 0.036) * top) * (0.8 + rnd() * 0.45);
    const high = (0.002 + (face.cut === "crop" ? 0.013 : 0.012) * top) * (0.75 + rnd() * 0.5);
    const front = soft(-0.02, 0.012, z) * top;
    lock(i, flow, long, 0.0044 + 0.0022 * top, (t) => high * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.5)) + front * 0.007 * Math.sin(Math.PI * Math.min(1, t * 1.1)) - 0.8 * high * soft(0.55, 1, t), hairColor(i), top > 0.4 ? 5 : 3);
  }
  if (face.beard) for (const i of pick(beard, 0.0058)) {
    const s = Math.abs(spot(i)[0]);
    const chin = soft(0.035, 0.0, s) * soft(-0.075, -0.1, spot(i)[1]);
    lock(i, (at) => [Math.sign(at[0]) * (at[1] > -0.07 && s < 0.03 ? 0.8 : -0.15) + (rnd() - 0.5) * 0.5, -1, 0.25], 0.011 + 0.006 * chin, 0.0028, (t) => 0.0028 + (0.0014 + 0.003 * chin) * t, hairColor(i).lerp(new THREE.Color("#a9a39c"), face.grey * 0.5 * chin), 2);
  }
  strands = brows;
  // Brows: short hairs that fan up at the inner end and lie flat towards the temple.
  for (const side of [-1, 1]) for (let k = 0; k < 60; k++) {
    const t = (k + rnd() * 0.8) / 60;
    const thick = 0.0027 * (1 - 0.6 * t) * (0.6 + 0.4 * soft(0, 0.15, t));
    const x = side * (0.0125 + 0.0345 * t);
    const y = EYES[1] + 0.0184 - 0.0034 * (1 - soft(0, 0.45, t)) + 0.0036 * Math.sin(Math.min(1, t * 1.35) * 1.75) - 0.0036 * soft(0.66, 1, t) + (rnd() - 0.5) * 2 * thick;
    const on = (() => {
      let [best, far] = [0, Infinity];
      for (let i = 0; i < count; i++) if (normals[i * 3 + 2] > 0.1) {
        const d = (points[i * 3] - x) ** 2 + (points[i * 3 + 1] - y) ** 2;
        if (d < far) [best, far] = [i, d];
      }
      return best;
    })();
    lock(on, () => [side * (0.35 + 0.65 * soft(0, 0.3, t)), 0.7 - 0.95 * soft(0, 0.5, t), -0.2], 0.0064, 0.0019, () => 0.0005, skin.clone().lerp(dark, 0.78), 2);
    // Start exactly where asked, not at the nearest point of the mesh.
    const [dx, dy] = [x - points[on * 3], y - points[on * 3 + 1]];
    const slope = (dx * normals[on * 3] + dy * normals[on * 3 + 1]) / normals[on * 3 + 2];
    for (let v = strands.p.length - 27; v < strands.p.length; v += 3) {
      strands.p[v] += dx;
      strands.p[v + 1] += dy;
      strands.p[v + 2] -= slope;
    }
  }
  for (const [material, set] of [["hair", locks], ["brows", brows]] as const) parts.push({
    geometry: surface(set.p, set.n, set.c, set.index), material,
    morphs: morphs.map((m) => Float32Array.from(set.p, (_, k) => m[set.from[Math.floor(k / 3)] * 3 + (k % 3)])),
  });
  return parts;
}

function eyeballs(shaped: Float64Array) {
  const balls: { at: number[]; r: number }[] = [];
  for (const group of ["helper-l-eye", "helper-r-eye"]) {
    let on = false;
    const used = new Set<number>();
    for (const l of lines("3dobjs/base.obj")) {
      if (l.startsWith("g ")) on = l.trim() === `g ${group}`;
      else if (on && l.startsWith("f ")) l.slice(2).trim().split(/\s+/).forEach((c) => used.add(parseInt(c) - 1));
    }
    const range = [0, 1, 2].map((c) => {
      const all = [...used].map((v) => shaped[v * 3 + c]);
      return [Math.min(...all), Math.max(...all)];
    });
    const r = (range[0][1] - range[0][0] + range[1][1] - range[1][0]) / 4;
    balls.push({ at: [(range[0][0] + range[0][1]) / 2, (range[1][0] + range[1][1]) / 2, range[2][1] - r * 1.08], r });
  }
  return balls;
}
