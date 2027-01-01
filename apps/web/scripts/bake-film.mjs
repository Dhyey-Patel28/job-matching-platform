/*
 * Makes the ready-to-use files for the landing page film, so visitors' browsers don't have to:
 *   film/people.bin    the two people, simplified to what can be seen and packed small
 *   film/cloud-*.webp  the clouds
 * Run `npm run bake:film` after changing sculpt.ts, human.ts or the clouds below. Needs Node 22.18 or later.
 */
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { LOOKS, sculptPerson } from "./sculpt.ts";

const out = (name) => new URL(`../src/components/film/${name}`, import.meta.url);

// How much of the detail to keep. A head is about 70 pixels tall at its largest.
const KEEP = { body: { flesh: 0.2, cloth: 0.1 }, head: { flesh: 0.2, hair: 0.42, brows: 1, eyes: 0.3 } };

/** Joins every surface of one material that moves together, in the space of `root`. */
function gather(root, name, skip) {
  const [position, normal, color, index] = [[], [], [], []];
  const morphs = [[], [], []];
  const inverse = root.matrixWorld.clone().invert();
  const visit = (o) => {
    if (o === skip) return;
    if (o.isMesh && o.material.name === name) {
      const g = o.geometry.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld));
      const start = position.length / 3;
      const { r, g: green, b } = o.material.color;
      for (let v = 0; v < g.attributes.position.count; v++) {
        for (const [list, from] of [[position, g.attributes.position], [normal, g.attributes.normal]]) list.push(from.getX(v), from.getY(v), from.getZ(v));
        const c = g.attributes.color;
        // The deepest creases can come out darker than black.
        color.push(...(c ? [c.getX(v), c.getY(v), c.getZ(v)] : [r, green, b]).map((part) => Math.min(1, Math.max(0, part))));
      }
      for (const [m, moves] of morphs.entries()) for (let k = 0; k < g.attributes.position.count * 3; k++) moves.push(o.geometry.userData.morphs?.[m][k] ?? 0);
      for (const i of g.index.array) index.push(start + i);
    }
    o.children.forEach(visit);
  };
  visit(root);
  return { position: new Float32Array(position), normal, color, morphs, index: new Uint32Array(index) };
}

/** Removes the triangles nobody would miss, keeping edges, shading and colour. */
function simplify({ position, normal, color, index }, keep) {
  const extra = new Float32Array((position.length / 3) * 6);
  for (let v = 0; v < position.length / 3; v++) for (let c = 0; c < 3; c++) {
    extra[v * 6 + c] = normal[v * 3 + c];
    extra[v * 6 + 3 + c] = Math.sqrt(color[v * 3 + c]);
  }
  const goal = Math.floor((index.length * keep) / 3) * 3;
  const [fewer] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, extra, 6, [0.4, 0.4, 0.4, 0.8, 0.8, 0.8], null, goal, 0.05);
  // Number the points in the order they are used: neighbours stay close, which packs better.
  const renamed = new Map();
  const order = [];
  const faces = Array.from(fewer, (v) => {
    if (!renamed.has(v)) renamed.set(v, order.push(v) - 1);
    return renamed.get(v);
  });
  return { faces, order };
}

