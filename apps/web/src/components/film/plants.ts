import * as THREE from "three";
import type { Breeze } from "./wind";

/*
 * The plants on the street, each grown by the rules of its own kind: where leaves leave the stem, how they
 * taper, fold along the middle and droop under their weight. The wind bends them as they are drawn.
 */

type V = THREE.Vector3;
export type Kind = "rubber" | "fern" | "palm" | "olive" | "grass" | "geranium";
type Random = () => number;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = v(0, 1, 0);
const MAX = 10;

export function garden(air: Breeze) {
  const swings: ReturnType<Breeze["add"]>[] = [];
  const lean = { value: Array.from({ length: MAX }, () => new THREE.Vector2()) };
  const time = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { lean, time });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 wind; uniform vec2 lean[${MAX}]; uniform float time;`).replace("#include <begin_vertex>", `#include <begin_vertex>
      vec2 air = lean[int(wind.x + 0.5)];
      // The plant bends from the pot up; what goes sideways also comes down a little.
      float over = air.x * wind.y;
      transformed.x += over;
      transformed.z += over * 0.35;
      transformed.y -= 0.6 * over * air.x;
      // Leaves shiver on top of that, quicker and only while the air moves.
      float shiver = wind.z * air.y * (sin(time * 5.3 + wind.w * 3.0) * 0.6 + sin(time * 8.9 + wind.w * 7.0) * 0.4);
      transformed.y += shiver * 0.03;
      transformed.x += shiver * 0.014;`);
    // Leaves are thin: light from above and behind comes through them, so undersides glow green, not black.
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      normal = normalize(normal + 0.55 * normalize((viewMatrix * vec4(0.0, 1.0, 0.35, 0.0)).xyz));`).replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= 2.1;`);
  };

  const grow = (kind: Kind, at: V, size: number, rnd: Random, open: number) => {
    const [position, color, wind, index]: number[][] = [[], [], [], []];
    const plant = swings.length;
    const [beat, damping, give] = { rubber: [1.1, 0.22, 0.05], fern: [1.5, 0.2, 0.12], palm: [0.8, 0.16, 0.11], olive: [0.9, 0.14, 0.15], grass: [1.0, 0.13, 0.3], geranium: [1.7, 0.22, 0.14] }[kind];
    swings.push(air.add(at.x, beat, damping, give, open));
    const spread = (amount: number) => (rnd() - 0.5) * 2 * amount;
    const tone = (c: string, dark: number) => new THREE.Color(c).multiplyScalar(dark);
    /** `high`: how far up the plant (0 to 1), `loose`: how freely this spot flutters. */
    const point = (p: V, c: THREE.Color, high: number, loose: number, phase: number) => {
      position.push(at.x + p.x * size, at.y + p.y * size, at.z + p.z * size);
      color.push(c.r, c.g, c.b);
      wind.push(plant, high ** 1.5 * size, loose * size, phase);
      return position.length / 3 - 1;
    };
    /** A leaf: starts at `from`, heads along `way`, and gravity turns it down as it gets longer. */
    const leaf = (from: V, way: V, long: number, wide: number, droop: number, c: string, o: { steps?: number; fold?: number; full?: number; edge?: string; twist?: number; vein?: number } = {}) => {
      const { steps = 5, fold = 0.25, full = 0.42, edge, twist = 0, vein = 1.18 } = o;
      const phase = rnd() * 6.28;
      const shade = 0.78 + rnd() * 0.4;
      const p = from.clone();
      const d = way.clone().normalize();
      const roll = twist * spread(1);
      let before: number[] = [];
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const side = d.clone().cross(UP);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
        side.normalize().applyAxisAngle(d, roll * t);
        const top = side.clone().cross(d).normalize();
        // Widest at `full`, a rounded base and a drawn-out tip.
        const w = wide * Math.max(0.09, t < full ? Math.sin((t / full) * Math.PI * 0.5) ** 0.7 : Math.cos(((t - full) / (1 - full)) * Math.PI * 0.5) ** 0.85) * 0.5; // never quite a point, or the tip has no direction to be lit from
        const high = Math.min(1, Math.max(0, p.y));
        const light = shade * (0.72 + 0.38 * t);
        const row = [-1, 0, 1].map((k) => point(
          p.clone().addScaledVector(side, k * w).addScaledVector(top, Math.abs(k) * w * fold),
          tone(k && edge ? edge : c, light * (k ? 1 : vein)), high, t * t * (0.5 + 0.5 * Math.abs(k)), phase + t,
        ));
        if (s) for (const k of [0, 1]) index.push(before[k], before[k + 1], row[k], before[k + 1], row[k + 1], row[k]);
        before = row;
        p.addScaledVector(d, long / steps);
        d.addScaledVector(UP, (-droop * (0.4 + t)) / steps).normalize();
      }
    };
    /** A stem through some points, thinner towards the end. */
    const stem = (points: V[], thick: number, c: string) => {
      let before: number[] = [];
      points.forEach((p, i) => {
        const t = i / (points.length - 1);
        const d = (points[i + 1] ?? p).clone().sub(points[i - 1] ?? p).normalize();
        const a = d.clone().cross(Math.abs(d.y) > 0.9 ? v(1, 0, 0) : UP).normalize();
        const b = a.clone().cross(d);
        const r = thick * (1 - 0.6 * t);
        const row = [0, 1, 2, 3, 4].map((k) => point(p.clone().addScaledVector(a, Math.cos(k * 1.2566) * r).addScaledVector(b, Math.sin(k * 1.2566) * r), tone(c, 0.8 + 0.3 * Math.cos(k * 1.2566)), Math.min(1, Math.max(0, p.y)), 0, 0));
        if (i) for (let k = 0; k < 5; k++) index.push(before[k], row[k], before[(k + 1) % 5], before[(k + 1) % 5], row[k], row[(k + 1) % 5]);
        before = row;
      });
    };
    const round = (a: number, up: number) => v(Math.cos(a), up, Math.sin(a));

    if (kind === "rubber") {
      // Broad glossy leaves in a spiral up three uneven stems; new ones at the top are small and stand up.
      for (const [lx, lz, tall] of [[0.05, 0.02, 0.56], [-0.09, 0.05, 0.4], [0.03, -0.08, 0.3]]) {
        const line = [0, 0.33, 0.66, 1].map((t) => v(lx * t * 1.6 + spread(0.012), 0.19 + tall * t, lz * t * 1.6 + spread(0.012)));
        stem(line, 0.0095, "#6b5138");
        const curve = new THREE.CatmullRomCurve3(line);
        const count = Math.round(tall * 19);
        for (let i = 0; i < count; i++) {
          const t = 0.16 + (0.84 * (i + 0.5)) / count;
          const from = curve.getPoint(t);
          const way = round(i * 2.4 + lx * 40, 0.35 + 0.9 * t * t).normalize();
          const stalk = from.clone().addScaledVector(way, 0.03);
          stem([from, stalk], 0.0035, "#7d6a3c");
          leaf(stalk, way, 0.2 * (1.1 - 0.45 * t) * (0.85 + rnd() * 0.3), 0.105 * (1.1 - 0.45 * t), 1.0 - 0.6 * t + spread(0.2), t > 0.9 ? "#6f9a4a" : ["#2c5a38", "#336542", "#264f36"][i % 3], { steps: 6, fold: 0.22, full: 0.45, twist: 0.35, vein: 1.5 });
        }
      }
    } else if (kind === "fern") {
      // Arching fronds, each a row of small leaflets that shorten towards the tip.
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4 + spread(0.25);
        const inner = i / 17;
        const long = 0.36 * (0.75 + rnd() * 0.4) * (1 - inner * 0.35);
        const p = v(Math.cos(a) * 0.02, 0.18, Math.sin(a) * 0.02);
        const d = round(a, 0.75 + inner * 1.8).normalize();
        const line = [p.clone()];
        for (let s = 1; s <= 11; s++) {
          p.addScaledVector(d, long / 11);
          d.addScaledVector(UP, -0.1 - 0.022 * s).normalize();
          line.push(p.clone());
          const across = d.clone().cross(UP).normalize();
          const size2 = 0.062 * Math.sin(Math.PI * Math.min(0.97, 0.2 + s / 13.5));
          for (const k of [-1, 1]) leaf(p, across.clone().multiplyScalar(k).addScaledVector(d, 0.45), size2, 0.017, 0.5, ["#4f8a3f", "#5f9a48", "#447a3a"][i % 3], { steps: 2, fold: 0.1, full: 0.3 });
        }
        stem(line, 0.0024, "#6d7d3a");
      }
    } else if (kind === "palm") {
      // Tall canes, each opening into a feather of long narrow leaflets.
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4 + spread(0.3);
        const tall = 0.32 + rnd() * 0.24;
        const p = v(Math.cos(a) * 0.035, 0.18, Math.sin(a) * 0.035);
        const d = round(a, 3.4 - i * 0.12).normalize();
        const line = [p.clone()];
        const steps = 18;
        for (let s = 1; s <= steps; s++) {
          p.addScaledVector(d, (tall + 0.32) / steps);
          d.add(round(a, -0.7).multiplyScalar(0.0042 * s)).normalize();
          line.push(p.clone());
          const t = (s - 7) / (steps - 7);
          if (t < 0) continue;
          const across = d.clone().cross(UP).normalize();
          for (const k of [-1, 1]) leaf(p, across.clone().multiplyScalar(k).addScaledVector(d, 0.75 + t), 0.19 * Math.sin(Math.PI * (0.25 + 0.62 * t)) * (0.85 + rnd() * 0.3), 0.017, 0.75, ["#4c8045", "#3c6e3e", "#5b8f4c"][(i + s) % 3], { steps: 3, fold: 0.35, full: 0.3 });
        }
        stem(line, 0.0055, "#8a9a4e");
      }
    } else if (kind === "olive") {
      // A small standard tree: a bent trunk and fine silvery leaves in loose sprays.
      const trunk = [v(0, 0.17, 0), v(0.012 + spread(0.02), 0.32, 0.01), v(spread(0.025), 0.47, spread(0.02)), v(0, 0.6, 0)];
      stem(trunk, 0.013, "#7a6a58");
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4;
        const up = 1 - (2 * (i + 0.5)) / 26;
        const out = Math.sqrt(1 - up * up);
        const from = v(0, 0.56 + up * 0.05, 0);
        const reach = 0.15 + rnd() * 0.08;
        const end = v(Math.cos(a) * out * reach, 0.66 + up * reach * 0.95, Math.sin(a) * out * reach);
        const mid = from.clone().lerp(end, 0.55).add(v(0, 0.025, 0));
        stem([from, mid, end], 0.0032, "#77695a");
        for (let k = 0; k < 11; k++) {
          const t = 0.25 + (0.75 * k) / 10;
          const p = t < 0.55 ? from.clone().lerp(mid, t / 0.55) : mid.clone().lerp(end, (t - 0.55) / 0.45);
          leaf(p, end.clone().sub(from).normalize().multiplyScalar(0.7).add(v(spread(1), spread(0.8), spread(1))), 0.048 + rnd() * 0.022, 0.0125, 0.35, ["#6f8a66", "#5c7a58", "#8a9f80"][k % 3], { steps: 2, fold: 0.2, full: 0.45 });
        }
      }
    } else if (kind === "grass") {
      // A fountain of thin blades with a few feathery heads: the first thing to show a breeze.
      for (let i = 0; i < 95; i++) {
        const a = rnd() * 6.28;
        const out = Math.sqrt(rnd());
        leaf(v(Math.cos(a) * out * 0.07, 0.17, Math.sin(a) * out * 0.07), round(a + spread(0.5), 2.6 - out * 1.3), 0.4 + rnd() * 0.3, 0.0095, 0.75 + out * 0.9 + rnd() * 0.3, ["#7f9a4c", "#93a657", "#66853f", "#b0a865"][i % 4], { steps: 6, fold: 0.5, full: 0.2, twist: 0.8 });
      }
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const line = [0, 0.4, 0.75, 1].map((t) => v(Math.cos(a) * (0.03 + 0.15 * t * t), 0.17 + 0.62 * t * (1 - 0.1 * t), Math.sin(a) * (0.03 + 0.15 * t * t)));
        stem(line, 0.0026, "#a89a62");
        for (let k = 0; k < 9; k++) leaf(line[3].clone().lerp(line[2], k * 0.075), v(spread(0.6), 1, spread(0.6)), 0.045, 0.008, 0.3, "#cdb98a", { steps: 2, full: 0.4 });
      }
    } else {
      // Geranium: round scalloped leaves low down, clusters of red flowers above them.
      for (let i = 0; i < 44; i++) {
        const a = i * 2.4;
        const r = 0.035 + 0.13 * Math.sqrt(i / 44);
        const p = v(Math.cos(a) * r, 0.24 + 0.13 * (1 - (i / 44) ** 2) + spread(0.02), Math.sin(a) * r);
        stem([v(Math.cos(a) * 0.03, 0.17, Math.sin(a) * 0.03), p], 0.0026, "#6f8547");
        const n = round(a, 1.6).normalize();
        const [x, y] = [n.clone().cross(UP).normalize(), v(0, 0, 0)];
        y.copy(n).cross(x);
        const phase = rnd() * 6;
        const c = ["#4f8443", "#5e934c", "#45773f"][i % 3];
        const middle = point(p, tone(c, 0.7), p.y, 0.1, phase);
        const ring = Array.from({ length: 12 }, (_, k) => {
          const w = 0.036 * (0.92 + 0.1 * (k % 2)) * (k === 0 ? 0.45 : 1);
          return point(p.clone().addScaledVector(x, Math.sin(k * 0.5236) * w).addScaledVector(y, Math.cos(k * 0.5236) * w).addScaledVector(n, 0.009), tone(c, 0.95 + spread(0.1)), p.y, 0.5, phase);
        });
        ring.forEach((q, k) => index.push(middle, q, ring[(k + 1) % 12]));
      }
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4 + 0.7;
        const top = v(Math.cos(a) * (0.03 + 0.012 * i), 0.43 + rnd() * 0.07 - 0.006 * i, Math.sin(a) * (0.03 + 0.012 * i));
        stem([v(top.x * 0.4, 0.2, top.z * 0.4), top], 0.0026, "#7f9450");
        for (let k = 0; k < 11; k++) {
          const up = 1 - (1.5 * (k + 0.5)) / 11;
          const out = Math.sqrt(Math.max(0, 1 - up * up));
          const way = v(Math.cos(k * 2.4) * out, up, Math.sin(k * 2.4) * out);
          for (const turn of [-0.5, 0.5]) leaf(top.clone().addScaledVector(way, 0.014), way.clone().add(v(turn, 0.1, -turn)), 0.021, 0.019, 0.1, ["#d8413c", "#e65a48", "#c23436"][k % 3], { steps: 2, fold: 0.1, full: 0.6 });
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute("wind", new THREE.Float32BufferAttribute(wind, 4));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += 0.3 * size; // room to sway
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  return {
    grow,
    move(now: number) {
      time.value = now;
      swings.forEach((s, i) => lean.value[i].set(s.lean, s.force));
    },
  };
}
