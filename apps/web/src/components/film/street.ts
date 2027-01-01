import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/*
 * The landing page film: a street at dusk, with a home on the left and a shop on the right.
 * Units are metres. Both fronts face the camera at z = 0. Everything is drawn in code.
 */

/** Camera framing: what the middle of the picture looks at, and how many metres tall the picture is. */
type Shot = { x: number; y: number; tall: number; from: number; rise: number };

const WIDE: Shot[] = [
  { x: 0, y: 23, tall: 44, from: 0, rise: -11 },
  { x: -9.6, y: 11.4, tall: 6.6, from: 3.2, rise: 0.5 },
  { x: 10.9, y: 3.0, tall: 7.4, from: -3.4, rise: -1.2 },
  { x: 0.6, y: 11.2, tall: 23, from: 0, rise: -3 },
];
const PHONE: Shot[] = [
  { x: 0, y: 24, tall: 50, from: 0, rise: -9 },
  { x: -6.6, y: 13.5, tall: 10.6, from: 1.6, rise: 0.4 },
  { x: 7.6, y: 5.6, tall: 13, from: -1.8, rise: -3.8 },
  { x: 1.1, y: 17, tall: 45, from: 0, rise: -3 },
];

const HOME = { x: -6.6, y: 11.2, w: 3.2, h: 2.5 };
const SHOP = { x: 7.6, y: 1.95, w: 5.6, h: 2.9 };
const FOV = 32;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** Repeatable random numbers, so the street looks the same on every visit. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, color = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function brick(base: [number, number, number], bump: boolean) {
  const texture = paint(512, 512, (c) => {
    const rnd = random(7);
    c.fillStyle = bump ? "#333" : `rgb(${base.map((v) => v * 0.62).join(",")})`;
    c.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 32; row++) {
      for (let col = -1; col < 9; col++) {
        const shade = 0.82 + rnd() * 0.36;
        c.fillStyle = bump ? `rgb(${[1, 1, 1].map(() => 170 + shade * 50).join(",")})` : `rgb(${base.map((v) => v * shade).join(",")})`;
        c.fillRect(col * 64 + (row % 2) * 32 + 2, row * 16 + 2, 60, 12);
      }
    }
  }, !bump);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / 2.2, 1 / 2.2);
  return texture;
}

/** What you see through an ordinary window: evening sky in the glass, or someone's lit room. */
function pane(kind: number) {
  return paint(192, 256, (c) => {
    const lit = kind > 3;
    const fill = (stops: string[]) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
      c.fillStyle = g;
      c.fillRect(0, 0, 192, 256);
    };
    fill(lit ? [["#b8692a", "#ffc163", "#e98f3c"], ["#8f4a25", "#f3a04b", "#a9592a"], ["#c98a45", "#ffdb94", "#e2a04e"]][kind % 3] : ["#080f22", "#16254a", "#2c3a63"]);
    if (lit) {
      // Lamp, shelf and plant, kept loose: they are only ever seen from across the street.
      const glow = c.createRadialGradient(130, 90, 4, 130, 90, 90);
      glow.addColorStop(0, "rgba(255,244,205,.95)");
      glow.addColorStop(1, "rgba(255,210,130,0)");
      c.fillStyle = glow;
      c.fillRect(0, 0, 192, 256);
      c.fillStyle = "rgba(60,26,18,.75)";
      if (kind % 2) {
        c.fillRect(14, 120, 66, 5);
        for (let i = 0; i < 6; i++) c.fillRect(17 + i * 10, 92 + ((i * 7) % 11), 7, 28 - ((i * 7) % 11));
      } else {
        c.beginPath();
        for (const [x, y] of [[36, 178], [54, 160], [66, 184], [46, 196]]) c.ellipse(x, y, 17, 27, x, 0, 7);
        c.fill();
        c.fillRect(36, 206, 32, 50);
      }
    } else {
      c.fillStyle = "rgba(140,196,255,.13)";
      c.beginPath();
      c.moveTo(0, 150); c.lineTo(150, 0); c.lineTo(192, 0); c.lineTo(192, 24); c.lineTo(0, 210);
      c.fill();
    }
    if (kind % 4 === 1) {
      c.fillStyle = lit ? "rgba(255,226,170,.88)" : "#33436b";
      c.fillRect(0, 0, 192, 84);
    } else if (kind % 4 === 2) {
      c.fillStyle = lit ? "rgba(214,120,66,.95)" : "#25345a";
      for (const x of [0, 146]) c.fillRect(x, 0, 46, 256);
      c.fillStyle = "rgba(20,14,30,.22)";
      for (const x of [8, 24, 38, 152, 168, 182]) c.fillRect(x, 0, 5, 256);
    }
    // Shade under the top of the opening gives the wall its thickness.
    const top = c.createLinearGradient(0, 0, 0, 40);
    top.addColorStop(0, "rgba(6,10,24,.75)");
    top.addColorStop(1, "rgba(6,10,24,0)");
    c.fillStyle = top;
    c.fillRect(0, 0, 192, 40);
  });
}