await MeshoptSimplifier.ready;
const header = {};
const planes = [];
for (const [who, look] of Object.entries(LOOKS)) {
  const { body, head, phone, report } = sculptPerson(look);
  console.log(who, "hands:", report.join("; "));
  body.updateMatrixWorld(true);
  const parts = [];
  for (const [on, root, name] of [["body", body, "flesh"], ["body", body, "cloth"], ["head", head, "flesh"], ["head", head, "hair"], ["head", head, "brows"], ["head", head, "eyes"]]) {
    const whole = gather(root, name, root === body ? head : null);
    const { faces, order } = simplify(whole, KEEP[on][name]);
    if (order.length > 65535) throw new Error("Too many points for one part");
    const box = [0, 1, 2].map((c) => {
      const all = order.map((v) => whole.position[v * 3 + c]);
      return [Math.min(...all), Math.max(...all)];
    });
    // Each number is stored as the step from the one before it, which leaves mostly small values.
    const steps = (values, Kind) => {
      let last = 0;
      if (values.some(Number.isNaN)) throw new Error("A value is missing");
      const packed = new Kind(values.length);
      values.forEach((v, i) => {
        packed[i] = v - last;
        last = v;
      });
      const bytes = new Uint8Array(packed.buffer);
      if (Kind === Uint8Array) return planes.push(bytes);
      planes.push(bytes.filter((_, i) => i % 2 === 0), bytes.filter((_, i) => i % 2 === 1));
    };
    // A corner is stored as how long ago its point was first used: 0 for a new one.
    let next = 0;
    const ago = Uint16Array.from(faces, (v) => (v === next ? (next++, 0) : next - v));
    for (const byte of [0, 1]) planes.push(new Uint8Array(ago.buffer).filter((_, i) => i % 2 === byte));
    for (let c = 0; c < 3; c++) steps(order.map((v) => Math.round(((whole.position[v * 3 + c] - box[c][0]) / (box[c][1] - box[c][0])) * 4095)), Uint16Array);
    for (let c = 0; c < 3; c++) steps(order.map((v) => Math.round(whole.normal[v * 3 + c] * 127 + 127)), Uint8Array);
    for (let c = 0; c < 3; c++) steps(order.map((v) => Math.round(Math.sqrt(whole.color[v * 3 + c]) * 255)), Uint8Array);
    // Expressions: how far each point moves for a smile, a blink and raised brows.
    const reach = on === "head" && name !== "eyes" ? Math.max(...whole.morphs.map((m) => m.reduce((far, v) => Math.max(far, Math.abs(v)), 0))) : 0;
    if (reach) for (const m of whole.morphs) for (let c = 0; c < 3; c++) steps(order.map((v) => Math.round((m[v * 3 + c] / reach) * 127) + 127), Uint8Array);
    parts.push({ on, name, reach, points: order.length, corners: faces.length, box });
    console.log(who, on, name, whole.index.length / 3, "->", faces.length / 3, "triangles");
  }
  header[who] = { nod: look.nod, turn: look.turn, head: head.position.toArray(), phone: [phone.position.toArray(), phone.quaternion.toArray()], parts };
}
const words = Buffer.from(JSON.stringify(header));
const length = Buffer.alloc(4);
length.writeUInt32LE(words.length);
const packed = gzipSync(Buffer.concat([length, words, ...planes.map((p) => Buffer.from(p))]), { level: 9 });
writeFileSync(out("people.bin"), packed);
console.log("people.bin", Math.round(packed.length / 1024), "KB");

/** Repeatable random numbers. */
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const smooth = (from, to, v) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** Soft layered noise, for clouds that don't look drawn. */
const roll = random(11);
for (let i = 0; i < 1560; i++) roll();
const grid = Float32Array.from({ length: 65536 }, roll);
const at = (x, y) => grid[(x & 255) + (y & 255) * 256];
const single = (x, y) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * u;
  const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
  return top + (low - top) * v;
};
const layers = (x, y) => {
  let [sum, size] = [0, 0.5];
  for (let n = 0; n < 5; n++) {
    sum += single(x, y) * size;
    [x, y, size] = [x * 2.03 + 17, y * 2.03 + 9, size / 2];
  }
  return sum;
};
const [W, H] = [640, 200];
for (const [name, seed, cover] of [["cloud-1", 3, 0.72], ["cloud-2", 41, 0.78]]) {
  const density = (x, y) => {
    const edge = Math.min(1, Math.max(0, 1 - Math.hypot((x / W - 0.5) * 2.05, (y / H - 0.52) * 2.15)));
    const bend = layers(x / 150 + seed, y / 60 + seed) * 1.6;
    return layers(x / 88 + bend + seed, y / 34 + bend * 0.6) + edge * 0.62 - cover;
  };
  const image = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = density(x, y);
    // Lit from underneath by the low sun.
    const lit = Math.min(1, Math.max(0, (d - density(x + 5, y + 11)) * 3.4 + 0.42));
    image.set([98 + 157 * lit, 72 + 100 * lit * lit, 142 - 22 * lit, d > 0 ? 235 * smooth(0, 0.34, d) : 0], (y * W + x) * 4);
  }
  const { size } = await sharp(image, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(out(`${name}.webp`).pathname.replace(/^\/(?=[A-Z]:)/i, ""));
  console.log(name, Math.round(size / 1024), "KB");
}
