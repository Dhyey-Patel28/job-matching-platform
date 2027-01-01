import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

/** Small repeatable noise, shared by the shaders below. */
const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

/**
 * Atmospheric perspective: a far layer of town, with windows, roof edges catching the sun,
 * and haze that thickens towards the ground.
 */
export function townMaterial(color: string, haze: number, lit: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      color: { value: new THREE.Color(color) },
      hazeDay: { value: new THREE.Color("#ffb486") },
      hazeNight: { value: new THREE.Color("#3a2f66") },
      dark: { value: new THREE.Color("#111a45") },
      warm: { value: new THREE.Color("#ffc777") },
      haze: { value: haze },
      lit: { value: lit },
      dusk: { value: 0 },
      night: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vAt; varying vec3 vSide; varying vec2 vWall; varying vec2 vSize; varying float vSeed;
      void main() {
        vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        vWall = vec2(position.x + 0.5, 0.5 - position.y) * vSize;
        vSeed = instanceMatrix[3].x;
        vSide = normal;
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vAt = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color, hazeDay, hazeNight, dark, warm; uniform float haze, lit, dusk, night;
      varying vec3 vAt; varying vec3 vSide; varying vec2 vWall; varying vec2 vSize; varying float vSeed;
      ${NOISE}
      float bar(float v, float from, float to, float blur) { return smoothstep(from - blur, from + blur, v) * (1.0 - smoothstep(to - blur, to + blur, v)); }
      void main() {
        vec3 wall = mix(color, mix(color, dark, 0.8), night) * (0.94 + 0.12 * hash(vec2(floor(vSeed * 7.0), 3.0)));
        float front = step(0.5, vSide.z);
        wall *= mix(0.7, 1.0, front);
        // Windows in a centred grid, drawn only on fronts wide enough to have them.
        float columns = floor((vSize.x - 0.7) / 1.15);
        vec2 at = vec2((vWall.x - (vSize.x - columns * 1.15) * 0.5) / 1.15, (vWall.y - 1.0) / 1.7);
        vec2 blur = clamp(fwidth(at), 0.001, 0.5);
        vec2 cell = floor(at), in1 = fract(at);
        float glass = bar(in1.x, 0.27, 0.73, blur.x) * bar(in1.y, 0.2, 0.76, blur.y);
        glass *= front * step(0.0, at.x) * step(at.x, columns) * step(0.0, at.y) * step(2.0, columns);
        // More lights come on as the evening goes.
        float on = step(1.0 - lit * (0.45 + 0.55 * dusk + 0.5 * night), hash(cell + floor(vSeed * 13.0)));
        vec3 pane = mix(wall * 0.74, warm * (0.75 + 0.5 * dusk), on);
        vec3 look = mix(wall, pane, glass * mix(0.75, 1.0, on));
        // A roof ledge, and the thin line of sun along it.
        float ledge = front * (1.0 - smoothstep(0.3, 0.36, vWall.y));
        look = mix(look, wall * 1.16, ledge);
        look += warm * front * (1.0 - smoothstep(0.03, 0.14, vWall.y)) * 0.55 * (1.0 - dusk) ;
        vec3 air = mix(hazeDay, hazeNight, max(night, dusk * 0.6));
        look = mix(look, air, haze * (0.28 + 0.72 * (1.0 - smoothstep(0.0, 19.0, vAt.y))));
        gl_FragColor = vec4(look, 1.0);
      }`,
  });
}

/** Planar reflections: a wet road that mirrors the street, sharp in the puddles and smeared between them. */
export function wetRoad(width: number, depth: number) {
  const road = new Reflector(new THREE.PlaneGeometry(width, depth), {
    textureWidth: 640,
    textureHeight: 640,
    multisample: 0,
    clipBias: 0.003,
    shader: {
      name: "WetRoad",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vAt;
        void main() {
          vUv = textureMatrix * vec4(position, 1.0);
          vec4 world = modelMatrix * vec4(position, 1.0);
          vAt = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vAt;
        ${NOISE}
        void main() {
          float puddle = smoothstep(0.42, 0.66, soft(vAt.xz * vec2(0.28, 0.5)) * 0.7 + soft(vAt.xz * vec2(1.1, 1.7) + 9.0) * 0.3);
          float grain = soft(vAt.xz * 9.0) - 0.5;
          vec2 uv = vUv.xy / vUv.w + vec2(grain, grain * 0.6) * mix(0.012, 0.0015, puddle);
          float reach = mix(0.055, 0.006, puddle);
          vec3 seen = vec3(0.0);
          float total = 0.0;
          for (int i = -4; i <= 4; i++) {
            float weight = 1.0 - abs(float(i)) / 5.0;
            seen += min(texture2D(tDiffuse, uv + vec2(float(i) * reach * 0.06, float(i) * reach * 0.25)).rgb, vec3(3.0)) * weight;
            total += weight;
          }
          seen /= total;
          vec3 view = normalize(cameraPosition - vAt);
          float shine = 0.16 + 0.84 * pow(1.0 - clamp(view.y, 0.0, 1.0), 3.0);
          vec3 tar = color * (0.8 + 0.4 * soft(vAt.xz * 5.0));
          gl_FragColor = vec4(tar + seen * shine * mix(0.42, 0.95, puddle), 1.0);
        }`,
    },
    color: "#0c1230",
  });
  // The mirror image is a second drawing of the street. Every other frame is plenty for a wet road.
  const mirror = road.onBeforeRender;
  let turn = 0;
  road.onBeforeRender = (...args) => {
    if (turn++ % 2 === 0) mirror.apply(road, args);
  };
  road.rotation.x = -Math.PI / 2;
  return road;
}

/** God rays: light from the sun, streaked outwards and cut by whatever stands in front of it. */
export function sunRays(picture: THREE.Texture) {
  const rays = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector2() }, power: { value: 0 }, aspect: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec2 sun; uniform float power, aspect; varying vec2 vUv;
      ${NOISE}
      void main() {
        vec4 scene = texture2D(tDiffuse, vUv);
        float far = length((vUv - sun) * vec2(aspect, 1.0));
        float reach = (1.0 - smoothstep(0.1, 0.95, far)) * smoothstep(0.03, 0.13, far) * power;
        gl_FragColor = scene;
        if (reach < 0.002) return;
        // Only the stretch of the path beside the sun can add light, so only that part is sampled.
        float part = min(1.0, 0.13 / far);
        vec2 path = (vUv - sun) * part / 10.0;
        vec2 at = sun + path * hash(gl_FragCoord.xy * 0.37);
        float light = 0.0;
        for (int i = 0; i < 10; i++) {
          float near = 1.0 - smoothstep(0.06, 0.13, length((at - sun) * vec2(aspect, 1.0)));
          light += smoothstep(0.62, 1.05, dot(texture2D(tDiffuse, at).rgb, vec3(0.3, 0.6, 0.1))) * near;
          at += path;
        }
        gl_FragColor.rgb += vec3(1.0, 0.6, 0.32) * light / 10.0 * part * mix(0.45, 0.8, part) * reach * mix(0.3, 1.0, smoothstep(0.0, 0.35, dot(scene.rgb, vec3(0.3, 0.6, 0.1))));
      }`,
  });
  // Always starts from the finished drawing, not from the step before.
  rays.textureID = "";
  rays.uniforms.tDiffuse.value = picture;
  return rays;
}
