import * as THREE from "three";
import { bend, type Face, base, normalsOf, openness, rig, smoothing } from "./human.ts";

/*
 * Hands from the same public domain human model as the heads, moved by its own finger bones.
 * Nobody poses the fingers by hand: each one closes until its skin meets what is being held, the way a real
 * grip works, and is never allowed through it. In "hand space" the wrist is the origin, the fingers point
 * along +y, the palm faces +z and the thumb is on +x. A left hand is the mirror image.
 */

/** A phone, in metres: width, height, thickness. Also used to draw it. */
export const PHONE = [0.0715, 0.147, 0.0085] as const;
const [CORNER, EDGE] = [0.0095, 0.0035];

type Pose = Record<string, THREE.Matrix4>;
type Angles = number[];
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const soft = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Distance to the phone's surface, below zero inside it. */
function phoneDistance(p: THREE.Vector3) {
  const [x, y, z] = [Math.abs(p.x) - PHONE[0] / 2 + CORNER, Math.abs(p.y) - PHONE[1] / 2 + CORNER, Math.abs(p.z) - PHONE[2] / 2 + EDGE];
  const flat = Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - CORNER + EDGE;
  return Math.hypot(Math.max(flat, 0), Math.max(z, 0)) + Math.min(Math.max(flat, z), 0) - EDGE;
}

