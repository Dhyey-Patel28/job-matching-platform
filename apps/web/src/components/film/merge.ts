import * as THREE from "three";

/*
 * Every separate object costs the processor time in every frame. Things that never move are joined
 * here into a few large ones, by the part of the street they stand in so the rest can be skipped.
 */

/** One material for everything plainly painted: colour and roughness travel with the shape instead. */
function painted() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float rough; varying float vRough;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRough = rough;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vRough;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = vRough;");
  };
  return material;
}

type Lot = { material: THREE.Material; paint: boolean; cast: boolean; from: { geometry: THREE.BufferGeometry; place: THREE.Matrix4; color: THREE.Color; rough: number }[] };

/** Joins meshes whose material is marked `userData.fixed`. Plainly painted ones (`userData.paint`) all share one material. */
export function mergeFixed(world: THREE.Scene, zone: (at: THREE.Vector3) => string) {
  world.updateMatrixWorld(true);
  const lots = new Map<string, Lot>();
  const gone: THREE.Mesh[] = [];
  const plain = painted();
  const at = new THREE.Vector3();
  world.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.children.length || Array.isArray(o.material)) return;
    const material: THREE.MeshStandardMaterial = o.material;
    const { paint, fixed } = material.userData;
    const copies = o instanceof THREE.InstancedMesh ? o.count : 0;
    // Long lists of copies are already a single object.
    if (!(paint || fixed) || copies > 90) return;
    for (let i = 0; i < (copies || 1); i++) {
      const place = o.matrixWorld.clone();
      if (o instanceof THREE.InstancedMesh) {
        const own = new THREE.Matrix4();
        o.getMatrixAt(i, own);
        place.multiply(own);
      }
      const key = [zone(at.setFromMatrixPosition(place)), paint ? "paint" : material.uuid, o.castShadow].join();
      let lot = lots.get(key);
      if (!lot) lots.set(key, (lot = { material: paint ? plain : material, paint: Boolean(paint), cast: o.castShadow, from: [] }));
      lot.from.push({ geometry: o.geometry, place, color: material.color, rough: material.roughness });
    }
    gone.push(o);
  });
  for (const mesh of gone) mesh.removeFromParent();
  for (const { material, paint, cast, from } of lots.values()) {
    const points = from.reduce((sum, { geometry }) => sum + geometry.attributes.position.count, 0);
    const corners = from.reduce((sum, { geometry }) => sum + geometry.index!.count, 0);
    const [position, normal] = [new Float32Array(points * 3), new Float32Array(points * 3)];
    const [uv, color, rough] = paint ? [null, new Float32Array(points * 3), new Float32Array(points)] : [new Float32Array(points * 2), null, null];
    const index = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
    const turn = new THREE.Matrix3();
    const v = new THREE.Vector3();
    let [point, corner] = [0, 0];
    for (const piece of from) {
      const { position: p, normal: n, uv: t } = piece.geometry.attributes;
      turn.getNormalMatrix(piece.place);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(piece.place).toArray(position, (point + i) * 3);
        v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray(normal, (point + i) * 3);
        if (uv) uv.set([t.getX(i), t.getY(i)], (point + i) * 2);
        if (color) piece.color.toArray(color, (point + i) * 3);
        if (rough) rough[point + i] = piece.rough;
      }
      const own = piece.geometry.index!;
      for (let i = 0; i < own.count; i++) index[corner++] = point + own.getX(i);
      point += p.count;
    }
    const joined = new THREE.BufferGeometry();
    joined.setIndex(new THREE.BufferAttribute(index, 1));
    for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", color, 3], ["rough", rough, 1]] as const) if (values) joined.setAttribute(name, new THREE.BufferAttribute(values, size));
    const mesh = new THREE.Mesh(joined, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    world.add(mesh);
  }
}
