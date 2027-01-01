import * as THREE from "three";
import { humanHand } from "./hand.ts";
import { type Face, humanHead } from "./human.ts";

/*
 * The two people in the landing page film, sculpted in code: a body is described as soft shapes that
 * melt into each other, then turned into one smooth surface. Measurements are in metres, and everything
 * is complete from every side. The origin is the hips; +z is the way they face.
 * This is too slow to do in the browser: `npm run bake:film` saves the result as film/people.bin.
 */

type Field = (x: number, y: number, z: number) => number;
type Point = [number, number, number];
type Shade = (x: number, y: number, z: number, out: THREE.Color) => void;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const soft = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from)); // Also runs downwards when from > to.
  return t * t * (3 - 2 * t);
};
/** Joins two shapes with a rounded seam `k` wide, like clay. */
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const egg = (x: number, y: number, z: number, c: Point, rx: number, ry: number, rz: number) => {
  const [px, py, pz] = [(x - c[0]) / rx, (y - c[1]) / ry, (z - c[2]) / rz];
  const near = Math.sqrt(px * px + py * py + pz * pz);
  const slope = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2);
  return slope < 1e-6 ? -Math.min(rx, ry, rz) : (near * (near - 1)) / slope;
};
/** A limb: a line from a to b, getting thicker or thinner along the way. */
const limb = (x: number, y: number, z: number, a: Point, b: Point, ra: number, rb: number) => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - ra - (rb - ra) * t;
};

/** Turns a described shape into a surface (surface nets), with smooth normals and soft shading in its creases. */
function sculpt(field: Field, min: Point, max: Point, step: number, shade: Shade) {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / step) + 1);
  const values = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Look at blocks of four first, and only measure closely where the surface can be.
  const size = 4;
  const safe = step * size * 1.25;
  for (let k = 0; k < nz; k += size) {
    for (let j = 0; j < ny; j += size) {
      for (let i = 0; i < nx; i += size) {
        const middle = field(min[0] + (i + 1.5) * step, min[1] + (j + 1.5) * step, min[2] + (k + 1.5) * step);
        const far = Math.abs(middle) > safe;
        for (let c = k; c < Math.min(nz, k + size); c++) for (let b = j; b < Math.min(ny, j + size); b++) for (let a = i; a < Math.min(nx, i + size); a++) values[at(a, b, c)] = far ? middle : field(min[0] + a * step, min[1] + b * step, min[2] + c * step);
      }
    }
  }
  const index = new Int32Array(values.length).fill(-1);
  const places: number[] = [];
  const faces: number[] = [];
  const corners = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const cell = at(i, j, k);
        let full = 0;
        for (const c of corners) if (values[cell + c] < 0) full++;
        if (full === 0 || full === 8) continue;
        let [x, y, z, cuts] = [0, 0, 0, 0];
        for (const [a, b] of edges) {
          const va = values[cell + corners[a]];
          const vb = values[cell + corners[b]];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          cuts++;
        }
        index[cell] = places.length / 3;
        places.push(min[0] + (i + x / cuts) * step, min[1] + (j + y / cuts) * step, min[2] + (k + z / cuts) * step);
      }
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) faces.push(a, c, b, a, d, c);
    else faces.push(a, b, c, a, c, d);
  };
  const [sx, sy, sz] = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const c = at(i, j, k);
        const inside = values[c] < 0;
        if (inside !== values[c + sx] < 0) quad(index[c - sy - sz], index[c - sz], index[c], index[c - sy], !inside);
        if (inside !== values[c + sy] < 0) quad(index[c - sx - sz], index[c - sx], index[c], index[c - sz], !inside);
        if (inside !== values[c + sz] < 0) quad(index[c - sx - sy], index[c - sy], index[c], index[c - sx], !inside);
      }
    }
  }
  const normals = new Float32Array(places.length);
  const colors = new Float32Array(places.length);
  const tint = new THREE.Color();
  const e = step * 0.6;
  for (let v = 0; v < places.length; v += 3) {
    const [x, y, z] = [places[v], places[v + 1], places[v + 2]];
    let [a, b, c] = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)];
    const long = Math.hypot(a, b, c) || 1;
    [a, b, c] = [a / long, b / long, c / long];
    normals.set([a, b, c], v);
    // Ambient occlusion: how closed-in this spot is.
    let closed = 0;
    for (const reach of [0.012, 0.03, 0.06]) closed += Math.max(0, reach - field(x + a * reach, y + b * reach, z + c * reach)) / reach;
    shade(x, y, z, tint);
    const open = 1 - 0.24 * closed;
    // Shade in skin and cloth stays warm rather than going grey.
    colors.set([tint.r * (0.25 + 0.75 * open), tint.g * open, tint.b * open], v);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  return geometry;
}

