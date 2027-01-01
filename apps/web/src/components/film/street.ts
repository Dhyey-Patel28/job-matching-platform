import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Pass } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Assets } from "./assets";
import { mergeFixed } from "./merge";
import { buildPerson, unpackPeople } from "./people";
import { sunRays, townMaterial, wetRoad } from "./light";
import { buildSky } from "./sky";
import { garden, type Kind } from "./plants";
import { washing } from "./washing";
import { breeze } from "./wind";

/*
 * The landing page film. It opens in the sky at sunset, comes down past a rooftop into a street
 * with a home on the left and a shop on the right, and ends above the town at night.
 * Units are metres. Both fronts face the camera at z = 0. Everything is drawn in code.
 */

/** Camera framing: what the middle of the picture looks at, and how many metres tall the picture is. */
type Shot = { x: number; y: number; tall: number; from: number; rise: number };

const WIDE: Shot[] = [
  { x: 2, y: 49, tall: 36, from: 0, rise: -6 },
  { x: 5.4, y: 20.6, tall: 9.8, from: -1.4, rise: -2.4 },
  { x: 0, y: 25.5, tall: 46, from: -13, rise: -9 },
  { x: -8.7, y: 11.25, tall: 5.1, from: 2.6, rise: 0.35 },
  { x: 10.2, y: 2.75, tall: 6.3, from: -3, rise: -0.9 },
  { x: 0.4, y: 10.9, tall: 27, from: -7, rise: -3.4 },
  // Low enough to stand the street on its wet road, where the page footer sits.
  { x: 0, y: 31.5, tall: 75, from: 4, rise: -7 },
];
const PHONE: Shot[] = [
  { x: 9, y: 47, tall: 42, from: 0, rise: -6 },
  { x: 8.6, y: 21, tall: 12, from: -1, rise: -3 },
  { x: 0, y: 24, tall: 50, from: 0, rise: -9 },
  { x: -6.6, y: 13.5, tall: 10.6, from: 1.6, rise: 0.4 },
  { x: 7.6, y: 5.6, tall: 13, from: -1.8, rise: -3.8 },
  { x: 1.1, y: 17, tall: 45, from: 0, rise: -3 },
  { x: 0.6, y: 24.5, tall: 66, from: 2, rise: -5 },
];

// Beside a form the picture can be any shape, so each view says how many metres must fit across and down.
// Finding work looks in on the person applying; hiring looks in on the shopkeeper; both shows the street between them.
const LEAN = {
  home: { x: -6.62, y: 11.2, wide: 1.45, tall: 1.72, from: 0.35, rise: 0.06 },
  both: { x: 0.4, y: 0, wide: 23, tall: 25, from: 0, rise: -2.5 },
  shop: { x: 8.05, y: 2.2, wide: 3.8, tall: 2.7, from: -0.8, rise: -0.02 },
};
const ROAD = -2.4;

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
        // A house plant on the sill: pot, stems and drooping leaves.
        c.beginPath();
        c.moveTo(36, 214); c.lineTo(80, 214); c.lineTo(74, 256); c.lineTo(42, 256);
        c.fill();
        c.strokeStyle = c.fillStyle;
        c.lineWidth = 2.5;
        for (const [x, y, lean] of [[14, 150, -0.9], [32, 116, -0.35], [58, 98, 0.05], [84, 122, 0.45], [104, 156, 0.95], [44, 160, -0.3], [76, 168, 0.4]]) {
          c.beginPath();
          c.moveTo(58, 216);
          c.quadraticCurveTo(58 + (x - 58) * 0.25, (y + 216) / 2 - 12, x, y);
          c.stroke();
          c.beginPath();
          c.ellipse(x, y, 9, 25, lean, 0, 7);
          c.fill();
        }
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

/** For the view beside the sign-up form: which side the camera leans to (-1 home, 1 shop), and how lit each part is, 0 to 1. */
/** `talk`: how many of the string lights are on, from 0 (or below) to 1. */
export type Room = { side: number; home: number; shop: number; talk: number };

export type Street = { ready(): Promise<void>; slower(): void; draw(scene: number, time: number, sway: number, room?: Room): void; resize(): void; dispose(): void };

/** Draws the street once with smooth edges. The effects that follow work on the finished picture, which is far cheaper. */
class ScenePass extends Pass {
  constructor(private world: THREE.Scene, private camera: THREE.Camera, readonly picture: THREE.WebGLRenderTarget) {
    super();
    this.needsSwap = false;
  }
  setSize(width: number, height: number) {
    this.picture.setSize(width, height);
  }
  render(renderer: THREE.WebGLRenderer) {
    renderer.setRenderTarget(this.picture);
    renderer.render(this.world, this.camera);
  }
}

