import * as THREE from 'three';
import { quadGeometry } from '../models/kit';
import { treeQuads, buildingQuads, domeQuads, realTree } from '../models/objects';
import { wireMaterial } from '../render/wire';
import { LOOK, realMaterial } from '../render/real';
import { createRng } from '../core/rng';
import { MISSION } from '../data/mission';
import { PALETTE } from '../data/palette';
import type { Building } from '../combat/entities';
import type { Heightfield } from './heightfield';

/** درخت‌ها و ساختمان‌ها با InstancedMesh، دسته‌بندی‌شده در خانه‌های ۳ کیلومتری تا دورها رسم نشوند */
export class Scenery {
  group = new THREE.Group(); private cells: { mesh: THREE.InstancedMesh; x: number; z: number; max: number; min?: number }[] = []; private town: { mesh: THREE.InstancedMesh; map: Map<number, number> }[] = []; private geos: THREE.BufferGeometry[] = [];
  constructor(hf: Heightfield, buildings: Building[], trees: number) {
    const r = createRng(MISSION.seed + 3), buckets = new Map<string, THREE.Matrix4[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), p = new THREE.Vector3(), V = MISSION.terrain.valley;
    for (let i = 0, n = 0; n < trees && i < trees * 6; i++) {
      const k = r() * (V.length - 1), a = Math.floor(k), t = k - a, off = (r() + r() + r() - 1.5) * 2400; const x = V[a][0] + (V[a + 1][0] - V[a][0]) * t + off, z = V[a][1] + (V[a + 1][1] - V[a][1]) * t + r.range(-700, 700);
      if (hf.noise(x / 420, z / 420) < 0.02 || Math.hypot(x - MISSION.site.x, z - MISSION.site.z) < 620) continue; const h = hf.height(x, z); if (h < 6 || h > 1150) continue; const sl = Math.abs(hf.height(x + 8, z) - h) + Math.abs(hf.height(x, z + 8) - h); if (sl > 11) continue;
      const S = r.range(1.6, 3.6); m.compose(p.set(x, h - 0.5, z), q.setFromAxisAngle(up, r() * 6.28), s.set(S, S * r.range(0.9, 1.5), S)); const key = Math.floor(x / 3000) + ',' + Math.floor(z / 3000); (buckets.get(key) ?? buckets.set(key, []).get(key)!).push(m.clone()); n++;
    }
    if (LOOK.real) { this.plant(hf, buckets, trees); buckets.clear(); }
    const tg = quadGeometry(treeQuads()), tm = wireMaterial('#3fae7c', { gain: 0.62, heat: 0.16 }); this.geos.push(tg);
    for (const [k, l] of buckets) { const [x, z] = k.split(',').map(e => Number(e) * 3000 + 1500), mesh = new THREE.InstancedMesh(tg, tm, l.length); l.forEach((e, i) => mesh.setMatrixAt(i, e)); mesh.computeBoundingSphere(); this.group.add(mesh); this.cells.push({ mesh, x, z, max: 9000 }); }
    for (const kind of [0, 1]) {
      const l = buildings.filter(b => b.kind === kind); if (!l.length) continue; const g = quadGeometry(kind ? domeQuads() : buildingQuads()), mesh = new THREE.InstancedMesh(g, LOOK.real ? realMaterial('house', '#fff', { emit: kind, heat: 0.4 }) : wireMaterial(PALETTE.city, { gain: 0.95, heat: 0.4 }), l.length), map = new Map<number, number>(); this.geos.push(g);
      l.forEach((b, i) => { m.compose(p.set(b.x, b.y, b.z), q.setFromAxisAngle(up, -b.rot), s.set(b.w, b.h, b.d)); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new THREE.Color().setHSL(0, 0, r.range(0.55, 1))); map.set(b.id, i); }); mesh.computeBoundingSphere(); this.group.add(mesh); this.town.push({ mesh, map });
    }
  }
  /** پوشش گیاهی واقعی: بلوط و سرو در کف دره، و بوته روی دامنه‌های شیب‌دار */
  private plant(hf: Heightfield, spots: Map<string, THREE.Matrix4[]>, trees: number) {
    const mat = realMaterial('tree', '#fff', { heat: 0.16 }), oak = realTree(0, trees > 20000 ? 3 : 2), cyp = realTree(1, 2), bush = realTree(2, 2), oakF = realTree(0, 2, true), cypF = realTree(1, 2, true); this.geos.push(oak, cyp, bush, oakF, cypF);
    const put = (g: THREE.BufferGeometry, l: THREE.Matrix4[], k: string, size: number, max: number, min = 0) => { if (!l.length) return; const [x, z] = k.split(',').map(e => Number(e) * size + size / 2), mesh = new THREE.InstancedMesh(g, mat, l.length); l.forEach((e, i) => mesh.setMatrixAt(i, e)); mesh.computeBoundingSphere(); this.group.add(mesh); this.cells.push({ mesh, x, z, max, min }); };
    for (const [k, l] of spots) { const o = l.filter((_, i) => i % 5 !== 0), c = l.filter((_, i) => i % 5 === 0); put(oak, o, k, 3000, 3300); put(oakF, o, k, 3000, 7500, 3300); put(cyp, c, k, 3000, 3300); put(cypF, c, k, 3000, 7500, 3300); }
    const r = createRng(MISSION.seed + 9), V = MISSION.terrain.valley, B = new Map<string, THREE.Matrix4[]>(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), p = new THREE.Vector3(), want = Math.round(trees * 1.3);
    for (let i = 0, n = 0; n < want && i < want * 5; i++) {
      const k = r() * (V.length - 1), a = Math.floor(k), t = k - a, x = V[a][0] + (V[a + 1][0] - V[a][0]) * t + (r() + r() - 1) * 2300, z = V[a][1] + (V[a + 1][1] - V[a][1]) * t + r.range(-500, 500); if (Math.hypot(x - MISSION.site.x, z - MISSION.site.z) < 560) continue;
      const h = hf.height(x, z); if (h < 5 || h > 1250) continue; const sl = Math.abs(hf.height(x + 8, z) - h) + Math.abs(hf.height(x, z + 8) - h); if (sl > 15 || hf.noise(x / 150 + 7, z / 150) < -0.12 + sl * 0.012) continue;
      const S = r.range(0.7, 1.9); const key = Math.floor(x / 1500) + ',' + Math.floor(z / 1500); (B.get(key) ?? B.set(key, []).get(key)!).push(new THREE.Matrix4().compose(p.set(x, h - 0.25, z), q.setFromAxisAngle(up, r() * 6.28), s.set(S * r.range(0.9, 1.4), S * r.range(0.7, 1.15), S * r.range(0.9, 1.4)))); n++;
    }
    for (const [k, l] of B) put(bush, l, k, 1500, 4200);
  }
  collapse(b: Building) { for (const t of this.town) { const i = t.map.get(b.id); if (i === undefined) continue; const m = new THREE.Matrix4(); t.mesh.getMatrixAt(i, m); m.scale(new THREE.Vector3(1.1, 0.18, 1.1)); t.mesh.setMatrixAt(i, m); t.mesh.instanceMatrix.needsUpdate = true; } }
  update(cam: THREE.Vector3, origin: THREE.Vector3) { this.group.position.copy(origin).negate(); for (const c of this.cells) { const d = Math.hypot(cam.x - c.x, cam.z - c.z); c.mesh.visible = d < c.max && d >= (c.min ?? 0); } }
  dispose() { this.geos.forEach(g => g.dispose()); this.group.removeFromParent(); }
}