export type Look = {
  face: Face; top: string; trousers: string; shoes: string;
  seated: boolean; apron?: string;
  /** How wide the shoulders are against an average adult. */
  frame: number;
  /** Where each wrist is, which way the fingers point and the palm faces. The right hand holds a phone, the left rests on the table. */
  right: Reach; left: Reach;
  /** How high the table is above the hips. */
  table: number;
  nod: number; turn: number;
};
type Reach = { wrist: Point; fingers: Point; palm: Point };

/** What each surface is made of. The browser turns these names into real materials. */
const made = (name: string, color = "#ffffff") => Object.assign(new THREE.MeshBasicMaterial({ color }), { name });

export function sculptPerson(look: Look) {
  const body = new THREE.Group();
  const [flesh, cloth] = ["flesh", "cloth"].map((name) => made(name));
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  };
  const plain = (color: string): Shade => {
    const c = new THREE.Color(color);
    return (_x, _y, _z, out) => void out.copy(c);
  };

  // The head, on a neck that can turn.
  const head = new THREE.Group();
  head.position.set(0, 0.632, -0.004);
  body.add(head);
  for (const { geometry, material, morphs } of humanHead(look.face)) {
    geometry.userData.morphs = morphs;
    put(geometry, made(material), head);
  }
  if (look.face.glasses) {
    const wire = made("eyes", "#1a1412");
    for (const side of [-1, 1]) {
      const rim = put(new THREE.TorusGeometry(0.0215, 0.0013, 8, 36), wire, head);
      rim.position.set(side * 0.0318, 0.07, 0.1065);
      rim.scale.y = 0.86;
      rim.rotation.y = side * 0.1;
      const arm = put(new THREE.CylinderGeometry(0.0012, 0.0012, 0.108, 6), wire, head);
      arm.position.set(side * 0.0655, 0.075, 0.051);
      arm.rotation.set(Math.PI / 2, 0, side * 0.22);
    }
    const bridge = put(new THREE.TorusGeometry(0.0105, 0.0012, 6, 14, Math.PI), wire, head);
    bridge.position.set(0, 0.0725, 0.108);
    bridge.scale.y = 0.4;
  }
  const [skin, blush] = [new THREE.Color(look.face.skin), new THREE.Color(look.face.blush)];

  // Arms: the elbow is worked out from where the hand is.
  const arms = ([[-1, look.right], [1, look.left]] as const).map(([side, asked]) => {
    let reach: Reach = asked;
    const fingers = new THREE.Vector3(...reach.fingers).normalize();
    const palm = new THREE.Vector3(...reach.palm);
    palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fingers.clone().cross(palm), fingers, palm));
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(turn.clone().invert());
    if (side > 0) down.x *= -1;
    const hand = humanHand(look.face, side < 0 ? "phone" : "table", down);
    if (side > 0) reach = { ...reach, wrist: [reach.wrist[0], look.table + hand.lift, reach.wrist[2]] };
    const shoulder: Point = [side * 0.172 * look.frame, 0.462, -0.018];
    const [upper, fore] = [0.285, 0.262];
    const to = new THREE.Vector3(...reach.wrist).sub(new THREE.Vector3(...shoulder));
    const far = Math.min(to.length(), (upper + fore) * 0.995);
    to.normalize();
    const along = (upper * upper - fore * fore + far * far) / (2 * far);
    const out = new THREE.Vector3(side * 0.55, -1, -0.35);
    out.addScaledVector(to, -out.dot(to)).normalize();
    const elbow = new THREE.Vector3(...shoulder).addScaledVector(to, along).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - along * along)));
    return { side, hand, turn, shoulder, elbow: elbow.toArray() as Point, wrist: new THREE.Vector3(...shoulder).addScaledVector(to, far).toArray() as Point };
  });
  const between = (a: Point, b: Point, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Point;

  // Folds gather at the waist and the elbows, and fade where cloth is pulled tight.
  const folds = (x: number, y: number, z: number) => {
    let near = 1 - soft(0.02, 0.24, Math.abs(y - 0.06));
    for (const arm of arms) near = Math.max(near, 1 - soft(0.02, 0.13, Math.hypot(x - arm.elbow[0], y - arm.elbow[1], z - arm.elbow[2])));
    return (0.0012 + 0.0046 * near) * Math.sin(y * 74 + 5 * Math.sin(x * 13 + 1) + 4 * Math.sin(z * 15));
  };
  const rolled = Boolean(look.apron);
  const chest: Field = (x, y, z) => {
    x /= look.frame;
    let d = melt(egg(x, y, z, [0, 0.36, -0.012], 0.158, 0.2, 0.108), egg(x, y, z, [0, 0.14, 0], 0.137, 0.17, 0.103), 0.08);
    d = melt(d, egg(x, y, z, [0, -0.02, -0.012], 0.184, 0.13, 0.14), 0.06);
    d = melt(d, limb(Math.abs(x), y, z, [0, 0.49, -0.024], [0.145, 0.46, -0.018], 0.058, 0.055), 0.075);
    return melt(d, limb(x, y, z, [0, 0.49, -0.026], [0, 0.552, -0.022], 0.07, 0.056), 0.05);
  };
  const shirt: Field = (x, y, z) => {
    let d = chest(x, y, z);
    for (const { shoulder, elbow, wrist } of arms) {
      const cuff = between(elbow, wrist, rolled ? 0.3 : 0.96);
      let sleeve = melt(limb(x, y, z, shoulder, elbow, 0.059, 0.047), limb(x, y, z, elbow, cuff, 0.046, rolled ? 0.046 : 0.034), 0.02);
      sleeve = melt(sleeve, limb(x, y, z, between(elbow, wrist, rolled ? 0.2 : 0.86), cuff, rolled ? 0.051 : 0.038, rolled ? 0.05 : 0.037), 0.006);
      d = melt(d, sleeve, 0.045);
    }
    d += folds(x, y, z);
    // Hem and collar are thicker bands.
    d = melt(d, chest(x, y, z) - 0.006 + 60 * Math.max(0, Math.abs(y + (look.seated ? 0.0 : 0.045)) - 0.014) ** 2, 0.006);
    const collar = Math.hypot(Math.hypot(x / look.frame, z + 0.02 + 0.3 * (y - 0.545)) - 0.058, y - 0.545 + 0.22 * z) - 0.0085;
    return Math.max(melt(d, collar, 0.01), y - 0.566 + 0.22 * z, (look.seated ? -0.02 : -0.066) - y);
  };
  const reachOf = (margin: number) => {
    const all = arms.flatMap((a) => [a.elbow, a.wrist, a.shoulder]);
    return [0, 1, 2].map((i) => [Math.min(...all.map((p) => p[i])) - margin, Math.max(...all.map((p) => p[i])) + margin]);
  };
  const [ax, ay, az] = reachOf(0.075);
  put(sculpt(shirt, [Math.min(ax[0], -0.28), Math.min(ay[0], -0.1), Math.min(az[0], -0.2)], [Math.max(ax[1], 0.28), 0.62, Math.max(az[1], 0.19)], 0.014, plain(look.top)), cloth);

  if (look.apron) {
    // An apron cut to the body: the same shape, a little bigger, trimmed to a bib and straps.
    const apron: Field = (x, y, z) => {
      const s = Math.abs(x);
      const over = melt(chest(x, y, z), limb(s, y, z, [0.02, 0.0, 0.0], [0.1, -0.42, 0.03], 0.12, 0.13), 0.1);
      const bib = Math.max(s - 0.105 - 0.075 * soft(0.2, 0.05, y), y - 0.375, -0.4 - y, -z + 0.01);
      return Math.max(over - 0.016, -(over + 0.014), bib);
    };
    const pale = new THREE.Color(look.apron);
    const seam = pale.clone().multiplyScalar(0.72);
    put(sculpt(apron, [-0.21, -0.42, -0.16], [0.21, 0.42, 0.19], 0.0105, (x, y, z, out) => {
      // A pocket across the front, drawn by its stitching.
      const pocket = Math.max(Math.abs(x) - 0.085, Math.abs(y - 0.02) - 0.06);
      out.copy(pale).lerp(seam, z > 0.03 ? Math.max(1 - soft(0.002, 0.007, Math.abs(pocket)), 1 - soft(0.002, 0.007, Math.abs(y - 0.355))) : 0);
    }), cloth);
    // Straps and ties lie on the shirt: each point is pushed in until it touches.
    const strap = made("cloth", look.apron);
    const lay = (points: Point[]) => {
      const line = points.map(([x, y, z]) => {
        const out = new THREE.Vector3(x, 0, z).normalize();
        let far = 0.3;
        for (let i = 0; i < 24; i++) far -= shirt(out.x * far, y, out.z * far) * 0.8;
        return new THREE.Vector3(out.x * (far + 0.003), y, out.z * (far + 0.003));
      });
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 40, 0.0085, 8), strap);
    };
    const both = (points: Point[]) => lay([...points, ...points.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z] as Point)]);
    both([[0.09, 0.365, 0.11], [0.082, 0.44, 0.09], [0.076, 0.5, 0.055], [0.078, 0.54, 0.01], [0.074, 0.552, -0.035], [0.05, 0.545, -0.08], [0, 0.538, -0.1]]);
    both([[0.16, 0.075, 0.03], [0.15, 0.075, -0.05], [0.08, 0.075, -0.11], [0, 0.072, -0.13]]);
  }

  // Legs, all the way down to the shoes.
  const legs = [-1, 1].map((side) => {
    const hip: Point = [side * 0.088, 0, -0.01];
    const knee: Point = look.seated ? [side * 0.115, 0.012, 0.42] : [side * 0.1, -0.45, 0.02];
    const ankle: Point = look.seated ? [side * 0.12, -0.42, 0.39 - side * 0.05] : [side * 0.11, -0.85, -0.02];
    return { hip, knee, ankle };
  });
  const trousers: Field = (x, y, z) => {
    let d = egg(x, y, z, [0, 0.0, -0.014], 0.158, 0.094, 0.118);
    for (const { hip, knee, ankle } of legs) {
      const leg = melt(limb(x, y, z, hip, knee, 0.086, 0.063), limb(x, y, z, knee, ankle, 0.061, 0.048), 0.03);
      d = melt(d, leg, 0.03);
      const near = 1 - soft(0.03, 0.16, Math.hypot(x - knee[0], y - knee[1], z - knee[2]));
      const low = 1 - soft(0.02, 0.12, Math.abs(y - ankle[1] - 0.03));
      d += 0.0045 * Math.max(near, low) * Math.sin((look.seated ? y + z : y) * 82 + 4 * Math.sin(x * 21));
    }
    // Nothing under the shirt, so the two never show through each other.
    const hem = look.seated ? -0.02 : -0.066;
    return Math.max(d, legs[0].ankle[1] - 0.008 - y, -Math.max(chest(x, y, z) + 0.012, hem + 0.014 - y));
  };
  put(sculpt(trousers, [-0.22, legs[0].ankle[1] - 0.04, -0.15], [0.22, 0.115, look.seated ? 0.52 : 0.13], 0.0155, plain(look.trousers)), cloth);
  const [upper, sole] = [new THREE.Color(look.shoes), new THREE.Color("#e9e2d6")];
  for (const { ankle } of legs) {
    const [x0, y0, z0] = ankle;
    const shoe: Field = (x, y, z) => {
      [x, y, z] = [x - x0, y - y0, z - z0];
      let d = melt(limb(x, y, z, [0, -0.045, -0.03], [0, -0.062, 0.12], 0.043, 0.036), limb(x, y, z, [0, 0.02, -0.012], [0, -0.04, -0.02], 0.045, 0.045), 0.03);
      d = melt(d, limb(x, y + 0.074, z, [0, 0, -0.035], [0, 0, 0.125], 0.044, 0.042), 0.006);
      return Math.max(d, -0.09 - y);
    };
    put(sculpt(shoe, [x0 - 0.07, y0 - 0.11, z0 - 0.1], [x0 + 0.07, y0 + 0.09, z0 + 0.19], 0.011, (_x, y, _z, out) => void out.copy(y - y0 < -0.068 ? sole : upper)), cloth);
  }

  // Hands, on their forearms. Long sleeves cover all but the wrist.
  for (const { side, hand, turn, wrist, elbow } of arms) {
    const back = new THREE.Vector3(...elbow).sub(new THREE.Vector3(...wrist)).applyQuaternion(turn.clone().invert());
    const mesh = put(hand.finish(back, side > 0, rolled ? 0.82 : 0.3, { skin, blush }), flesh);
    mesh.quaternion.copy(turn);
    mesh.position.set(...wrist);
  }
  const { hand, turn, wrist } = arms[0];
  const phone = new THREE.Object3D();
  hand.phone.clone().premultiply(new THREE.Matrix4().makeRotationFromQuaternion(turn).setPosition(...wrist)).decompose(phone.position, phone.quaternion, phone.scale);

  return { body, head, phone, report: arms.map((arm) => arm.hand.report) };
}

