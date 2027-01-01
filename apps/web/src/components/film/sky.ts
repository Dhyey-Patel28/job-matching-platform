import * as THREE from "three";
import { buildBirds, buildFlight, type Air } from "./flight";

/*
 * The evening sky above the street: sunset, clouds, birds, and someone on a roof flying a kite.
 * `scene` runs from 0 (high in the sky) to 6 (night over the town).
 */

type Tools = {
  world: THREE.Scene;
  random: () => number;
  pictures: HTMLImageElement[];
  smooth: (from: number, to: number, v: number) => number;
  paint: (width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) => THREE.CanvasTexture;
};

const ROOF = { x: 9.4, y: 16.6, z: 0.1 };
const INK = "#0d0d2a";

export function buildSky({ world, random, pictures, smooth, paint }: Tools) {
  const gradient = (stops: [number, string][]) => paint(8, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    for (const [at, color] of stops) g.addColorStop(at, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 512);
  });
  const backdrop = (stops: [number, string][], z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(520, 190), new THREE.MeshBasicMaterial({ map: gradient(stops), transparent: true, depthWrite: false }));
    mesh.position.set(0, 47, z);
    mesh.renderOrder = -10;
    world.add(mesh);
    return mesh.material;
  };
  // Dusk is always there; the sunset lies over it and fades as the sun goes down.
  const dusk = backdrop([[0, "#0a1230"], [0.3, "#111d4a"], [0.44, "#2b3a7c"], [0.53, "#6d5595"], [0.6, "#d06f73"], [0.655, "#ff9660"], [0.71, "#ffc27a"], [1, "#ffd08a"]], -112);
  const sunset = backdrop([[0, "#1a2563"], [0.2, "#2b3480"], [0.34, "#544796"], [0.45, "#955a96"], [0.54, "#dd7178"], [0.61, "#ff9160"], [0.67, "#ffbf70"], [1, "#ffd68c"]], -111);
  sunset.map!.needsUpdate = true;

  const stars = new Float32Array(260 * 3).map((_, i) => [random() * 280 - 140, 40 + random() * 90, -110][i % 3]);
  const starlight = new THREE.PointsMaterial({ color: "#dfe9ff", size: 1.7, sizeAttenuation: false, transparent: true, depthWrite: false });
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(stars, 3)), starlight);
  points.renderOrder = -9.5;
  world.add(points);
  // The moon comes up behind the town at the end.
  const moonlight = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#fff3dc").multiplyScalar(1.7),
    transparent: true, depthWrite: false,
    map: paint(512, 512, (c) => {
      const glow = c.createRadialGradient(256, 256, 60, 256, 256, 256);
      glow.addColorStop(0, "rgba(176,196,255,0.26)");
      glow.addColorStop(0.35, "rgba(140,164,246,0.09)");
      glow.addColorStop(1, "rgba(120,146,240,0)");
      c.fillStyle = glow;
      c.fillRect(0, 0, 512, 512);
      c.beginPath();
      c.arc(256, 256, 82, 0, 7);
      c.fillStyle = "#f6efdc";
      c.fill();
      c.clip();
      // Its seas, soft-edged.
      for (const [x, y, size, strength] of [[232, 226, 34, 0.3], [276, 214, 26, 0.24], [216, 266, 30, 0.26], [284, 262, 20, 0.2], [252, 300, 22, 0.16], [300, 236, 14, 0.2]]) {
        const sea = c.createRadialGradient(x, y, size * 0.2, x, y, size);
        sea.addColorStop(0, `rgba(150,146,164,${strength * 0.8})`);
        sea.addColorStop(1, "rgba(150,146,164,0)");
        c.fillStyle = sea;
        c.fillRect(0, 0, 512, 512);
      }
    }),
  });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), moonlight);
  moon.renderOrder = -9.3;
  world.add(moon);

  const plane = new THREE.PlaneGeometry(1, 1);
  const glow = paint(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,214,150,.95)");
    g.addColorStop(0.18, "rgba(255,160,96,.5)");
    g.addColorStop(0.5, "rgba(255,120,96,.14)");
    g.addColorStop(1, "rgba(255,110,96,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  const sun = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd9a0").multiplyScalar(1.35), transparent: true, depthWrite: false }));
  const halo = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(92);
  halo.renderOrder = -9;
  disc.renderOrder = -8;
  sun.add(halo, disc);
  world.add(sun);

  // Clouds, lit from underneath by the low sun.
  const kinds = pictures.map((picture) => {
    const map = new THREE.Texture(picture);
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    return map;
  });
  const clouds = ([
    // x, y, z, width, height, texture, opacity
    [-52, 41, -96, 92, 17, 0, 0.8], [58, 47, -98, 104, 15, 1, 0.75], [6, 33, -94, 120, 10, 1, 0.7],
    [-84, 74, -80, 96, 22, 1, 0.5], [70, 84, -76, 88, 20, 0, 0.45],
    [-40, 39, -40, 46, 9, 0, 0.75], [47, 41, -34, 42, 8, 1, 0.7],
  ] as const).map(([x, y, z, w, h, kind, opacity], i) => {
    const material = new THREE.MeshBasicMaterial({ map: kinds[kind], transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(plane, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(i % 2 ? -w : w, h, 1);
    material.side = THREE.DoubleSide;
    mesh.renderOrder = i - 7;
    world.add(mesh);
    return { mesh, material, x, opacity, speed: 0.12 + i * 0.03 };
  });

  // The upper sky is always a little darker, behind everything that flies, so the words stay easy to read.
  const shade = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false,
    map: paint(4, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, `rgba(26,22,84,${(0.62 * (1 - smooth(0.36, 0.86, i / 16))).toFixed(3)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, 4, 256);
    }),
  }));
  shade.renderOrder = -0.5;
  world.add(shade);

  const birdAir: Air = { x: 0, y: 44, z: -17, w: 34, h: 9, d: 10 };
  const birds = buildBirds(random, birdAir, INK);
  world.add(birds.mesh);

  // The person on the roof, seen against the light. 256 pixels to a metre.
  const outline = paint(384, 512, (c) => {
    c.strokeStyle = c.fillStyle = INK;
    c.lineCap = c.lineJoin = "round";
    const limb = (width: number, ...at: [number, number][]) => {
      c.lineWidth = width;
      c.beginPath();
      at.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    };
    // Back leg, front leg, shoes.
    limb(38, [150, 300], [130, 392]);
    limb(27, [130, 392], [102, 488]);
    limb(38, [160, 300], [192, 388]);
    limb(27, [192, 388], [198, 490]);
    limb(18, [98, 500], [126, 502]);
    limb(18, [194, 500], [226, 502]);
    // Coat, caught by the wind behind.
    c.beginPath();
    c.moveTo(118, 178);
    c.bezierCurveTo(106, 230, 104, 280, 78, 336);
    c.bezierCurveTo(118, 330, 150, 340, 188, 322);
    c.bezierCurveTo(184, 270, 182, 220, 170, 176);
    c.bezierCurveTo(156, 158, 132, 160, 118, 178);
    c.fill();
    limb(24, [140, 172], [138, 146]);
    // Head tipped back to watch the kite, with short hair.
    c.beginPath();
    c.ellipse(140, 112, 27, 33, 0.28, 0, 7);
    c.ellipse(128, 104, 29, 31, 0.5, 0, 7);
    c.fill();
    limb(9, [164, 108], [170, 112]);
    // Scarf.
    c.beginPath();
    c.moveTo(152, 152);
    c.bezierCurveTo(110, 146, 82, 176, 34, 158);
    c.bezierCurveTo(62, 188, 100, 188, 146, 172);
    c.fill();
    // One hand up on the line, the other on the reel.
    limb(27, [152, 192], [206, 206]);
    limb(20, [206, 206], [248, 150]);
    limb(26, [150, 200], [186, 246]);
    limb(20, [186, 246], [232, 222]);
    limb(26, [234, 214], [238, 232]);
  });
  const figure = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: outline, transparent: true, alphaTest: 0.05 }));
  figure.scale.set(1.5, 2, 1);
  // Turns from the feet, so they lean as the kite pulls.
  figure.position.set(0, 0.97, 0);
  const stance = new THREE.Group();
  stance.position.set(ROOF.x, ROOF.y, ROOF.z);
  stance.add(figure);
  world.add(stance);
  const hand = new THREE.Vector3();

  // The kite: four panels of thin cloth with the sunset coming through.
  const kite = new THREE.Group();
  const cloth: THREE.MeshBasicMaterial[] = [];
  const corners: [number, number][] = [[0, 1.75], [1.35, 0.45], [0, -2.1], [-1.35, 0.45]];
  ["#ff7a52", "#ffd9a0", "#e4533f", "#ffb35c"].forEach((color, i) => {
    const [a, b] = [corners[i], corners[(i + 1) % 4]];
    const shape = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0.45, 0.22, ...a, 0, ...b, 0], 3));
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true });
    cloth.push(material);
    kite.add(new THREE.Mesh(shape, material));
  });
  const ink = new THREE.LineBasicMaterial({ color: "#2a1f45", transparent: true });
  kite.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 1.75, 0.02, 0, -2.1, 0.02, -1.35, 0.45, 0.02, 1.35, 0.45, 0.02], 3)), ink));
  world.add(kite);
  const thread = (count: number) => {
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3)), ink);
    line.frustumCulled = false;
    world.add(line);
    return line.geometry.attributes.position as THREE.BufferAttribute;
  };
  const string = thread(40);
  const tail = thread(22);
  const bow = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.34, 0.17, 0, 0.34, -0.17, 0, 0, 0, 0, -0.34, 0.17, 0, -0.34, -0.17, 0], 3));
  const ribbon = new THREE.MeshBasicMaterial({ color: "#ff8a5e", side: THREE.DoubleSide, transparent: true });
  const bows = new THREE.InstancedMesh(bow, ribbon, 6);
  bows.frustumCulled = false;
  world.add(bows);

  const kiteAir: Air = { x: 23, y: 47, z: -1, w: 5, h: 4.5, d: 0.5 };
  const flight = buildFlight(random, kiteAir);
  const hook = new THREE.Vector3();
  const place = new THREE.Object3D();
  const end = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const sunset2d = new THREE.Vector3();
  const seen = { at: new THREE.Vector2(), power: 0 };
  let clock = 0;
  let phoneKite = false;
  const hang = () => {
    const { at, going, roll, gust } = flight.state;
    kite.position.copy(at);
    kite.rotation.set(-0.25 + gust * 0.3 + going.y * 0.05, -0.25 - going.x * 0.07, roll);
    kite.updateMatrixWorld();
    hook.set(0, -2.1, 0).applyMatrix4(kite.matrixWorld);
  };
  const fly = (dt: number) => {
    hang();
    flight.step(dt, kiteAir, hook);
  };
  for (let i = 0; i < 240; i++) fly(1 / 60);
  const evening = new THREE.Color();
  const nightfall = new THREE.Color("#6878b8");
  const white = new THREE.Color("#ffffff");

  return {
    draw(scene: number, time: number, phone: boolean, camera: THREE.PerspectiveCamera) {
      const dt = Math.min(0.05, Math.max(0, time - clock));
      clock = time;
      // Fills the picture just in front of the sky, wherever the camera looks.
      const depth = camera.position.z + 104;
      const tall = 2 * depth * Math.tan((camera.fov * Math.PI) / 360);
      shade.quaternion.copy(camera.quaternion);
      shade.position.copy(camera.position).addScaledVector(camera.getWorldDirection(forward), depth);
      shade.scale.set(tall * camera.aspect * 1.02, tall * 1.02, 1);

      const down = smooth(0, 2.4, scene);
      const late = smooth(5.05, 5.9, scene);
      const up = smooth(5.2, 6, scene);
      moonlight.opacity = up;
      moon.visible = up > 0;
      const spot = phone ? [0.5, -0.42 + 0.42 * up] : [0.68, -0.25 + 0.72 * up];
      moon.quaternion.copy(shade.quaternion);
      moon.position.set(spot[0] * camera.aspect * tall / 2, spot[1] * tall / 2, 0).applyQuaternion(camera.quaternion).add(shade.position);
      moon.scale.setScalar(tall * (phone ? 0.25 : 0.34));
      sunset.opacity = 1 - smooth(0.5, 2.6, scene);
      dusk.color.copy(evening.lerpColors(white, nightfall, late));
      starlight.opacity = 0.5 * smooth(1.4, 2.4, scene) + 0.45 * late;
      sun.position.set(phone ? 12 : 34, 31 - 27 * down, -108);
      sunset2d.copy(sun.position).project(camera);
      seen.at.set(sunset2d.x * 0.5 + 0.5, sunset2d.y * 0.5 + 0.5);
      seen.power = (phone ? 0.4 : 0.62) * (1 - smooth(1.5, 2.5, scene));
      halo.material.opacity = 0.8 * (1 - smooth(1.6, 2.8, scene));
      disc.material.color.set("#ffd9a0").multiplyScalar(phone ? 1.02 : 1.35);
      disc.material.opacity = 1 - smooth(2, 2.8, scene);
      for (const c of clouds) {
        c.mesh.position.x = c.x + time * c.speed;
        c.material.opacity = c.opacity * (1 - 0.5 * smooth(1.2, 2.5, scene)) * (1 - 0.65 * late);
        c.material.color.lerpColors(white, nightfall, 0.55 * smooth(1.2, 2.6, scene) + 0.45 * late);
      }

      // The birds and the kite drift down with the camera, but never below the roofs.
      const lower = smooth(0.2, 1.1, scene);
      birdAir.x = (phone ? 9 : 1) + 3 * lower;
      birdAir.y = (phone ? 40 : 43) - (phone ? 11 : 14.5) * lower;
      birdAir.w = phone ? 15 : 34 - 12 * lower;
      birdAir.h = 9 - 6 * lower;
      birds.material.opacity = 1 - smooth(1.9, 2.6, scene);
      birds.mesh.visible = birds.material.opacity > 0;
      if (birds.mesh.visible) {
        if (dt) birds.step(dt, birdAir);
        birds.pose();
      }

      // By the time the lights are on, the kite has been packed away.
      const out = 1 - smooth(3.7, 4.3, scene);
      stance.visible = kite.visible = bows.visible = out > 0;
      figure.material.opacity = ink.opacity = ribbon.opacity = out;
      for (const m of cloth) m.opacity = out;
      if (!out) return seen;
      Object.assign(kiteAir, phone ? { x: 4, y: 38 - 15 * smooth(1.05, 1.6, scene), w: 3.5, h: 3 } : { x: 23 + 5 * lower, y: 47, w: 5, h: 4.5 });
      if (phone !== phoneKite) {
        // The picture changed shape: bring the kite into view and let it settle.
        phoneKite = phone;
        const moved = end.set(kiteAir.x, kiteAir.y, kiteAir.z).sub(flight.at);
        flight.at.add(moved);
        for (const p of flight.tail) {
          p.at.add(moved);
          p.was.add(moved);
        }
        for (let i = 0; i < 120; i++) fly(1 / 60);
      }
      for (let left = dt; left > 0; left -= 1 / 60) fly(Math.min(left, 1 / 60));
      hang();
      const { gust } = flight.state;
      stance.rotation.z = 0.03 + (0.5 - gust) * 0.07 - flight.going.x * 0.006;
      stance.updateMatrixWorld();
      hand.set(248 / 256 - 0.75, (512 - 150) / 256 - 0.03, 0).applyMatrix4(stance.matrixWorld);
      end.set(0, 0.35, 0.25).applyMatrix4(kite.matrixWorld);
      for (let i = 0; i < string.count; i++) {
        const t = i / (string.count - 1);
        // A long line hangs in a curve that tightens in a gust.
        const sag = Math.sin(Math.PI * t) * (3 - 1.7 * gust);
        string.setXYZ(i, hand.x + (end.x - hand.x) * t + sag * 0.7, hand.y + (end.y - hand.y) * t - sag, hand.z + (end.z - hand.z) * t);
      }
      string.needsUpdate = true;
      flight.tail.forEach(({ at }, i) => {
        tail.setXYZ(i, at.x, at.y, at.z);
        if (i % 3 !== 2 || i > 18) return;
        const next = flight.tail[i + 1].at;
        place.position.copy(at);
        place.rotation.set(0, 0, Math.atan2(next.y - at.y, next.x - at.x) + Math.PI / 2);
        place.scale.setScalar(1);
        place.updateMatrix();
        bows.setMatrixAt((i - 2) / 3, place.matrix);
      });
      tail.needsUpdate = true;
      bows.instanceMatrix.needsUpdate = true;
      return seen;
    },
  };
}