/** `rest` lets the browser scroll and paint between steps. It throws if the page has gone, which stops the work. */
export async function buildStreet(canvas: HTMLCanvasElement, assets: Assets, rest: () => Promise<void>): Promise<Street> {
  const renderer = new THREE.WebGLRenderer({ failIfMajorPerformanceCaveat: true, canvas, powerPreference: "high-performance" });
  // Without a real graphics card every frame is drawn by the processor and the whole page crawls.
  const gl = renderer.getContext();
  const named = gl.getExtension("WEBGL_debug_renderer_info");
  if (named && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(named.UNMASKED_RENDERER_WEBGL)))) {
    renderer.dispose();
    throw new Error("No graphics card");
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const pause = async () => {
    try {
      await rest();
    } catch (stopped) {
      renderer.dispose();
      throw stopped;
    }
  };

  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 700);
  const rnd = random(28);
  const middle = rnd;

  const box = new THREE.BoxGeometry(1, 1, 1);
  const paintOf = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness, userData: { paint: true } });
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
    const size = new THREE.Vector3();
    places.forEach(([x, y, z, sx, sy, sz, turn = 0], i) => mesh.setMatrixAt(i, m.makeRotationY(turn).scale(size.set(sx, sy, sz)).setPosition(x, y, z)));
    mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
    return mesh;
  };

  const sky = buildSky({ world, random: random(11), pictures: assets.clouds, smooth, paint });
  await pause();

  // The rest of the town, in three hazy layers.
  const town: THREE.ShaderMaterial[] = [];
  const far: [z: number, color: string, height: number, haze: number, lit: number][] = [[-88, "#a3627f", 13, 0.72, 0.1], [-60, "#5a4a80", 10, 0.32, 0.2], [-36, "#29305f", 7, 0.1, 0.3]];
  for (const [z, color, height, haze, lit] of far) {
    const blocks: number[][] = [];
    const roofs: number[][] = [];
    const tanks: number[][] = [];
    // The outer stretches have their own random numbers, so the middle stays as it was composed.
    const outer = random(z);
    for (const [from, to, rnd] of [[-100, 100, middle], [-220, -100, outer], [100, 220, outer]] as const) for (let x: number = from; x < to; ) {
      const w = 5 + rnd() * 8;
      const h = height * (0.5 + rnd() * 0.95) + 3;
      blocks.push([x + w / 2, h / 2 - 20, z, w - 0.2, h + 40, 5]);
      const kind = rnd();
      // Setbacks, stair heads, water tanks and masts, so no two roofs end the same way.
      if (kind > 0.72) blocks.push([x + w * 0.52, h + 0.9, z - 0.3, w * 0.6, 1.8 + rnd() * 2.4, 3.6]);
      else if (kind > 0.42) roofs.push([x + w * 0.35, h + 0.75, z, 1.5, 1.5, 1.6], [x + w * 0.7, h + 0.3, z + 0.6, 1.1, 0.6, 0.9]);
      else if (kind > 0.2) {
        tanks.push([x + w * 0.6, h + 2, z, 1.5, 1.7, 1.5]);
        roofs.push([x + w * 0.6 - 0.5, h + 0.6, z, 0.12, 1.2, 0.12], [x + w * 0.6 + 0.5, h + 0.6, z, 0.12, 1.2, 0.12]);
      }
      if (rnd() > 0.55) {
        const mast = 1.8 + rnd() * 2.2;
        roofs.push([x + w * 0.2, h + mast / 2, z, 0.09, mast, 0.09], [x + w * 0.2, h + mast * 0.8, z, 0.9, 0.07, 0.07]);
      }
      x += w;
    }
    const material = townMaterial(color, haze, lit);
    town.push(material);
    for (const [shape, places] of [[box, [...blocks, ...roofs]], [new THREE.CylinderGeometry(0.5, 0.5, 1, 14), tanks], [new THREE.ConeGeometry(0.62, 1, 14), tanks.map(([x, y, d]) => [x, y + 1.2, d, 1.5, 0.7, 1.5])]] as const) {
      if (!places.length) continue;
      many(shape, material, places as number[][]).castShadow = false;
    }
  }

  // The two buildings. Openings are cut out of the wall so windows sit properly inside it.
  const laid = new Map<string, THREE.MeshStandardMaterial>();
  const bricks = (color: [number, number, number]) => {
    const known = laid.get(color.join());
    if (known) return known;
    const material = new THREE.MeshStandardMaterial({ map: brick(color, false), bumpMap: brick(color, true), bumpScale: 1.6, roughness: 0.95, userData: { fixed: true } });
    laid.set(color.join(), material);
    return material;
  };
  /** A flat piece of brickwork, with bricks at their real size. */
  const brickwork = (w: number, h: number, color: [number, number, number]) => {
    const sheet = new THREE.PlaneGeometry(w, h);
    const uv = sheet.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
    const mesh = new THREE.Mesh(sheet, bricks(color));
    mesh.receiveShadow = true;
    world.add(mesh);
    return mesh;
  };
  const panes = Array.from({ length: 8 }, (_, i) => pane(i));
  const glass: number[][][] = panes.map(() => []);
  const trim: number[][] = [];
  const recess: number[][] = [];
  const building = (left: number, right: number, roof: number, color: [number, number, number], hero: typeof HOME, floors: number, columns: number, ground: boolean) => {
    const shape = new THREE.Shape().moveTo(left, 0).lineTo(right, 0).lineTo(right, roof).lineTo(left, roof).closePath();
    const cut = (x: number, y: number, w: number, h: number) => {
      const hole = new THREE.Path().moveTo(x - w / 2, y - h / 2).lineTo(x - w / 2, y + h / 2).lineTo(x + w / 2, y + h / 2).lineTo(x + w / 2, y - h / 2).closePath();
      shape.holes.push(hole);
// Set back a little: at exactly the depth of the wall, the two would flicker.
      recess.push([x - w / 2 - 0.05, y, -0.28, 0.1, h + 0.2, 0.5], [x + w / 2 + 0.05, y, -0.28, 0.1, h + 0.2, 0.5], [x, y + h / 2 + 0.05, -0.28, w + 0.2, 0.1, 0.5]);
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
    const wall = new THREE.Mesh(new THREE.ShapeGeometry(shape), bricks(color));
    wall.receiveShadow = true;
    world.add(wall);
    const middle = (left + right) / 2;
    const stone = paintOf("#56618a");
    add(box, stone, middle, roof + 0.15, 0.15, right - left + 0.7, 0.55, 0.9);
    add(box, stone, middle, roof - 0.55, 0.08, right - left + 0.2, 0.18, 0.3);
    // A solid body behind the wall, so light never leaks around the edges.
    add(box, paintOf("#1a2347"), middle, roof / 2, -7.6, right - left - 0.1, roof - 0.05, 6);
    for (const side of [left + 0.1, right - 0.1]) add(box, paintOf("#232c54"), side, roof / 2, -2.4, 0.2, roof, 4.7);
  };
  /** A plainer wall with windows, facing any way: the sides of the buildings and the one behind. */
  const facade = (cx: number, cz: number, w: number, roof: number, turn: number, color: [number, number, number], start: number, lit: number) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const put = (list: number[][], x: number, y: number, out: number, sx: number, sy: number, sz: number) => list.push([cx + cos * x + sin * out, y, cz - sin * x + cos * out, sx, sy, sz, turn]);
    const wall = brickwork(w, roof, color);
    wall.position.set(cx, roof / 2, cz);
    wall.rotation.y = turn;
    const columns = Math.max(1, Math.floor((w - 0.8) / 2.5));
    for (let floor = start; floor * 3.15 + 2.9 < roof; floor++) {
      for (let col = 0; col < columns; col++) {
        const [x, y] = [(col - (columns - 1) / 2) * 2.5, floor * 3.15 + 1.75];
        const kind = rnd() < lit ? 4 + Math.floor(rnd() * 4) : Math.floor(rnd() * 4);
        put(glass[kind], x, y, 0.03, 1.2, 1.8, 1);
        put(trim, x, y, 0.05, 0.06, 1.8, 0.06);
        put(trim, x, y + 0.1, 0.05, 1.2, 0.06, 0.06);
        for (const side of [-1, 1]) put(recess, x + side * 0.65, y, 0.07, 0.1, 1.9, 0.16);
        put(trim, x, y - 0.97, 0.12, 1.55, 0.13, 0.3);
        put(trim, x, y + 1.0, 0.08, 1.5, 0.2, 0.18);
      }
    }
  };
  building(-25, -4.4, 22.4, [104, 82, 104], HOME, 7, 8, true);
  building(4.4, 25, 16.2, [66, 88, 128], SHOP, 5, 8, false);
  // The other sides, for when the camera looks around a corner.
  const [DEEP, BACK] = [-10.6, -17];
  facade(-4.36, DEEP / 2, -DEEP, 22.4, Math.PI / 2, [104, 82, 104], 1, 0.2);
  facade(-25.04, DEEP / 2, -DEEP, 22.4, -Math.PI / 2, [104, 82, 104], 6, 0.4);
  facade(4.36, DEEP / 2, -DEEP, 16.2, -Math.PI / 2, [66, 88, 128], 1, 0.35);
  facade(25.04, DEEP / 2, -DEEP, 16.2, Math.PI / 2, [66, 88, 128], 4, 0.3);
  facade(0, BACK, 34, 12.7, 0, [118, 78, 92], 0, 0.34);
  for (const side of [-1, 1]) facade(side * 17, BACK - 3, 6, 12.7, (side * Math.PI) / 2, [118, 78, 92], 0, 0.3);
  // The neighbours. The street runs on past both sides of the picture.
  const NEXT = [[-90, -24.8, 17.2, [92, 84, 112]], [24.8, 90, 12.8, [104, 74, 92]]] as const;
  // Tucked slightly behind the corner next to them, so no sky shows through the join.
  for (const [left, right, roof, color] of NEXT) facade((left + right) / 2, -0.08, right - left, roof, 0, [...color], 0, 0.3);
  many(box, paintOf("#8b93b3"), trim);
  many(box, paintOf("#2a3357"), recess);
  const plane = new THREE.PlaneGeometry(1, 1);
  glass.forEach((places, kind) => {
    if (places.length) many(plane, new THREE.MeshBasicMaterial({ map: panes[kind], color: new THREE.Color("#ffffff").multiplyScalar(kind > 3 ? 1.25 : 0.9) }), places);
  });

  const dark = paintOf("#1b2446");
  // Brackets under the roof edge, floor bands, pipes, and air conditioners in a few windows.
  const stonework: number[][] = [];
  const metal: number[][] = [];
  for (const [left, right, roof] of [[-25, -4.4, 22.4], [4.4, 25, 16.2]]) {
    for (let x = left + 0.3; x < right; x += 0.62) stonework.push([x, roof - 0.3, 0.2, 0.2, 0.36, 0.34]);
    stonework.push([(left + right) / 2, roof + 0.5, 0.2, right - left + 0.9, 0.12, 1.05], [(left + right) / 2, 4.42, 0.06, right - left, 0.16, 0.2]);
    metal.push([right - 0.45, roof / 2, 0.12, 0.13, roof - 1, 0.13], [right - 0.45, roof - 0.9, 0.12, 0.3, 0.35, 0.22]);
    for (let y = 2; y < roof - 1; y += 2.4) metal.push([right - 0.45, y, 0.08, 0.24, 0.07, 0.2]);
  }
  const coolers = [[-21.14, 5], [-15.99, 6], [-23.71, 3], [16, 3], [21.1, 4], [10.8, 4], [18.5, 2]].map(([x, floor]) => [x, floor * 3.15 + 1.17]);
  many(box, paintOf("#77809f", 0.6), coolers.map(([x, y]) => [x, y, 0.16, 0.82, 0.54, 0.62]));
  metal.push(...coolers.flatMap(([x, y]) => [-0.12, -0.02, 0.08, 0.18].map((d) => [x, y + d - 0.03, 0.48, 0.66, 0.03, 0.02])));
  // A fire escape down the left building.
  const [escape, wide, deep] = [-18.55, 3.5, 1.15];
  for (let floor = 1; floor < 7; floor++) {
    const y = floor * 3.15 + 0.62;
    metal.push([escape, y, deep / 2, wide, 0.07, deep], [escape, y + 0.95, deep, wide, 0.05, 0.05], [escape, y + 0.5, deep, wide, 0.03, 0.03]);
    for (const side of [-1, 1]) metal.push([escape + (side * wide) / 2, y + 0.95, deep / 2, 0.05, 0.05, deep], [escape + side * wide * 0.36, y - 0.3, 0.3, 0.06, 0.6, 0.06]);
    for (let n = 0; n <= 14; n++) metal.push([escape - wide / 2 + (n * wide) / 14, y + 0.48, deep, 0.03, 0.95, 0.03]);
  }
  many(box, paintOf("#56618a"), stonework);
  many(box, paintOf("#1a2140", 0.55), metal);
  for (let floor = 1; floor < 6; floor++) {
    const lean = (floor % 2 ? 1 : -1) * 0.62;
    const y = floor * 3.15 + 2.2;
    for (const z of [0.42, 0.86]) add(box, dark, escape, y, z, 0.06, 3.85, 0.08).rotation.z = lean;
    for (let n = -6; n <= 6; n++) add(box, dark, escape - n * 0.158, y + n * 0.222, 0.64, 0.24, 0.03, 0.44);
  }

  const wood = paintOf("#8a5434", 0.7);
  const air = breeze();
  const green = garden(air);
  const soil = paintOf("#3a2a22", 1);
  const potShape = (points: number[][]) => new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), 28);
  const pots = {
    clay: potShape([[0, 0], [0.078, 0], [0.1, 0.155], [0.112, 0.157], [0.115, 0.195], [0.103, 0.197], [0.098, 0.17]]),
    glazed: potShape([[0, 0], [0.07, 0], [0.1, 0.03], [0.116, 0.09], [0.108, 0.16], [0.094, 0.19], [0.086, 0.186], [0.09, 0.165]]),
    straight: potShape([[0, 0], [0.098, 0], [0.105, 0.008], [0.108, 0.195], [0.099, 0.197], [0.098, 0.165]]),
  };
  /** A plant in a pot. `open`: how much of the wind reaches it. */
  const plant = (kind: Kind, pot: keyof typeof pots, color: string, x: number, y: number, z: number, size: number, open: number) => {
    add(pots[pot], paintOf(color, pot === "clay" ? 0.9 : 0.4), x, y, z, size, size, size);
    add(new THREE.CylinderGeometry(0.095, 0.095, 0.01, 20), soil, x, y + 0.17 * size, z, size, size, size);
    world.add(green.grow(kind, new THREE.Vector3(x, y, z), size, random(Math.round(x * 71 + z * 13 + 500)), open));
  };

  // Flat roofs with a low wall around them, and the building at the end of the alley.
  const tar = paintOf("#2b3460", 0.95);
  const coping = paintOf("#4a5480");
  for (const [left, right, near, end, roof] of [[-25, -4.4, 0, DEEP, 22.4], [4.4, 25, 0, DEEP, 16.2], [-17, 17, BACK, BACK - 6, 12.7], ...NEXT.map(([left, right, roof]) => [left, right, 0, DEEP, roof])]) {
    const [cx, cz, w, d] = [(left + right) / 2, (near + end) / 2, right - left, near - end];
    add(box, tar, cx, roof - 0.12, cz - 0.05, w - 0.1, 0.2, d - 0.1);
    many(box, coping, [[left + 0.12, roof + 0.22, cz, 0.34, 0.56, d], [right - 0.12, roof + 0.22, cz, 0.34, 0.56, d], [cx, roof + 0.22, end + 0.12, w, 0.56, 0.34]]);
  }
  for (const [left, right, roof] of NEXT) {
    const [cx, w] = [(left + right) / 2, right - left];
    const by = left < 0 ? -40 : 38;
    many(box, coping, [[cx, roof + 0.2, 0.12, w, 0.6, 0.8], [cx, roof - 0.35, 0.06, w, 0.18, 0.34]]);
    many(box, dark, [[by - 9, roof + 1.1, -4, 2.6, 1.9, 2.4], [by + 6, roof + 0.8, -5, 1.6, 1.3, 1.6], [by + 12, roof + 1.6, -6, 0.7, 3, 0.7]]);
  }
  add(box, paintOf("#20284c"), 0, 6.3, BACK - 3.05, 33.8, 12.5, 5.8);
  many(box, coping, [[0, 12.95, BACK + 0.1, 34.6, 0.5, 0.7], [0, 12.45, BACK + 0.06, 34.2, 0.16, 0.3]]);
  many(box, dark, [[-9, 13.6, BACK - 3, 2.6, 1.9, 2.4], [6, 13.2, BACK - 2.4, 1.4, 1, 1.4], [11, 14.2, BACK - 3.4, 0.7, 3, 0.7]]);

  // The alley: paving, a back door with a lamp, bins, crates, and washing on a line.
  const paving = brickwork(190, 27, [62, 66, 98]);
  paving.rotation.x = -Math.PI / 2;
  paving.position.set(0, -0.015, -10.5);
  const warmGlow = glowOf("#ffcf8a", 2.2);
  add(box, paintOf("#274b52", 0.7), 0, 1.2, BACK + 0.06, 1.35, 2.4, 0.12);
  many(box, paintOf("#8b93b3"), [[0, 2.5, BACK + 0.1, 1.75, 0.2, 0.26], [-0.78, 1.2, BACK + 0.1, 0.16, 2.5, 0.2], [0.78, 1.2, BACK + 0.1, 0.16, 2.5, 0.2], [0, 0.12, BACK + 0.6, 2.2, 0.24, 1.1], [0, 0.34, BACK + 0.35, 1.8, 0.22, 0.6]]);
  add(new THREE.SphereGeometry(0.16, 16, 12), warmGlow, 0, 3.02, BACK + 0.4).castShadow = false;
  const alley = new THREE.PointLight("#ffb46b", 34, 17, 1.7);
  alley.position.set(0, 3.2, BACK + 2.2);
  world.add(alley);
  add(box, paintOf("#6a3b34", 0.8), 4.3, 1.15, -6.6, 0.12, 2.3, 1.25);
  const bin = new THREE.CylinderGeometry(0.36, 0.3, 0.95, 18);
  const lid = new THREE.CylinderGeometry(0.4, 0.4, 0.09, 18);
  for (const [x, z] of [[-3.7, -3.4], [-3.65, -4.4], [3.6, -9]]) {
    add(bin, paintOf("#4b5a78", 0.5), x, 0.48, z);
    add(lid, paintOf("#5d6d8d", 0.5), x, 0.99, z);
  }
  many(box, wood, [[-3.5, 0.32, -7.1, 0.95, 0.64, 0.8], [-3.6, 0.9, -7.1, 0.75, 0.5, 0.65], [-3.45, 0.28, -8.2, 0.8, 0.56, 0.75], [3.6, 0.3, -3.2, 0.8, 0.6, 0.8]]);
  plant("geranium", "clay", "#c9694a", 3.6, 0.6, -3.2, 2, 0.8);
  plant("grass", "straight", "#5a6484", -3.3, 0, -10.6, 2.3, 0.75);
  plant("olive", "clay", "#c9694a", 1.75, 0, BACK + 0.9, 2.5, 0.6);
  plant("olive", "clay", "#b85f45", -1.75, 0, BACK + 0.9, 2.3, 0.6);
  add(box, dark, 0, 9.35, -7.6, 8.7, 0.025, 0.025);
  const clothes = washing(9.35, -7.6, paint, air);
  world.add(clothes.mesh);
  // Rooftops.
  add(new THREE.CylinderGeometry(1.35, 1.35, 2.5, 20), paintOf("#3a3354"), -21, 25.7, -3);
  add(new THREE.ConeGeometry(1.55, 1.1, 20), dark, -21, 27.5, -3);
  many(box, dark, [[-22, 23.5, -2.2, 0.14, 2.2, 0.14], [-20, 23.5, -2.2, 0.14, 2.2, 0.14], [-8, 23.4, -2, 1.2, 1.8, 1.2], [16, 17.3, -2, 2.6, 2, 2], [21.5, 17.2, -2, 0.9, 2.4, 0.9], [-11.5, 24.4, -2, 0.06, 4, 0.06], [-11.5, 25.8, -2, 1.5, 0.05, 0.05], [-11.5, 25.2, -2, 1.1, 0.05, 0.05]]);

  // Street: pavement, kerb, wet road with the shop's light lying on it.
  add(box, paintOf("#4b557c", 0.9), 0, -0.1, 2, 190, 0.2, 5);
  add(box, paintOf("#39446c", 0.8), 0, -0.13, 4.55, 190, 0.24, 0.22);
  const road = wetRoad(190, 26);
  road.position.set(0, -0.24, 17.66);
  world.add(road);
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

  const people = await unpackPeople(assets.people);
  await pause();

  /** Contact shadow: the soft dark patch where something meets a surface. Without it, things float. */
  const shadowMap = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, "rgba(30,12,8,.62)");
    g.addColorStop(0.5, "rgba(30,12,8,.26)");
    g.addColorStop(1, "rgba(30,12,8,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const contact = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false, userData: { fixed: true } });
  const ground = (x: number, y: number, z: number, w: number, d: number) => {
    const mesh = add(plane, contact, x, y + 0.006, z, w, d, 1);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = false;
  };
  /** Boards, plaster and paint that have been lived with: grain, scuffs, a little dirt. */
  const worn = (color: string, kind: "boards" | "plaster" | "panels", w: number, h: number) => paint(Math.round(w * 120), Math.round(h * 120), (c) => {
    const [W, H] = [w * 120, h * 120];
    c.fillStyle = color;
    c.fillRect(0, 0, W, H);
    if (kind === "boards") {
      for (let y = 0; y < H; y += 17) {
        c.fillStyle = `rgba(${rnd() < 0.5 ? "255,205,150" : "30,10,5"},${(0.04 + rnd() * 0.12).toFixed(2)})`;
        c.fillRect(0, y, W, 17);
        c.fillStyle = "rgba(25,8,4,.45)";
        c.fillRect(0, y, W, 1.4);
        for (let x = rnd() * 200; x < W; x += 150 + rnd() * 160) c.fillRect(x, y, 1.4, 17);
      }
    }
    if (kind === "panels") {
      for (let x = 0; x < W; x += 21) {
        c.fillStyle = "rgba(6,24,26,.4)";
        c.fillRect(x, 0, 1.6, H);
        c.fillStyle = "rgba(200,255,240,.1)";
        c.fillRect(x + 1.6, 0, 1.2, H);
      }
      // Shoes and boxes have knocked the bottom edge for years.
      for (let i = 0; i < 90; i++) {
        c.fillStyle = `rgba(${rnd() < 0.6 ? "214,196,164" : "12,26,28"},${(0.08 + rnd() * 0.3).toFixed(2)})`;
        c.fillRect(rnd() * W, H - rnd() ** 2 * H * 0.4, 2 + rnd() * 12, 1 + rnd() * 2);
      }
    }
    for (let i = 0; i < 70; i++) {
      const [x, y, size] = [rnd() * W, rnd() * H, 12 + rnd() * 60];
      const g = c.createRadialGradient(x, y, 0, x, y, size);
      g.addColorStop(0, `rgba(${rnd() < 0.5 ? "70,34,16" : "255,226,184"},${(0.02 + rnd() * 0.055).toFixed(3)})`);
      g.addColorStop(1, "rgba(70,34,16,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    // Corners gather shade.
    for (const [x0, y0, x1, y1, strength] of kind === "plaster" ? [[0, 0, W * 0.16, 0, 0.3], [W, 0, W * 0.84, 0, 0.3], [0, H, 0, H * 0.72, 0.28], [0, 0, 0, H * 0.14, 0.26]] : []) {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(48,18,10,${strength})`);
      g.addColorStop(1, "rgba(48,18,10,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
  });
  const room = (r: typeof HOME, deep: number, wall: string, floor: string) => {
    const [w, h] = [r.w + 0.6, r.h + 0.5];
    const inside = paintOf(wall, 0.95);
    add(box, new THREE.MeshStandardMaterial({ map: worn(wall, "plaster", w, h), roughness: 0.95 }), r.x, r.y, -deep, w, h, 0.1);
    for (const s of [-1, 1]) add(box, inside, r.x + (s * w) / 2, r.y, -deep / 2 - 0.25, 0.1, h, deep - 0.5);
    add(box, inside, r.x, r.y + h / 2, -deep / 2 - 0.25, w, 0.1, deep - 0.5);
    add(box, new THREE.MeshStandardMaterial({ map: worn(floor, "boards", w, deep), roughness: 0.62 }), r.x, r.y - r.h / 2 - 0.04, -deep / 2 - 0.25, w, 0.1, deep - 0.5);
  };
  const light = (x: number, y: number, z: number, color: string, reach: number) => {
    const l = new THREE.PointLight(color, 0, reach, 1.8);
    l.position.set(x, y, z);
    world.add(l);
    return l;
  };
  // Home: someone at a desk by the window, phone in hand.
  room(HOME, 2.9, "#e9b981", "#7a4a34");
  const sill = HOME.y - HOME.h / 2;
  const desk = sill + 0.8;
  add(box, wood, HOME.x + 0.1, desk, -1.12, 2.3, 0.05, 0.72);
  many(box, wood, [[-0.99, -1.42], [-0.99, -0.82], [1.19, -1.42], [1.19, -0.82]].map(([x, z]) => [HOME.x + x, sill + 0.4, z, 0.06, 0.78, 0.06]));
  add(box, wood, HOME.x + 0.1, desk - 0.07, -0.8, 2.2, 0.11, 0.03);
  const screenAt = { value: new THREE.Vector3() };
  const homeScreen = { at: screenAt, power: { value: 0 } };
  const seeker = buildPerson(people.seeker, homeScreen);
  seeker.body.position.set(HOME.x - 0.12, sill + 0.625, -1.78);
  seeker.body.scale.setScalar(1.17);
  seeker.body.rotation.y = 0.2;
  world.add(seeker.body);
  // The chair takes their weight.
  const chair = new THREE.Group();
  chair.position.set(HOME.x - 0.12, sill, -1.78);
  chair.scale.setScalar(1.17);
  chair.rotation.y = 0.2;
  const cushion = paintOf("#c98a4b", 0.95);
  add(box, wood, 0, 0.405, 0.04, 0.46, 0.04, 0.46, chair);
  add(new THREE.SphereGeometry(0.5, 24, 12), cushion, 0, 0.432, 0.04, 0.44, 0.06, 0.44, chair);
  for (const x of [-0.2, 0.2]) {
    add(box, wood, x, 0.2, 0.24, 0.04, 0.4, 0.04, chair);
    add(box, wood, x, 0.45, -0.19, 0.04, 0.92, 0.04, chair).rotation.x = -0.06;
  }
  for (const y of [0.62, 0.74, 0.86]) add(box, wood, 0, y, -0.205, 0.4, 0.06, 0.025, chair);
  world.add(chair);
  ground(HOME.x - 0.12, sill + 0.01, -1.6, 1.1, 1.1);
  ground(HOME.x + 0.1, sill + 0.01, -1.12, 2.8, 1.1);
  /** A phone in the right hand, its screen towards the face. The hand was closed around exactly this size: PHONE in scripts/hand.ts. */
  const rounded = (w: number, h: number, r: number) => {
    const s = new THREE.Shape();
    for (const [x, y, from] of [[1, 1, 0], [-1, 1, 0.5], [-1, -1, 1], [1, -1, 1.5]]) s.absarc(x * (w / 2 - r), y * (h / 2 - r), r, from * Math.PI, (from + 0.5) * Math.PI);
    return s;
  };
  const shell = new THREE.ExtrudeGeometry(rounded(0.0665, 0.142, 0.008), { depth: 0.0035, bevelSize: 0.0025, bevelThickness: 0.0025, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -0.00175);
  const phoneGlass = new THREE.ShapeGeometry(rounded(0.067, 0.1425, 0.008), 6);
  const handset = (hand: THREE.Object3D) => {
    const slab = add(shell, paintOf("#14161f", 0.25), 0, 0, 0, 1, 1, 1, hand);
    const face = glowOf("#a9d4ff", 1);
    add(phoneGlass, face, 0, 0, 0.0045, 1, 1, 1, slab).castShadow = false;
    return { slab, face };
  };
  const { slab, face: phone } = handset(seeker.phone);
  seeker.body.updateMatrixWorld(true);
  slab.getWorldPosition(screenAt.value);
  // Desk lamp.
  add(new THREE.CylinderGeometry(0.1, 0.12, 0.03, 24), dark, HOME.x + 0.92, desk + 0.04, -1.2);
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), dark, HOME.x + 0.92, desk + 0.28, -1.2);
  const homeShade = glowOf("#ffcf85", 1);
  add(new THREE.CylinderGeometry(0.1, 0.21, 0.23, 28, 1, true), homeShade, HOME.x + 0.92, desk + 0.58, -1.2);
  // What's on a desk in the evening: a mug, a notebook with a pen, a few papers.
  const cup = new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.04, 0.02], [0.042, 0.09], [0.038, 0.09], [0.035, 0.02], [0, 0.015]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
  const mug = (x: number, y: number, z: number, color: string, turn: number) => {
    const glaze = paintOf(color, 0.28);
    const m = add(cup, glaze, x, y, z);
    m.rotation.y = turn;
    add(new THREE.TorusGeometry(0.026, 0.006, 8, 20), glaze, 0.05, 0.047, 0, 1, 1, 1, m);
    ground(x, y - 0.004, z, 0.17, 0.17);
  };
  mug(HOME.x + 0.52, desk + 0.026, -0.98, "#e9e0d0", 0.6);
  for (const [i, turn] of [0.16, 0.05, -0.1].entries()) add(box, paintOf(["#f3e9d6", "#fbf4e6", "#f3e9d6"][i], 0.9), HOME.x - 0.66 + i * 0.012, desk + 0.028 + i * 0.003, -1.02, 0.21, 0.003, 0.297).rotation.y = turn;
  add(box, paintOf("#8a3b30", 0.7), HOME.x - 0.62, desk + 0.043, -1.02, 0.15, 0.016, 0.21).rotation.y = 0.24;
  add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), paintOf("#22336b", 0.3), HOME.x - 0.6, desk + 0.056, -1.0).rotation.set(Math.PI / 2, 0, 0.7);
  plant("rubber", "glazed", "#e4d9c6", HOME.x - 1.02, sill + 0.02, -0.5, 1.15, 0.45);
  // Shelf and picture on the back wall.
  add(box, wood, HOME.x - 1.0, HOME.y + 0.64, -2.7, 1.3, 0.05, 0.28);
  for (const [i, [x, tall, thick, color, lean]] of ([[-1.5, 0.26, 0.05, "#a8483a", 0], [-1.445, 0.3, 0.035, "#e2d4b8", 0], [-1.4, 0.24, 0.045, "#35538f", 0], [-1.35, 0.28, 0.03, "#d9a441", 0], [-1.31, 0.27, 0.05, "#2f5d56", 0], [-1.235, 0.25, 0.04, "#a8483a", 0.22], [-0.8, 0.22, 0.045, "#35538f", 0], [-0.75, 0.26, 0.035, "#e2d4b8", 0], [-0.7, 0.24, 0.04, "#7a3f5c", 0]] as const).entries())
    add(box, paintOf(color, 0.75), HOME.x + x + lean * 0.12, HOME.y + 0.665 + tall / 2, -2.68 + (i % 3) * 0.012, thick, tall, 0.19).rotation.z = -lean;
  for (const [i, color] of ["#d9a441", "#35538f", "#e2d4b8"].entries()) add(box, paintOf(color, 0.75), HOME.x - 0.55, HOME.y + 0.68 + i * 0.036, -2.68, 0.24 - i * 0.02, 0.034, 0.17).rotation.y = 0.1 - i * 0.13;
  add(box, paintOf("#fff1d6"), HOME.x + 0.75, HOME.y + 0.45, -2.82, 0.75, 0.95, 0.04);
  add(new THREE.CircleGeometry(0.22, 32), paintOf("#ff6b4a"), HOME.x + 0.75, HOME.y + 0.5, -2.79);
  const curtain = paintOf("#f1c9a0", 1);
  many(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), curtain, [-1, 1].flatMap((s) => [0, 1, 2].map((i) => [HOME.x + s * (1.5 - i * 0.13), HOME.y, -0.55, 0.17, HOME.h + 0.1, 0.16])));
  const homeLight = light(HOME.x + 0.75, sill + 1.45, -0.95, "#ffb867", 9);
  const homeFill = light(HOME.x - 0.4, HOME.y + 0.6, -0.5, "#ffd9a3", 6);

  // Shop: counter, stocked shelves, someone behind it, and a sign in the window.
  room(SHOP, 4, "#f0c68f", "#6b4433");
  const floor = SHOP.y - SHOP.h / 2;
  const front = new THREE.MeshStandardMaterial({ map: worn("#2f746e", "panels", 3.5, 1), roughness: 0.66 });
  add(box, front, SHOP.x + 0.35, floor + 0.58, -1.75, 3.5, 1.16, 0.65);
  add(box, paintOf("#1f4f4c", 0.7), SHOP.x + 0.35, floor + 0.06, -1.415, 3.5, 0.12, 0.03);
  const top = floor + 1.215;
  add(box, new THREE.MeshStandardMaterial({ map: worn("#d9b07c", "boards", 3.7, 0.8), roughness: 0.38 }), SHOP.x + 0.35, floor + 1.19, -1.72, 3.7, 0.05, 0.8);
  ground(SHOP.x + 0.35, floor + 0.01, -1.35, 4.3, 0.8);
  const shopScreen = { at: { value: new THREE.Vector3() }, power: { value: 0 } };
  const owner = buildPerson(people.owner, shopScreen);
  owner.body.position.set(SHOP.x + 0.57, floor + 1.105, -2.36);
  owner.body.scale.setScalar(1.16);
  owner.body.rotation.y = -0.22;
  world.add(owner.body);
  const { slab: shopSlab, face: shopPhone } = handset(owner.phone);
  owner.body.updateMatrixWorld(true);
  shopSlab.getWorldPosition(shopScreen.at.value);
  ground(SHOP.x + 0.55, floor + 0.01, -2.3, 0.9, 0.7);
  // Shelves, stocked by hand: books that lean, jars, bowls, gaps where something sold.
  const stock: Record<string, { book: number[][]; jar: number[][]; bowl: number[][] }> = {};
  const hues = ["#b9492f", "#7d9cc4", "#d9a441", "#e8dcc4", "#2f6b66", "#7a3f5c", "#3c4f86", "#c98f6a"];
  const of = (color: string) => (stock[color] ??= { book: [], jar: [], bowl: [] });
  const pick = () => hues[Math.floor(rnd() * hues.length)];
  for (const [row, h] of [0.52, 1.12, 1.72].entries()) {
    const shelf = floor + h + 0.35;
    add(box, wood, SHOP.x, shelf, -3.7, 5.2, 0.045, 0.4);
    many(box, dark, [-2.2, -0.75, 0.75, 2.2].map((x) => [SHOP.x + x, shelf - 0.08, -3.74, 0.03, 0.14, 0.26]));
    let x = -2.5;
    while (x < 2.45) {
      const kind = rnd();
      const base = shelf + 0.024;
      if (kind < 0.5) {
        // A run of books, the last one leaning if there's room.
        const run = 4 + Math.floor(rnd() * 7);
        for (let n = 0; n < run && x < 2.42; n++) {
          const [thick, tall] = [0.026 + rnd() * 0.034, 0.2 + rnd() * 0.13];
          of(pick()).book.push([SHOP.x + x + thick / 2, base + tall / 2, -3.66 + rnd() * 0.035, thick, tall, 0.17 + rnd() * 0.05]);
          x += thick + 0.003;
        }
        x += 0.05 + rnd() * 0.12;
      } else if (kind < 0.7) {
        for (let n = 0; n < 2 + rnd() * 3 && x < 2.4; n++) {
          const [wide, tall] = [0.1 + rnd() * 0.05, 0.13 + rnd() * 0.13];
          of(pick()).jar.push([SHOP.x + x + wide / 2, base, -3.68 + rnd() * 0.06, wide, tall, wide, rnd() * 6]);
          x += wide + 0.015 + rnd() * 0.05;
        }
      } else if (kind < 0.86) {
        const color = pick();
        for (let n = 0; n < 2 + rnd() * 4; n++) of(n % 3 === 2 ? "#e8dcc4" : color).bowl.push([SHOP.x + x + 0.11, base + n * 0.034, -3.66, 0.2 - n * 0.006, 0.075, 0.2 - n * 0.006, rnd() * 6]);
        x += 0.27 + rnd() * 0.08;
      } else {
        // Books lying flat, or a gap.
        if (row !== 1 || rnd() < 0.6) for (let n = 0, y = base; n < 2 + rnd() * 4; n++) {
          const thick = 0.025 + rnd() * 0.03;
          of(pick()).book.push([SHOP.x + x + 0.13, y + thick / 2, -3.67, 0.2 + rnd() * 0.05, thick, 0.16, rnd() * 0.3 - 0.15]);
          y += thick;
        }
        x += 0.31 + rnd() * 0.16;
      }
    }
  }
  const turned = (points: number[][]) => new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), 22);
  const jarShape = turned([[0, 0], [0.42, 0], [0.5, 0.08], [0.5, 0.62], [0.34, 0.78], [0.32, 0.84], [0.38, 0.86], [0.38, 1], [0, 1]]);
  const bowlShape = turned([[0, 0], [0.2, 0], [0.22, 0.12], [0.4, 0.5], [0.5, 1], [0.47, 1], [0.36, 0.55], [0, 0.2]]);
  for (const [color, { book, jar, bowl }] of Object.entries(stock)) {
    if (book.length) many(box, paintOf(color, 0.78), book);
    if (jar.length) many(jarShape, paintOf(color, 0.26), jar);
    if (bowl.length) many(bowlShape, paintOf(color, 0.3), bowl);
  }
  // On the counter: a till, a card reader, wrapped parcels, mugs, a jar of pens, a small plant.
  const till = paintOf("#2a3050", 0.4);
  add(box, till, SHOP.x - 0.78, top + 0.05, -1.78, 0.4, 0.1, 0.36);
  add(box, till, SHOP.x - 0.78, top + 0.25, -1.86, 0.36, 0.26, 0.03).rotation.x = -0.28;
  add(box, paintOf("#14161f", 0.3), SHOP.x - 0.38, top + 0.03, -1.58, 0.085, 0.035, 0.15).rotation.set(0.2, 0.3, 0);
  ground(SHOP.x - 0.78, top, -1.72, 0.6, 0.55);
  const kraft = paintOf("#b98a5a", 0.92);
  for (const [x, y, w, h, d, turn] of [[1.62, 0, 0.34, 0.16, 0.26, 0.14], [1.66, 0.16, 0.26, 0.11, 0.2, -0.22], [1.26, 0, 0.2, 0.09, 0.16, -0.35]]) {
    const parcel = add(box, kraft, SHOP.x + x, top + y + h / 2, -1.72, w, h, d);
    parcel.rotation.y = turn;
    // String tied both ways.
    add(box, paintOf("#f0e4cc", 1), 0, 0, 0, 0.04, 1.02, 1.02, parcel);
    add(box, paintOf("#f0e4cc", 1), 0, 0, 0, 1.01, 1.02, 0.05, parcel);
  }
  ground(SHOP.x + 1.5, top, -1.7, 0.9, 0.5);
  mug(SHOP.x + 0.12, top, -1.56, "#7d9cc4", 2.4);
  add(jarShape, paintOf("#e8dcc4", 0.3), SHOP.x - 0.1, top, -1.66, 0.085, 0.13, 0.085);
  for (const [i, color] of ["#b9492f", "#3c4f86", "#d9a441", "#2a3050"].entries()) add(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 6), paintOf(color, 0.5), SHOP.x - 0.115 + i * 0.011, top + 0.15, -1.66 + (i % 2) * 0.012).rotation.set((i % 2 ? 1 : -1) * 0.12, 0, 0.16 - i * 0.12);
  plant("fern", "glazed", "#3f6f86", SHOP.x - 1.22, top, -1.62, 1, 0.35);
  // In front of the counter: a crate of prints, a stool, a mat worn by the door.
  add(box, wood, SHOP.x - 1.95, floor + 0.2, -1.0, 0.62, 0.38, 0.42).rotation.y = 0.12;
  for (let i = 0; i < 7; i++) add(box, paintOf(hues[(i * 3) % 8], 0.85), SHOP.x - 2.16 + i * 0.066, floor + 0.42 + (i % 3) * 0.02, -1.0, 0.018, 0.34, 0.34).rotation.set(0, 0.12, -0.1 - (i % 2) * 0.05);
  ground(SHOP.x - 1.95, floor + 0.01, -0.95, 1.0, 0.75);
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 28), wood, SHOP.x + 1.45, floor + 0.62, -0.95);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.5;
    add(new THREE.CylinderGeometry(0.014, 0.018, 0.62, 8), wood, SHOP.x + 1.45 + Math.cos(a) * 0.15, floor + 0.31, -0.95 + Math.sin(a) * 0.15).rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
  }
  for (const [i, color] of ["#3c4f86", "#e8dcc4", "#b9492f"].entries()) add(box, paintOf(color, 0.78), SHOP.x + 1.45, floor + 0.665 + i * 0.036, -0.95, 0.24 - i * 0.02, 0.034, 0.17).rotation.y = 0.3 - i * 0.28;
  ground(SHOP.x + 1.45, floor + 0.01, -0.95, 0.65, 0.65);
  const shopShade = glowOf("#ffd28a", 1);
  for (const x of [-1.5, 0.35, 2.1]) {
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), dark, SHOP.x + x, floor + 2.65, -1.7);
    add(new THREE.SphereGeometry(0.12, 22, 16), shopShade, SHOP.x + x, floor + 2.28, -1.7);
  }
  plant("palm", "straight", "#d9cdb8", SHOP.x + 2.2, floor + 0.02, -0.75, 1.75, 0.4);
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
  // Neon: a bent glass tube, bright enough to glow.
  const tube = (color: string) => paint(512, 256, (c) => {
    c.font = "italic 700 170px 'Segoe Script', 'Brush Script MT', cursive";
    c.textAlign = "center";
    c.lineJoin = c.lineCap = "round";
    c.strokeStyle = color;
    c.lineWidth = 9;
    c.strokeText("Open", 256, 172);
  });
  const neon = new THREE.MeshBasicMaterial({ map: tube("#ffffff"), transparent: true, depthWrite: false });
  const neonSign = add(plane, neon, SHOP.x + 1.75, SHOP.y + 0.78, -0.2, 1.7, 0.85, 1);
  neonSign.castShadow = false;
  const neonLight = light(SHOP.x + 1.75, SHOP.y + 0.7, 0.5, "#ff5d6e", 5);
  // Clear coat: glass in the two big windows, with the evening sky sliding across it.
  const gleam = paint(512, 256, (c) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, 512, 256);
    for (const [x, w, strength] of [[90, 74, 0.5], [190, 22, 0.35], [350, 120, 0.42], [488, 16, 0.3]]) {
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, `rgba(150,170,255,${strength})`);
      g.addColorStop(0.7, `rgba(255,150,130,${strength * 0.5})`);
      g.addColorStop(1, "rgba(255,170,120,0)");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x + 70, 0); c.lineTo(x + 70 + w, 0); c.lineTo(x + w - 70, 256); c.lineTo(x - 70, 256);
      c.fill();
    }
  });
  gleam.wrapS = THREE.RepeatWrapping;
  // Fingerprints and wiped-over streaks: glass is never perfectly clean.
  const marks = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, opacity: 0.07,
    map: paint(512, 256, (c) => {
      c.lineCap = "round";
      for (let i = 0; i < 26; i++) {
        c.strokeStyle = `rgba(255,232,205,${(0.02 + rnd() * 0.05).toFixed(3)})`;
        c.lineWidth = 4 + rnd() * 14;
        const [x, y] = [rnd() * 512, rnd() * 256];
        c.beginPath();
        c.arc(x, y + 60, 60 + rnd() * 60, 3.6, 4.4 + rnd() * 0.8);
        c.stroke();
      }
      for (let i = 0; i < 16; i++) {
        c.fillStyle = `rgba(255,236,214,${(0.06 + rnd() * 0.1).toFixed(3)})`;
        c.beginPath();
        c.ellipse(170 + rnd() * 120, 120 + rnd() * 90, 2, 2.8, rnd(), 0, 7);
        c.fill();
      }
    }),
  });
  const coat = new THREE.MeshBasicMaterial({ map: gleam, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42 });
  for (const w of [HOME, SHOP]) add(plane, coat, w.x, w.y, -0.05, w.w, w.h, 1).castShadow = false;
  add(plane, marks, SHOP.x, SHOP.y, -0.06, SHOP.w, SHOP.h, 1).castShadow = false;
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
  const cable = new THREE.Group();
  cable.position.copy(from);
  world.add(cable);
  const hinge = to.clone().sub(from).normalize();
  const cableSwing = air.add(0, 0.42, 0.09, 0.2);
  add(new THREE.TubeGeometry(curve, 80, 0.022, 6), new THREE.MeshStandardMaterial({ color: dark.color, roughness: 0.8 }), -from.x, -from.y, -from.z, 1, 1, 1, cable);
  const bulbs = Array.from({ length: 19 }, (_, i) => {
    const at = curve.getPoint((i + 0.5) / 19);
    const mesh = add(new THREE.SphereGeometry(0.105, 16, 12), glowOf("#ffd07a", 1), at.x - from.x, at.y - 0.13 - from.y, at.z - from.z, 1, 1.2, 1, cable);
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

  const near = (at: THREE.Vector3, place: typeof HOME) => Math.abs(at.x - place.x) < place.w / 2 + 0.6 && Math.abs(at.y - place.y) < place.h / 2 + 0.4 && at.z > -4.2 && at.z < 0;
  mergeFixed(world, (at) => (near(at, HOME) ? "home" : near(at, SHOP) ? "shop" : at.y > 12 ? "roofs" : "street"));
  await pause();

  // Bright enough for the glow, in half the memory of the usual format.
  const light11 = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type };
  const target = new THREE.WebGLRenderTarget(4, 4, { ...light11, depthBuffer: false });
  // Small pixels hide jagged edges themselves, so sharp screens need less smoothing.
  const picture = new THREE.WebGLRenderTarget(4, 4, { ...light11, samples: window.devicePixelRatio > 1.3 ? 2 : 4 });
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.7, 0.86);
  const rays = sunRays(picture.texture);
  composer.addPass(new ScenePass(world, camera, picture));
  // Also carries the picture on to the next step, so it always runs.
  composer.addPass(rays);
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

  const street: Street = {
    resize,
    async ready() {
      // The graphics card prepares every material at the same time, in the background.
      renderer.setRenderTarget(picture);
      await renderer.compileAsync(world, camera);
      renderer.setRenderTarget(null);
      for (const scene of [0, 2, 5]) {
        await rest();
        street.draw(scene, 0, 0);
      }
      await rest();
      // The fullest scene, timed to the last pixel. Clearly slow machines start with fewer pixels instead of stuttering first.
      const pixel = new Uint8Array(4);
      const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      finish();
      // The best of a few, with room to spare: a graphics card that was idle takes a moment to get going.
      let took = Infinity;
      for (let i = 0; i < 5; i++) {
        const began = performance.now();
        street.draw(5, 0, 0);
        finish();
        took = Math.min(took, performance.now() - began);
      }
      if (took > 30) detail = Math.max(0.6, Math.sqrt(24 / took));
      resize();
    },
    // For machines that can't keep up: fewer pixels first, then no glow.
    slower() {
      if (detail > 0.6) detail *= 0.75;
      else bloom.enabled = false;
      resize();
    },
    draw(scene, time, sway, room) {
      // The camera rests on each shot and travels between them.
      const i = Math.min(shots.length - 2, Math.floor(scene));
      const t = smooth(0.1, 0.9, scene - i);
      const [a, b] = [shots[i], shots[i + 1]];
      const mix = (k: keyof Shot) => a[k] + (b[k] - a[k]) * t;
      let tall = Math.exp(Math.log(a.tall) + (Math.log(b.tall) - Math.log(a.tall)) * t) + (i === 3 ? Math.sin(Math.PI * t) * 5 : 0);
      // On very wide screens, stay close enough that the street always fills the picture.
      tall = Math.min(tall, 165 / camera.aspect);
      let [x, y, from, rise] = [mix("x"), mix("y"), mix("from"), mix("rise")];
      if (room) {
        const [end, near] = [room.side < 0 ? LEAN.home : LEAN.shop, Math.abs(room.side)];
        const size = (shot: typeof end) => Math.max(shot.tall, shot.wide / camera.aspect);
        const [whole, close] = [size(LEAN.both), size(end)];
        // Closing in by the same share every moment feels even; the aim shifts with the size of the picture.
        tall = whole * (close / whole) ** near;
        const t = whole > close ? (whole - tall) / (whole - close) : near;
        const lean = (a: number, b: number) => a + (b - a) * t;
        [x, y, from, rise] = [lean(LEAN.both.x, end.x), lean(ROAD + whole / 2, end.y), lean(LEAN.both.from, end.from), lean(LEAN.both.rise, end.rise)];
      }
      const away = tall / (2 * Math.tan((FOV * Math.PI) / 360));
      const drift = tall * 0.012;
      camera.position.set(x + from + Math.sin(time * 0.22) * drift + sway * tall * 0.05, y + rise + Math.cos(time * 0.17) * drift * 0.6, away);
      camera.lookAt(x, y, 0);

      // Home comes on first, then the shop, then the lights between them.
      const home = 0.14 + 0.86 * (room ? room.home : smooth(2.45, 2.95, scene));
      const shop = 0.12 + 0.88 * (room ? room.shop : smooth(3.5, 3.95, scene));
      homeLight.intensity = 6 * home;
      homeFill.intensity = 1.9 * home;
      level(homeShade, "#ffcf85", 0.35 + 1.7 * home);
      level(phone, "#a9d4ff", 0.6 + 1.1 * home);
      level(shopPhone, "#a9d4ff", 0.4 + 1.3 * shop);
      homeScreen.power.value = 0.08 * home;
      shopScreen.power.value = 0.16 * shop;
      // The people are only worked on when the camera is near enough to see them.
      seeker.body.visible = scene > 1.5;
      owner.body.visible = scene > 1.5;
      if (time && scene > 2.3 && scene < 5.6) {
        seeker.move(time, 0);
        owner.move(time, 4.2);
      }
      shopLight.intensity = 6 * shop;
      shopFill.intensity = 8 * shop;
      signLight.intensity = 0.5 + 1.6 * shop;
      level(neon, "#ff5468", 0.12 + 2.3 * shop);
      neonLight.intensity = 5 * shop;
      gleam.offset.x = camera.position.x * 0.035 + camera.position.y * 0.02;
      level(shopShade, "#ffd28a", 0.3 + 1.1 * shop);
      shopPool.opacity = 0.1 + 0.4 * shop;
      bulbs.forEach((bulb, n) => level(bulb, "#ffd07a", 0.025 + 2.6 * (room ? smooth(n * 0.045, 0.17 + n * 0.045, room.talk) : smooth(4.35 + n * 0.022, 4.5 + n * 0.022, scene)) * (0.94 + 0.06 * Math.sin(time * 1.7 + n * 2))));
      air.blow(time);
      clothes.move(time);
      green.move(time);
      // The cable hangs from its two ends, so it can only swing around the line between them.
      cable.quaternion.setFromAxisAngle(hinge, cableSwing.lean);
      stringLight.intensity = 34 * (room ? Math.max(0, room.talk) : smooth(4.4, 4.9, scene));
      for (const m of town) {
        m.uniforms.dusk.value = smooth(0.8, 2.6, scene);
        m.uniforms.night.value = smooth(5.1, 5.9, scene);
      }
      // The road is only in frame from the street, not from the roofs or up at the window.
      road.visible = !(room && room.side < -0.85) && scene > 1.4 && (scene < 2.75 || scene > 3.2);
      const sun = sky.draw(scene, time, shots === PHONE, camera);
      rays.uniforms.power.value = sun.power;
      rays.uniforms.sun.value.copy(sun.at);
      rays.uniforms.aspect.value = camera.aspect;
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
      road.dispose();
      rays.dispose();
      bloom.dispose();
      composer.dispose();
      target.dispose();
      picture.dispose();
      renderer.dispose();
    },
  };
  return street;
}