const RESTING: Reach = { wrist: [0.17, 0.2, 0.3], fingers: [-0.45, -0.06, 1], palm: [0, -1, 0] };
const [M, X] = ["macrodetails/", "expression/units/caucasian/"];
export const LOOKS: { seeker: Look; owner: Look } = {
  seeker: {
    face: {
      shape: {
        [`${M}caucasian-male-young`]: 0.6, [`${M}asian-male-young`]: 0.2, [`${M}african-male-young`]: 0.2, [`${M}universal-male-young-averagemuscle-averageweight`]: 1,
        [`${X}mouth-corner-puller`]: 0.42, "mouth/mouth-lowerlip-volume-decr": 0.45, "mouth/mouth-upperlip-volume-decr": 0.3, "mouth/mouth-scale-horiz-decr": 0.25,
        "head/head-fat-decr": 0.45, "head/head-oval": 0.35, "eyes/l-eye-scale-incr": 0.3, "eyes/r-eye-scale-incr": 0.3, "nose/nose-width3-decr": 0.35, "cheek/l-cheek-bones-incr": 0.3, "cheek/r-cheek-bones-incr": 0.3,
        [`${X}eye-left-opened-up`]: 0.2, [`${X}eye-right-opened-up`]: 0.2,
      },
      skin: "#cf9270", blush: "#b9634c", lips: "#a65d50", hair: "#3d2618", grey: 0, eyes: "#3f2e1e", cut: "crop", beard: false, glasses: false, gaze: [0.2, 0],
    },
    top: "#4a77b4", trousers: "#2f3550", shoes: "#a4503f", seated: true, frame: 0.91,
    right: { wrist: [-0.1, 0.325, 0.3], fingers: [0.3, 0.74, 0.55], palm: [0.12, 0.5, -1] },
    left: RESTING, table: 0.171, nod: 0.16, turn: -0.08,
  },
  owner: {
    face: {
      shape: {
        [`${M}caucasian-male-young`]: 0.33, [`${M}asian-male-young`]: 0.12, [`${M}african-male-young`]: 0.15, [`${M}caucasian-male-old`]: 0.4, [`${M}universal-male-young-averagemuscle-averageweight`]: 0.6, [`${M}universal-male-old-averagemuscle-averageweight`]: 0.4,
        [`${X}mouth-corner-puller`]: 0.6, "mouth/mouth-lowerlip-volume-decr": 0.4, "mouth/mouth-scale-horiz-decr": 0.2,
        "nose/nose-hump-incr": 0.35, "nose/nose-scale-vert-incr": 0.2, "head/head-rectangular": 0.3, "mouth/mouth-laugh-lines-in": 0.5,
        [`${X}eye-left-opened-up`]: 0.25, [`${X}eye-right-opened-up`]: 0.25,
      },
      skin: "#c98f68", blush: "#b0604a", lips: "#a9695a", hair: "#2f2926", grey: 0.55, eyes: "#3a2415", cut: "parted", beard: true, glasses: true, gaze: [0.2, 0],
    },
    top: "#efe6d8", trousers: "#2c3450", shoes: "#3a3034", seated: false, frame: 1.04, apron: "#b9492f",
    right: { wrist: [-0.1, 0.335, 0.31], fingers: [0.3, 0.74, 0.55], palm: [0.12, 0.5, -1] },
    left: { ...RESTING, wrist: [0.2, 0, 0.33] }, table: 0.095, nod: 0.13, turn: -0.06,
  },
};
