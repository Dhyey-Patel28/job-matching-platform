import * as THREE from "three";
import type { Breeze } from "./wind";

type Pen = CanvasRenderingContext2D;
const CELL = 256;

// Each piece is drawn hanging from the top of a square cell, 1.3 metres wide and tall.
const shirt = (c: Pen, sleeve: number) => {
  c.moveTo(74, 6); c.lineTo(104, 4); c.quadraticCurveTo(128, 26, 152, 4); c.lineTo(182, 6);
  c.lineTo(226, sleeve - 10); c.lineTo(196, sleeve + 4); c.lineTo(180, 62);
  c.quadraticCurveTo(184, 130, 187, 204); c.quadraticCurveTo(128, 214, 69, 204); c.quadraticCurveTo(72, 130, 76, 62);
  c.lineTo(60, sleeve + 4); c.lineTo(30, sleeve - 10);
};
const trousers = (c: Pen) => {
  c.moveTo(80, 4); c.lineTo(176, 4); c.lineTo(188, 236); c.lineTo(139, 238); c.lineTo(128, 78); c.lineTo(117, 238); c.lineTo(68, 236);
};
const towel = (w: number, h: number) => (c: Pen) => {
  c.moveTo(128 - w, 4); c.quadraticCurveTo(128, 12, 128 + w, 4); c.lineTo(126 + w, h); c.quadraticCurveTo(128, h + 7, 130 - w, h - 3);
};
const PIECES: { x: number; long: number; color: string; edge: string; cut: (c: Pen) => void; bands?: number[] }[] = [
  { x: -3.05, long: 0.85, color: "#cfc6b6", edge: "#a89f92", cut: (c) => shirt(c, 78) },
  { x: -1.95, long: 0.9, color: "#9c5546", edge: "#7a4036", cut: towel(66, 178), bands: [150, 162] },
  { x: -0.75, long: 0.95, color: "#6c87ad", edge: "#50688c", cut: (c) => shirt(c, 150) },
  { x: 0.4, long: 1.2, color: "#46557c", edge: "#34415f", cut: trousers },
  { x: 1.45, long: 0.65, color: "#d6d0c4", edge: "#b3ac9f", cut: towel(52, 128), bands: [14] },
  { x: 2.75, long: 0.85, color: "#b98a52", edge: "#93693a", cut: (c) => shirt(c, 72) },
];

/** Clothes on a line across the alley, moving a little in the evening air. */
export function washing(y: number, z: number, paint: (w: number, h: number, draw: (c: Pen) => void) => THREE.Texture, air: Breeze) {
  const map = paint(CELL * PIECES.length, CELL, (c) => {
    PIECES.forEach(({ color, edge, cut, bands }, i) => {
      c.save();
      c.translate(i * CELL, 0);
      c.beginPath();
      cut(c);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.clip();
      // Soft vertical creases, a hem, and the darker inside of the neck.
      for (let n = 0; n < 9; n++) {
        const x = 40 + n * 22 + Math.sin(n * 5 + i) * 7;
        const g = c.createLinearGradient(x - 9, 0, x + 9, 0);
        g.addColorStop(0, "rgba(20,20,50,0)"); g.addColorStop(0.5, `rgba(20,20,50,${0.1 + (n % 3) * 0.05})`); g.addColorStop(1, "rgba(20,20,50,0)");
        c.fillStyle = g;
        c.fillRect(x - 9, 0, 18, CELL);
      }
      c.fillStyle = edge;
      for (const band of bands ?? []) c.fillRect(0, band, CELL, 5);
      c.strokeStyle = edge;
      c.lineWidth = 5;
      c.stroke();
      c.restore();
    });
  });
  const parts: number[][] = [[], [], []];
  // Each piece is its own pendulum: long, heavy ones swing slower than short ones.
  const swings = PIECES.map(({ x, long }) => air.add(x, 0.5 / Math.sqrt(long * 0.67), 0.12, 0.34 / (0.6 + 0.5 * long), 0.8));
  const index: number[] = [];
  const N = 14;
  PIECES.forEach(({ x }, i) => {
    const first = parts[0].length / 3;
    for (let r = 0; r <= N; r++) for (let q = 0; q <= N; q++) {
      const [u, v] = [q / N, r / N];
      // Hangs flat at the pegs and falls into folds below them.
      const fold = (Math.sin(u * 19 + i * 2) * 0.045 + Math.sin(u * 8 + i) * 0.05) * v;
      parts[0].push(x + (u - 0.5) * 1.3 * (1 - v * 0.05), -v * 1.3, fold);
      parts[1].push((i + u) / PIECES.length, 1 - v);
      parts[2].push(i);
      if (r < N && q < N) {
        const a = first + r * (N + 1) + q;
        index.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(parts[0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(parts[1], 2));
  geometry.setAttribute("piece", new THREE.Float32BufferAttribute(parts[2], 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const time = { value: 0 };
  const lean = { value: PIECES.map(() => new THREE.Vector2()) };
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { time, lean });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\nuniform float time; uniform vec2 lean[${PIECES.length}]; attribute float piece;`).replace("#include <begin_vertex>", `#include <begin_vertex>
      float hang = -position.y;
      vec2 air = lean[int(piece + 0.5)];
      // Swings from the line, the free end a little further, and keeps its length while it does.
      float turn = air.x * (0.75 + 0.35 * hang);
      transformed.z += hang * sin(turn);
      transformed.y += hang * (1.0 - cos(turn));
      // A ripple runs down the cloth while the wind is in it.
      transformed.z += hang * air.y * 0.05 * sin(time * 4.6 - hang * 5.0 + position.x * 2.4);
      transformed.x += hang * air.y * 0.02 * sin(time * 2.9 + piece * 1.7);`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return {
    mesh,
    move(now: number) {
      time.value = now;
      swings.forEach((s, i) => lean.value[i].set(s.lean, s.force));
    },
  };
}