export type Street = { slower(): void; draw(scene: number, time: number, sway: number): void; resize(): void; dispose(): void };

export function buildStreet(canvas: HTMLCanvasElement): Street {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);
  const rnd = random(28);

  const box = new THREE.BoxGeometry(1, 1, 1);
  const paintOf = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  const glowOf = (color: string, power: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, parent: THREE.Object3D = world) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  /** Many copies of one shape in a single draw call. */
  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, places: number[][]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    const m = new THREE.Matrix4();
    places.forEach(([x, y, z, sx, sy, sz], i) => mesh.setMatrixAt(i, m.makeScale(sx, sy, sz).setPosition(x, y, z)));
    mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
    return mesh;
  };

  // Sky: ink overhead, a band of sunset at street level.
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 190),
    new THREE.MeshBasicMaterial({
      toneMapped: false,
      map: paint(8, 512, (c) => {
        const g = c.createLinearGradient(0, 0, 0, 512);
        [[0, "#0a1230"], [0.3, "#111d4a"], [0.44, "#2b3a7c"], [0.53, "#6d5595"], [0.6, "#d06f73"], [0.655, "#ff9660"], [0.71, "#ffc27a"], [1, "#ffd08a"]].forEach(([s, v]) => g.addColorStop(s as number, v as string));
        c.fillStyle = g;
        c.fillRect(0, 0, 8, 512);
      }),
    }),
  );
  sky.position.set(0, 47, -110);
  world.add(sky);
  const stars = new Float32Array(180 * 3).map((_, i) => [rnd() * 260 - 130, 46 + rnd() * 60, -108][i % 3]);
  const dots = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(stars, 3)),
    new THREE.PointsMaterial({ color: "#dfe9ff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55 }),
  );
  world.add(dots);

  // The rest of the town, in three hazy layers.
  const far: [number, string, number, number][] = [[-88, "#a3627f", 13, 0], [-60, "#5a4a80", 10, 0.2], [-36, "#29305f", 7, 0.4]];
  for (const [z, color, height, lights] of far) {
    const blocks: number[][] = [];
    const lamps: number[][] = [];
    for (let x = -100; x < 100; ) {
      const w = 5 + rnd() * 8;
      const h = height * (0.5 + rnd() * 0.95) + 3;
      blocks.push([x + w / 2, h / 2 - 20, z, w - 0.2, h + 40, 5]);
      if (rnd() > 0.6) blocks.push([x + w * 0.4, h + 0.9, z, 1.6, 1.8, 1.6]);
      for (let i = 0; i < 9; i++) {
        if (rnd() < lights) lamps.push([x + 1 + Math.floor(rnd() * (w - 2)), 2 + Math.floor(rnd() * (h - 3) / 1.6) * 1.6, z + 2.6, 0.42, 0.62, 0.1]);
      }
      x += w;
    }
    many(box, new THREE.MeshBasicMaterial({ color }), blocks);
    if (lamps.length) many(box, glowOf("#ffc777", 1.15), lamps);
  }

  // The two buildings. Openings are cut out of the wall so windows sit properly inside it.
  const panes = Array.from({ length: 8 }, (_, i) => pane(i));
  const glass: number[][][] = panes.map(() => []);
  const trim: number[][] = [];
  const recess: number[][] = [];
  const building = (left: number, right: number, roof: number, color: [number, number, number], hero: typeof HOME, floors: number, columns: number, ground: boolean) => {
    const shape = new THREE.Shape().moveTo(left, 0).lineTo(right, 0).lineTo(right, roof).lineTo(left, roof).closePath();
    const cut = (x: number, y: number, w: number, h: number) => {
      const hole = new THREE.Path().moveTo(x - w / 2, y - h / 2).lineTo(x - w / 2, y + h / 2).lineTo(x + w / 2, y + h / 2).lineTo(x + w / 2, y - h / 2).closePath();
      shape.holes.push(hole);
      recess.push([x - w / 2 - 0.05, y, -0.25, 0.1, h + 0.2, 0.5], [x + w / 2 + 0.05, y, -0.25, 0.1, h + 0.2, 0.5], [x, y + h / 2 + 0.05, -0.25, w + 0.2, 0.1, 0.5]);
      trim.push([x, y - h / 2 - 0.07, 0.04, w + 0.36, 0.13, 0.36], [x, y + h / 2 + 0.13, 0.02, w + 0.3, 0.22, 0.12]);
    };
    cut(hero.x, hero.y, hero.w, hero.h);
    const gap = (right - left) / columns;
    for (let floor = ground ? 0 : 1; floor < floors; floor++) {
      for (let col = 0; col < columns; col++) {
        const x = left + gap * (col + 0.5);
        const y = floor * 3.15 + 1.75;
        if (Math.abs(x - hero.x) < hero.w / 2 + 0.95 && Math.abs(y - hero.y) < hero.h / 2 + 0.9) continue;
        cut(x, y, 1.35, 1.85);
        // Keep the glass dark where captions sit.
        const near = (Math.abs(x - hero.x) < 9 && Math.abs(y - hero.y) < 3.4) || (Math.abs(x - hero.x) < 3.4 && y > hero.y);
        const kind = !near && rnd() < 0.36 ? 4 + Math.floor(rnd() * 4) : Math.floor(rnd() * 4);
        glass[kind].push([x, y, -0.3, 1.35, 1.85, 1]);
        trim.push([x, y, -0.26, 0.06, 1.85, 0.07], [x, y + 0.1, -0.26, 1.35, 0.06, 0.07]);
      }
    }
    const wall = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ map: brick(color, false), bumpMap: brick(color, true), bumpScale: 1.6, roughness: 0.95 }));
    wall.receiveShadow = true;
    world.add(wall);
    const middle = (left + right) / 2;
    const stone = paintOf("#56618a");
    add(box, stone, middle, roof + 0.15, 0.15, right - left + 0.7, 0.55, 0.9);
    add(box, stone, middle, roof - 0.55, 0.08, right - left + 0.2, 0.18, 0.3);
    // A solid body behind the wall, so light never leaks around the edges.
    add(box, paintOf("#1a2347"), middle, roof / 2, -7.6, right - left, roof, 6);
    for (const side of [left + 0.1, right - 0.1]) add(box, paintOf("#232c54"), side, roof / 2, -2.4, 0.2, roof, 4.7);
  };
  building(-25, -4.4, 22.4, [104, 82, 104], HOME, 7, 8, true);
  building(4.4, 25, 16.2, [66, 88, 128], SHOP, 5, 8, false);
  many(box, paintOf("#8b93b3"), trim);
  many(box, paintOf("#2a3357"), recess);
  const plane = new THREE.PlaneGeometry(1, 1);
  glass.forEach((places, kind) => {
    if (places.length) many(plane, new THREE.MeshBasicMaterial({ map: panes[kind], color: new THREE.Color("#ffffff").multiplyScalar(kind > 3 ? 1.25 : 0.9) }), places);
  });

  // Rooftops.
  const dark = paintOf("#1b2446");
  add(new THREE.CylinderGeometry(1.35, 1.35, 2.5, 20), paintOf("#3a3354"), -21, 25.7, -3);
  add(new THREE.ConeGeometry(1.55, 1.1, 20), dark, -21, 27.5, -3);
  many(box, dark, [[-22, 23.5, -2.2, 0.14, 2.2, 0.14], [-20, 23.5, -2.2, 0.14, 2.2, 0.14], [-8, 23.4, -2, 1.2, 1.8, 1.2], [12, 17.3, -2, 2.6, 2, 2], [19, 17.2, -2, 0.9, 2.4, 0.9], [-11.5, 24.4, -2, 0.06, 4, 0.06], [-11.5, 25.8, -2, 1.5, 0.05, 0.05], [-11.5, 25.2, -2, 1.1, 0.05, 0.05]]);

  // Street: pavement, kerb, wet road with the shop's light lying on it.
  add(box, paintOf("#4b557c", 0.9), 0, -0.1, 2, 90, 0.2, 5);
  add(box, paintOf("#1c2648", 0.35), 0, -0.35, 16, 90, 0.2, 24);
  const pool = (x: number, z: number, w: number, d: number, color: string) => {
    const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
      color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      map: paint(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.45, "rgba(255,255,255,.35)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }),
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(w, d, 1);
    mesh.position.set(x, 0.02, z);
    world.add(mesh);
    return mesh.material;
  };
  const shopPool = pool(SHOP.x, 3, 11, 7, "#ffb861");
  pool(-1.5, 3.4, 9, 6, "#ff9d5c");
  // Street lamp between the buildings.
  add(new THREE.CylinderGeometry(0.06, 0.1, 5.2, 12), dark, -3, 2.6, 3.2);
  add(box, dark, -2.6, 5.2, 3.2, 0.9, 0.07, 0.07);
  add(new THREE.SphereGeometry(0.2, 20, 14), glowOf("#ffd699", 2.6), -2.2, 5.0, 3.2);
  const lamp = new THREE.PointLight("#ffb46b", 26, 16);
  lamp.position.set(-2.2, 4.8, 3.6);
  world.add(lamp);

  /** A simple seated or standing figure. */
  const person = (x: number, y: number, z: number, skin: string, hair: string, top: string, facing: number, apron?: string) => {
    const body = new THREE.Group();
    body.position.set(x, y, z);
    body.rotation.y = facing;
    const cloth = paintOf(top, 0.95);
    const flesh = paintOf(skin, 0.7);
    const torso = new THREE.LatheGeometry([[0.0, 0], [0.23, 0], [0.235, 0.3], [0.27, 0.52], [0.24, 0.62], [0.1, 0.69], [0.0, 0.7]].map(([r, h]) => new THREE.Vector2(r, h)), 28);
    add(torso, cloth, 0, 0, 0, 1, 1, 0.68, body);
    add(new THREE.CylinderGeometry(0.06, 0.075, 0.16, 16), flesh, 0, 0.72, 0, 1, 1, 1, body);
    add(new THREE.SphereGeometry(0.15, 28, 20), flesh, 0, 0.9, 0.01, 0.92, 1.12, 1, body);
    const cap = add(new THREE.SphereGeometry(0.168, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), paintOf(hair, 0.9), 0, 0.93, -0.022, 0.98, 1.1, 1.02, body);
    cap.rotation.x = -0.35;
    const limb = new THREE.CapsuleGeometry(0.062, 0.26, 6, 14);
    for (const side of [-1, 1]) {
      const upper = add(limb, cloth, side * 0.27, 0.42, 0.05, 1, 1, 1, body);
      upper.rotation.set(-0.35, 0, side * 0.16);
      const lower = add(limb, side === 1 || !apron ? cloth : flesh, side * 0.2, 0.25, 0.22, 0.86, 0.9, 0.86, body);
      lower.rotation.set(-1.25, 0, side * -0.55);
      add(new THREE.SphereGeometry(0.055, 14, 10), flesh, side * 0.1, 0.3, 0.38, 1, 1, 1, body);
    }
    if (apron) add(box, paintOf(apron, 0.95), 0, 0.24, 0.155, 0.32, 0.5, 0.03, body);
    world.add(body);
    return body;
  };

  const room = (r: typeof HOME, deep: number, wall: string, floor: string) => {
    const [w, h] = [r.w + 0.6, r.h + 0.5];
    const inside = paintOf(wall, 0.95);
    add(box, inside, r.x, r.y, -deep, w, h, 0.1);
    for (const s of [-1, 1]) add(box, inside, r.x + (s * w) / 2, r.y, -deep / 2 - 0.25, 0.1, h, deep - 0.5);
    add(box, inside, r.x, r.y + h / 2, -deep / 2 - 0.25, w, 0.1, deep - 0.5);
    add(box, paintOf(floor, 0.8), r.x, r.y - r.h / 2 - 0.04, -deep / 2 - 0.25, w, 0.1, deep - 0.5);
  };
  const light = (x: number, y: number, z: number, color: string, reach: number) => {
    const l = new THREE.PointLight(color, 0, reach, 1.8);
    l.position.set(x, y, z);
    world.add(l);
    return l;
  };
  const wood = paintOf("#8a5434", 0.7);
  const leaf = paintOf("#2f7a55", 0.8);
  const plant = (x: number, y: number, z: number, size: number) => {
    add(new THREE.CylinderGeometry(0.11, 0.085, 0.2, 18), paintOf("#e8734f"), x, y + 0.1 * size, z, size, size, size);
    const blade = new THREE.SphereGeometry(0.1, 12, 8);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const m = add(blade, leaf, x + Math.cos(a) * 0.1 * size, y + (0.32 + (i % 3) * 0.09) * size, z + Math.sin(a) * 0.1 * size, 0.45 * size, 1.5 * size, 0.3 * size);
      m.rotation.set(Math.sin(a) * 0.5, a, -Math.cos(a) * 0.6);
    }
  };

  // Home: someone at a desk by the window, phone in hand.
  room(HOME, 2.9, "#e9b981", "#7a4a34");
  const sill = HOME.y - HOME.h / 2;
  add(box, wood, HOME.x + 0.1, sill + 0.62, -1.15, 2.3, 0.07, 0.75);
  many(box, wood, [[HOME.x - 0.95, sill + 0.3, -1.15, 0.07, 0.6, 0.6], [HOME.x + 1.15, sill + 0.3, -1.15, 0.07, 0.6, 0.6]]);
  person(HOME.x - 0.15, sill + 0.5, -1.72, "#b9774d", "#231a20", "#3f74c9", 0.32);
  const phone = glowOf("#a9d4ff", 1);
  add(box, phone, HOME.x + 0.0, sill + 0.93, -1.27, 0.1, 0.18, 0.015).rotation.set(-0.5, 0.3, 0);
  // Desk lamp.
  add(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 20), dark, HOME.x + 0.92, sill + 0.67, -1.2);
  add(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 8), dark, HOME.x + 0.92, sill + 0.93, -1.2);
  const homeShade = glowOf("#ffcf85", 1);
  add(new THREE.CylinderGeometry(0.11, 0.24, 0.26, 24, 1, true), homeShade, HOME.x + 0.92, sill + 1.27, -1.2);
  plant(HOME.x - 1.2, sill + 0.02, -0.32, 1);
  add(box, paintOf("#f3e4c8"), HOME.x - 0.72, sill + 0.69, -1.05, 0.34, 0.05, 0.26);
  // Shelf and picture on the back wall.
  add(box, wood, HOME.x - 0.95, HOME.y + 0.42, -2.7, 1.3, 0.05, 0.28);
  many(box, paintOf("#c4543c"), [0, 2, 5].map((i) => [HOME.x - 1.45 + i * 0.13, HOME.y + 0.62, -2.7, 0.09, 0.34, 0.2]));
  many(box, paintOf("#3d5f9e"), [1, 3, 4, 6].map((i) => [HOME.x - 1.45 + i * 0.13, HOME.y + 0.6, -2.7, 0.08, 0.3, 0.2]));
  add(box, paintOf("#fff1d6"), HOME.x + 0.75, HOME.y + 0.45, -2.82, 0.75, 0.95, 0.04);
  add(new THREE.CircleGeometry(0.22, 32), paintOf("#ff6b4a"), HOME.x + 0.75, HOME.y + 0.5, -2.79);
  const curtain = paintOf("#f1c9a0", 1);
  many(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), curtain, [-1, 1].flatMap((s) => [0, 1, 2].map((i) => [HOME.x + s * (1.5 - i * 0.13), HOME.y, -0.55, 0.17, HOME.h + 0.1, 0.16])));
  const homeLight = light(HOME.x + 0.75, sill + 1.45, -0.95, "#ffb867", 9);
  const homeFill = light(HOME.x - 0.4, HOME.y + 0.6, -0.5, "#ffd9a3", 6);

  // Shop: counter, stocked shelves, someone behind it, and a sign in the window.
  room(SHOP, 4, "#f0c68f", "#6b4433");
  const floor = SHOP.y - SHOP.h / 2;
  add(box, paintOf("#2f7f78", 0.7), SHOP.x + 0.35, floor + 0.5, -1.75, 3.5, 1, 0.65);
  add(box, paintOf("#f6dfb8", 0.5), SHOP.x + 0.35, floor + 1.03, -1.72, 3.7, 0.08, 0.8);
  person(SHOP.x + 0.75, floor + 0.86, -2.35, "#8a5236", "#17131c", "#f3ead9", -0.28, "#ff6b4a").scale.setScalar(1.12);
  add(box, paintOf("#25305a", 0.5), SHOP.x - 0.75, floor + 1.22, -1.75, 0.42, 0.3, 0.3);
  for (const [i, h] of [0.55, 1.2, 1.85].entries()) {
    add(box, wood, SHOP.x, floor + h + 0.35, -3.7, 5.2, 0.06, 0.42);
    for (const [k, color] of ["#ff6b4a", "#8cc4ff", "#ffc42e", "#f6ecd8", "#2f7f78"].entries()) {
      const places: number[][] = [];
      for (let n = k; n < 23; n += 5) {
        const tall = 0.24 + ((n * 13 + i * 7) % 5) * 0.045;
        places.push([SHOP.x - 2.42 + n * 0.215, floor + h + 0.38 + tall / 2, -3.68, 0.15, tall, 0.2]);
      }
      many(i % 2 ? new THREE.CylinderGeometry(0.5, 0.5, 1, 16) : box, paintOf(color, 0.6), places);
    }
  }
  const shopShade = glowOf("#ffd28a", 1);
  for (const x of [-1.5, 0.35, 2.1]) {
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), dark, SHOP.x + x, floor + 2.65, -1.7);
    add(new THREE.SphereGeometry(0.12, 22, 16), shopShade, SHOP.x + x, floor + 2.28, -1.7);
  }
  plant(SHOP.x + 2.35, floor + 0.02, -0.45, 1.7);
  many(box, paintOf("#1d3a4a"), [[SHOP.x - 2.77, SHOP.y, -0.12, 0.1, SHOP.h, 0.12], [SHOP.x + 2.77, SHOP.y, -0.12, 0.1, SHOP.h, 0.12], [SHOP.x - 1.35, SHOP.y, -0.12, 0.07, SHOP.h, 0.1], [SHOP.x, floor + 0.12, -0.12, SHOP.w, 0.24, 0.12]]);
  const sign = add(plane, new THREE.MeshStandardMaterial({
    roughness: 0.9,
    map: paint(384, 256, (c) => {
      c.fillStyle = "#fff6e2";
      c.fillRect(0, 0, 384, 256);
      c.fillStyle = "#14213d";
      c.textAlign = "center";
      c.font = "800 92px Archivo, Arial, sans-serif";
      c.fillText("Hiring", 192, 126);
      c.font = "600 42px Archivo, Arial, sans-serif";
      c.fillText("Ask inside", 192, 192);
    }),
  }), SHOP.x - 2.06, SHOP.y - 0.1, -0.08, 0.98, 0.66, 1);
  sign.rotation.z = 0.03;
  const signLight = light(SHOP.x - 2.1, SHOP.y + 0.2, 1.2, "#ffd9a3", 3);
  // Striped awning.
  const awning = new THREE.Group();
  awning.position.set(SHOP.x, SHOP.y + SHOP.h / 2 + 0.36, 0.05);
  awning.rotation.x = 0.5;
  const stripes = [paintOf("#ff6b4a"), paintOf("#fff1dc")];
  for (let i = 0; i < 13; i++) {
    add(box, stripes[i % 2], -3 + i * 0.5, 0, 0.6, 0.5, 0.05, 1.2, awning);
    add(box, stripes[i % 2], -3 + i * 0.5, -0.12, 1.2, 0.5, 0.24, 0.04, awning).rotation.x = -0.5;
  }
  world.add(awning);
  const shopLight = light(SHOP.x + 0.2, floor + 2.5, -2.9, "#ffb765", 10);
  const shopFill = light(SHOP.x + 0.2, floor + 2.3, 0.5, "#ffdcab", 9);

  // String lights from one window to the other. They come on when both people have said yes.
  const from = new THREE.Vector3(HOME.x + HOME.w / 2 + 0.25, sill - 0.1, 0.4);
  const to = new THREE.Vector3(SHOP.x - 3.2, SHOP.y + SHOP.h / 2 + 0.75, 0.5);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => {
    const t = i / 23;
    return from.clone().lerp(to, t).setY(from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * 2.1);
  }));
  add(new THREE.TubeGeometry(curve, 80, 0.022, 6), dark, 0, 0, 0);
  const bulbs = Array.from({ length: 19 }, (_, i) => {
    const at = curve.getPoint((i + 0.5) / 19);
    const mesh = add(new THREE.SphereGeometry(0.105, 16, 12), glowOf("#ffd07a", 1), at.x, at.y - 0.13, at.z, 1, 1.2, 1);
    mesh.castShadow = false;
    return mesh.material as THREE.MeshBasicMaterial;
  });
  const stringLight = light(-0.5, 6.4, 2.2, "#ffc06a", 16);

  // Evening light: cool from above, the last of the sun from the gap between the buildings.
  world.add(new THREE.HemisphereLight("#7f9be6", "#3a2f55", 1.15));
  const moon = new THREE.DirectionalLight("#9db8ff", 1.5);
  moon.position.set(-18, 34, 26);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 32, bottom: -14, near: 5, far: 90 });
  moon.shadow.bias = -0.0008;
  world.add(moon);
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.7, 0.86);
  composer.addPass(new RenderPass(world, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let shots = WIDE;
  let detail = 1;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio, w < 768 ? 1.75 : 1.5) * detail;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    shots = w / h < 0.85 ? PHONE : WIDE;
  };
  resize();

  const level = (material: THREE.MeshBasicMaterial, color: string, power: number) => material.color.set(color).multiplyScalar(power);

  return {
    resize,
    // For machines that can't keep up: fewer pixels first, then no glow.
    slower() {
      if (detail > 0.6) detail *= 0.75;
      else bloom.enabled = false;
      resize();
    },
    draw(scene, time, sway) {
      // The camera rests on each shot and travels between them.
      const i = Math.min(shots.length - 2, Math.floor(scene));
      const t = smooth(0.1, 0.9, scene - i);
      const [a, b] = [shots[i], shots[i + 1]];
      const mix = (k: keyof Shot) => a[k] + (b[k] - a[k]) * t;
      const tall = Math.exp(Math.log(a.tall) + (Math.log(b.tall) - Math.log(a.tall)) * t) + (i === 1 ? Math.sin(Math.PI * t) * 5 : 0);
      const away = tall / (2 * Math.tan((FOV * Math.PI) / 360));
      const [x, y] = [mix("x"), mix("y")];
      const drift = tall * 0.012;
      camera.position.set(x + mix("from") + Math.sin(time * 0.22) * drift + sway * tall * 0.05, y + mix("rise") + Math.cos(time * 0.17) * drift * 0.6, away);
      camera.lookAt(x, y, 0);

      // Home comes on first, then the shop, then the lights between them.
      const home = 0.14 + 0.86 * smooth(0.45, 0.95, scene);
      const shop = 0.12 + 0.88 * smooth(1.5, 1.95, scene);
      homeLight.intensity = 9 * home;
      homeFill.intensity = 3.2 * home;
      level(homeShade, "#ffcf85", 0.35 + 1.7 * home);
      level(phone, "#a9d4ff", 0.6 + 1.3 * home);
      shopLight.intensity = 6 * shop;
      shopFill.intensity = 8 * shop;
      signLight.intensity = 0.5 + 1.6 * shop;
      level(shopShade, "#ffd28a", 0.3 + 1.1 * shop);
      shopPool.opacity = 0.1 + 0.4 * shop;
      bulbs.forEach((bulb, n) => level(bulb, "#ffd07a", 0.12 + 2.5 * smooth(2.35 + n * 0.022, 2.5 + n * 0.022, scene) * (0.94 + 0.06 * Math.sin(time * 1.7 + n * 2))));
      stringLight.intensity = 34 * smooth(2.4, 2.9, scene);
      composer.render();
    },
    dispose() {
      world.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        for (const m of [mesh.material].flat()) {
          if (!m) continue;
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
          m.dispose();
        }
      });
      bloom.dispose();
      composer.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
