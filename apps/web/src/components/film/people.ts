import * as THREE from "three";

/*
 * The two people in the story. They are made in scripts/sculpt.ts and scripts/human.ts and arrive here ready made,
 * in people.bin. The origin is the hips; +z is the way they face.
 */

type Point = [number, number, number];
type Part = { on: "body" | "head"; name: "flesh" | "cloth" | "hair" | "brows" | "eyes"; points: number; corners: number; reach: number; box: [number, number][] };
type Look = { nod: number; turn: number; head: Point; phone: [Point, [number, number, number, number]]; parts: (Part & { geometry: THREE.BufferGeometry })[] };
export type People = Record<"seeker" | "owner", Look>;

/** Unpacks what bake-film.mjs wrote: a short description, then each number as the step from the one before it. */
export async function unpackPeople(file: Response): Promise<People> {
  if (!file.ok || !file.body) throw new Error("People are missing");
  const bytes = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  let at = 4 + new DataView(bytes.buffer).getUint32(0, true);
  const people: People = JSON.parse(new TextDecoder().decode(bytes.subarray(4, at)));
  const small = (count: number, keep: (i: number, v: number) => void) => {
    for (let i = 0, v = 0; i < count; i++) keep(i, (v = (v + bytes[at + i]) & 255));
    at += count;
  };
  const large = (count: number, keep: (i: number, v: number) => void) => {
    for (let i = 0, v = 0; i < count; i++) keep(i, (v = (v + bytes[at + i] + bytes[at + count + i] * 256) & 65535));
    at += count * 2;
  };
  for (const { parts } of Object.values(people)) {
    for (const part of parts) {
      const index = new Uint16Array(part.corners);
      const [position, normal, color] = [0, 1, 2].map(() => new Float32Array(part.points * 3));
      for (let i = 0, next = 0; i < part.corners; i++) {
        const ago = bytes[at + i] + bytes[at + part.corners + i] * 256;
        index[i] = ago ? next - ago : next++;
      }
      at += part.corners * 2;
      part.box.forEach(([low, high], c) => large(part.points, (i, v) => (position[i * 3 + c] = low + ((high - low) * v) / 4095)));
      for (let c = 0; c < 3; c++) small(part.points, (i, v) => (normal[i * 3 + c] = (v - 127) / 127));
      for (let c = 0; c < 3; c++) small(part.points, (i, v) => (color[i * 3 + c] = (v / 255) ** 2));
      const morphs = part.reach ? [0, 1, 2].map(() => new Float32Array(part.points * 3)) : [];
      for (const morph of morphs) for (let c = 0; c < 3; c++) small(part.points, (i, v) => (morph[i * 3 + c] = ((v - 127) / 127) * part.reach));
      part.geometry = new THREE.BufferGeometry();
      if (part.reach) {
        part.geometry.morphAttributes.position = morphs.map((morph) => new THREE.BufferAttribute(morph, 3));
        part.geometry.morphTargetsRelative = true;
      }
      part.geometry.setIndex(new THREE.BufferAttribute(index, 1));
      for (const [name, values] of Object.entries({ position, normal, color })) part.geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
    }
  }
  return people;
}

/** Light from a phone screen, falling on a face. */
export type Screen = { at: { value: THREE.Vector3 }; power: { value: number } };

/** Subsurface scattering: light bleeds around soft edges and turns red where it passes through skin. */
function skinMaterial(screen: Screen) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.screenAt = screen.at;
    shader.uniforms.screenPower = screen.power;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 screenAt; uniform float screenPower;")
      .replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        "reflectedLight.directDiffuse += irradiance *",
        `vec3 wrap = vec3(0.42, 0.17, 0.09);
        vec3 bleed = clamp((dot(geometryNormal, directLight.direction) + wrap) / (1.0 + wrap), 0.0, 1.0);
        reflectedLight.directDiffuse += bleed * directLight.color *`,
      ))
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        vec3 toScreen = (viewMatrix * vec4(screenAt, 1.0)).xyz + vViewPosition;
        float apart = length(toScreen);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.5, 0.72, 1.0) * screenPower
          * clamp((dot(normal, toScreen / apart) + 0.2) / 1.2, 0.0, 1.0) / (1.0 + 14.0 * apart * apart);
        // Thin edges let a little light through.
        float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        reflectedLight.directDiffuse += reflectedLight.directDiffuse * vec3(0.55, 0.16, 0.08) * edge;`);
  };
  return material;
}

/** Thousands of fine strands, drawn as streaks that run from the crown down. */
function hairMaterial() {
  const strands = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  strands.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHair;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHair = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vHair;
      float spot(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float strand(vec2 p) { float i = floor(p.x), f = fract(p.x); f = f * f * (3.0 - 2.0 * f); return mix(spot(vec2(i, floor(p.y))), spot(vec2(i + 1.0, floor(p.y))), f); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      float around = atan(vHair.x, vHair.z + 0.02) + 0.25 * sin(vHair.y * 26.0);
      diffuseColor.rgb *= 0.62 + 0.5 * strand(vec2(around * 34.0, 1.0)) + 0.36 * strand(vec2(around * 95.0, 3.0));`);
  };
  return strands;
}

const soft = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function buildPerson(look: Look, screen: Screen) {
  const body = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(...look.head);
  // A little larger than life, so an expression carries across the street.
  head.scale.setScalar(1.1);
  body.add(head);
  const materials = {
    flesh: skinMaterial(screen),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }),
    hair: hairMaterial(),
    brows: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    eyes: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }),
  };
  // A smile, a blink and raised brows, each from 0 to 1.
  const mood = [0, 0, 0];
  for (const { on, name, reach, geometry } of look.parts) {
    const mesh = new THREE.Mesh(geometry, materials[name]);
    mesh.castShadow = mesh.receiveShadow = true;
    if (reach) mesh.morphTargetInfluences = mood;
    (on === "head" ? head : body).add(mesh);
  }
  // Where the phone is, in the right hand.
  const phone = new THREE.Group();
  phone.position.set(...look.phone[0]);
  phone.quaternion.set(...look.phone[1]);
  body.add(phone);
  head.rotation.set(look.nod, look.turn, 0);
  mood.splice(0, 3, 0.35, 0.12, 0.1);
  return {
    body,
    phone,
    pose(smile: number, blink: number, brows = 0) {
      mood.splice(0, 3, smile, blink, brows);
    },
    /** Small, unhurried movements: breathing, blinking, and a look up from the phone with a smile now and then. */
    move(time: number, offset: number) {
      const t = time + offset;
      const glance = soft(0.45, 0.9, Math.sin(t * 0.33) * 0.5 + 0.5);
      head.rotation.set(look.nod * (1 - 0.8 * glance) + 0.012 * Math.sin(t * 1.3), look.turn * (1 - 0.4 * glance) + 0.03 * Math.sin(t * 0.47), 0.018 * Math.sin(t * 0.6));
      // A blink takes a seventh of a second, every three to six seconds. The lids are lower while reading.
      const since = (t + 0.9 * Math.sin(t * 0.41)) % 4.3;
      const blink = since < 0.15 ? Math.sin((since / 0.15) * Math.PI) : 0;
      this.pose(0.15 + 0.6 * soft(0.3, 0.95, Math.sin(t * 0.33 - 0.7) * 0.5 + 0.5), Math.max(blink, 0.06 * (1 - glance)), 0.35 * glance + 0.12 * Math.sin(t * 0.7));
      body.scale.y = body.scale.x * (1 + 0.0035 * Math.sin(t * 1.5));
    },
  };
}