export function humanHand(face: Face, holds: "phone" | "table", lean = vec(0, 0, 1)) {
  const shaped = bend(base.points, Object.fromEntries(Object.entries(face.shape).filter(([name]) => name.startsWith("macrodetails/"))));
  const at = (v: number) => vec(shaped[v * 3], shaped[v * 3 + 1], shaped[v * 3 + 2]).multiplyScalar(0.1);
  const joint = (list: number[]) => list.reduce((sum, v) => sum.add(at(v)), vec()).divideScalar(list.length);
  const wrist = joint(rig.bones["wrist.R"].head);
  const y = joint(rig.bones["finger3-1.R"].head).sub(wrist).normalize();
  const across = joint(rig.bones["finger2-1.R"].head).sub(joint(rig.bones["finger5-1.R"].head));
  const x = across.addScaledVector(y, -across.dot(y)).normalize();
  const toHand = new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(wrist).invert();
  const bones = Object.fromEntries(Object.entries(rig.bones).map(([name, b]) => {
    const [head, tail] = [joint(b.head).applyMatrix4(toHand), joint(b.tail).applyMatrix4(toHand)];
    return [name.replace(".R", ""), { parent: b.parent.replace(".R", ""), head, tail, way: tail.clone().sub(head).normalize() }];
  }));

  // Which bones move each point of skin, and by how much.
  const pull = new Map<number, [string, number][]>();
  for (const [name, list] of Object.entries(rig.weights)) for (const [v, w] of list) pull.set(v, [...(pull.get(v) ?? []), [name.replace(".R", ""), w]]);
  for (const list of pull.values()) {
    const all = list.reduce((sum, [, w]) => sum + w, 0);
    list.forEach((pair) => { pair[1] /= all; });
  }
  const skin = new Map([...pull.keys()].map((v) => [v, at(v).applyMatrix4(toHand)]));
  const main = (v: number) => pull.get(v)!.reduce((a, b) => (b[1] > a[1] ? b : a))[0];

  // How each finger bends: towards the palm, except the thumb, which folds across it.
  const fingers = [1, 2, 3, 4, 5].map((f) => {
    const chain = [1, 2, 3].map((n) => `finger${f}-${n}`);
    const axis = f === 1 ? bones[chain[1]].way.clone().cross(bones[chain[2]].way).normalize() : bones[chain[0]].way.clone().cross(vec(0, 0, 1)).normalize();
    const front = axis.clone().cross(bones[chain[2]].way).normalize();
    const own = [...skin.keys()].filter((v) => main(v).startsWith(`finger${f}-`));
    const tip = bones[chain[2]];
    const long = tip.tail.distanceTo(tip.head);
    const along = (v: number) => skin.get(v)!.clone().sub(tip.head).dot(tip.way) / long;
    const deep = (v: number) => skin.get(v)!.clone().sub(tip.head).dot(front);
    const pad = own.filter((v) => main(v) === chain[2]).reduce((a, b) => (deep(b) - 0.012 * Math.abs(along(b) - 0.6) > deep(a) - 0.012 * Math.abs(along(a) - 0.6) ? b : a));
    return { f, chain, axis, own, pad, along, deep };
  });
  type Finger = (typeof fingers)[number];

  const turn = (about: THREE.Vector3, by: THREE.Quaternion) => new THREE.Matrix4().makeTranslation(about).multiply(new THREE.Matrix4().makeRotationFromQuaternion(by)).multiply(new THREE.Matrix4().makeTranslation(about.clone().negate()));
  const around = (axis: THREE.Vector3, by: number) => new THREE.Quaternion().setFromAxisAngle(axis, by);
  /** Finger: bend at the knuckle, sideways, bend in the middle; the last joint follows, as tendons make it. Thumb: three ways at its root, then two bends. */
  const move = ({ f, chain, axis }: Finger, a: Angles, pose: Pose) => {
    const joints = f === 1
      ? [around(vec(0, 1, 0), a[0]).multiply(around(vec(0, 0, 1), a[1])).multiply(around(bones[chain[0]].way, a[2])), around(axis, a[3]), around(axis, a[4])]
      : [around(vec(0, 0, 1), a[1]).multiply(around(axis, a[0])), around(axis, a[2]), around(axis, a[2] * 0.6)];
    let parent = new THREE.Matrix4();
    chain.forEach((name, n) => {
      parent = parent.clone().multiply(turn(bones[name].head, joints[n]));
      pose[name] = parent;
    });
  };
  const still = new THREE.Matrix4();
  const placed = (v: number, pose: Pose, out = vec()) => {
    out.set(0, 0, 0);
    const p = vec();
    for (const [name, w] of pull.get(v)!) out.addScaledVector(p.copy(skin.get(v)!).applyMatrix4(pose[name] ?? still), w);
    return out;
  };

  // What is held, and where. A phone lies across the palm at a slant, its lower corner against the heel of the hand.
  const palm = [...skin.keys()].filter((v) => /^(wrist|metacarpal)/.test(main(v)));
  const phone = new THREE.Matrix4().makeRotationFromQuaternion(around(vec(0, 0, 1), -0.5).multiply(around(vec(0, 1, 0), 0.1)));
  phone.setPosition(0.011, 0.103, 0);
  const inPhone = phone.clone().invert();
  let lift = 0;
  const flatUp = lean.clone().normalize();
  if (holds === "phone") {
    // Rest it on the palm: as low as it goes without pressing in.
    for (lift = 0.06; lift > 0; lift -= 0.0003) {
      const q = vec();
      if (palm.some((v) => phoneDistance(q.copy(skin.get(v)!).sub(vec(0, 0, lift)).applyMatrix4(inPhone)) < -0.0006)) break;
    }
    phone.setPosition(0.011, 0.103, lift);
    inPhone.copy(phone).invert();
  } else lift = Math.max(...palm.map((v) => skin.get(v)!.dot(flatUp))) - 0.001;
  const distance = holds === "phone" ? (p: THREE.Vector3) => phoneDistance(p.clone().applyMatrix4(inPhone)) : (p: THREE.Vector3) => lift - p.dot(flatUp);

  const pose: Pose = {};
  const seed = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (const finger of fingers) {
    const thumb = finger.f === 1;
    const limits = thumb ? [[-0.9, 0.9], [-0.7, 0.7], [-0.9, 0.9], [-0.25, 0.9], [-0.2, 1.1]] : [[-0.45, 1.5], [-0.22, 0.22], [-0.1, 1.75]];
    // Relaxed fingers lie close together.
    const close = [0, 0, 0.12, 0.03, -0.07, -0.17][finger.f];
    const natural = holds === "phone" ? (thumb ? [0, 0, 0, 0.15, 0.3] : [0.35, close, 0.6]) : thumb ? [0, 0.3, 0, 0, 0.15] : [0.05, close, 0.16 + finger.f * 0.02];
    const p = vec();
    const cost = (a: Angles) => {
      move(finger, a, pose);
      let total = a.reduce((sum, v, i) => sum + (i === 1 && !thumb ? 2 : 0.02) * (v - natural[i]) ** 2, 0);
      for (const v of finger.own) {
        const d = distance(placed(v, pose, p));
        if (d < 0.0003) total += ((d - 0.0003) * 900) ** 2;
      }
      placed(finger.pad, pose, p);
      if (holds === "table") return total + (distance(p) * 90) ** 2;
      // Fingertips come round the far edge; the thumb lies along the near side of the glass.
      p.applyMatrix4(inPhone);
      const goal = thumb ? [PHONE[0] / 2 - 0.007, 0.012, PHONE[2] / 2] : [-PHONE[0] / 2 - 0.0005, p.y, 0.001];
      return total + ((p.x - goal[0]) * 70) ** 2 + ((p.y - goal[1]) * (thumb ? 6 : 18)) ** 2 + ((p.z - goal[2]) * (thumb ? 130 : 80)) ** 2;
    };
    let best = natural.slice();
    let low = Infinity;
    for (let start = 0; start < 6; start++) {
      let now = start ? limits.map(([a, b]) => a + (b - a) * seed()) : natural.slice();
      let value = cost(now);
      for (let step = 0.4; step > 0.002; step *= 0.93) for (let i = 0; i < 8; i++) {
        const next = now.map((v, k) => clamp(v + (seed() - 0.5) * 2 * step, limits[k][0], limits[k][1]));
        const c = cost(next);
        if (c < value) [now, value] = [next, c];
      }
      if (value < low) [best, low] = [now, value];
    }
    move(finger, best, pose);
  }
  const deepest = Math.min(...[...palm, ...fingers.flatMap((f) => f.own)].map((v) => distance(placed(v, pose))));
  if (deepest < -0.002) throw new Error(`A hand goes ${(-deepest * 1000).toFixed(1)} mm into the ${holds}`);
  const gaps = fingers.map((f) => (distance(placed(f.pad, pose)) * 1000).toFixed(1));

  return {
    phone,
    /** How far the palm's surface is from the wrist. */
    lift,
    report: `${holds}: fingertips ${gaps.join(", ")} mm away, deepest ${(deepest * 1000).toFixed(1)} mm`,
    /** The finished hand with a stretch of forearm that leads to `elbow` (in hand space); `share` of it is kept. */
    finish(elbow: THREE.Vector3, left: boolean, share: number, colors: { skin: THREE.Color; blush: THREE.Color }) {
      const goal = elbow.clone();
      if (left) goal.x *= -1;
      const rest = bones.lowerarm01.head.clone();
      const long = rest.length();
      const back = rest.clone().normalize();
      const swing = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(back, goal.clone().normalize()));
      const stretch = goal.length() / long;
      const reach = (p: THREE.Vector3) => p.dot(back) / long;
      pose.lowerarm01 = pose.lowerarm02 = swing;
      const names = new Map<number, number>();
      const kept = base.faces.filter((f) => f.every((v) => pull.has(v) && reach(skin.get(v)!) < share)).map((f) => f.map((v) => names.get(v) ?? (names.set(v, names.size), names.size - 1)));
      const [points, warm, nail, pale] = [0, 1, 2, 3].map(() => new Float64Array(names.size * 3));
      names.forEach((to, from) => {
        const p = placed(from, pose);
        const d = p.dot(goal) / goal.length();
        if (d > 0) p.addScaledVector(goal.clone().normalize(), d * (stretch - 1));
        points.set([left ? -p.x : p.x, p.y, p.z], to * 3);
        const own = fingers.find((f) => f.own.includes(from));
        const last = own && main(from) === own.chain[2];
        const knuckle = Math.min(...fingers.flatMap((f) => f.chain.map((n) => bones[n].head.distanceTo(skin.get(from)!))));
        warm[to * 3] = Math.max(last ? 0.5 * soft(0.3, 0.9, own.along(from)) : 0, 0.35 * (1 - soft(0.007, 0.014, knuckle)));
        nail[to * 3] = last && own.along(from) > 0.5 && own.deep(from) < -0.0035 ? 1 : 0;
        pale[to * 3] = skin.get(from)!.y > -0.01 && skin.get(from)!.z > 0.008 ? 1 : 0;
      });
      const once = smoothing(names.size, kept);
      const p = once.apply(points);
      const tris = once.faces.flatMap(([a, b, c, d]) => (left ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
      const normals = normalsOf(p, tris);
      const open = openness(p, normals, tris);
      const [w, n, l] = [warm, nail, pale].map((m) => once.apply(m));
      const [light, pink] = [new THREE.Color("#e9b793"), new THREE.Color("#e3ab98")];
      const color = new Float32Array(p.length);
      for (let v = 0; v < p.length / 3; v++) {
        const c = colors.skin.clone().lerp(light, 0.3 * l[v * 3]).lerp(colors.blush, w[v * 3]).lerp(pink, 0.75 * n[v * 3]).multiplyScalar(0.62 + 0.38 * open[v]);
        c.toArray(color, v * 3);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(p), 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from(normals), 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
      geometry.setIndex(tris);
      return geometry;
    },
  };
}
