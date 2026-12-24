import * as THREE from 'three';
import { quadGeometry } from '../models/kit';
import { treeQuads, buildingQuads, domeQuads } from '../models/objects';
import { wireMaterial } from '../render/wire';
import { createRng } from '../core/rng';
import { MISSION } from '../data/mission';
import { PALETTE } from '../data/palette';
import type { Building } from '../combat/entities';
import type { Heightfield } from './heightfield';

/** درخت‌ها و ساختمان‌ها با InstancedMesh، دسته‌بندی‌شده در خانه‌های ۳ کیلومتری تا دورها رسم نشوند */
export class Scenery {
  group = new THREE.Group(); private cells: { mesh: THREE.InstancedMesh; x: number; z: number; max: number }[] = []; private town: { mesh: THREE.InstancedMesh; map: Map<number, number> }[] = []; private geos: THREE.BufferGeometry[] = [];
  constructor(hf: Heightfield, buildings: Building[], trees: number) {
    const r = createRng(MISSION.seed + 3), buckets = new Map<string, THREE.Matrix4[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), p = new THREE.Vector3(), V = MISSION.terrain.valley;
    for (let i = 0, n = 0; n < trees && i < trees * 6; i++) {
      const k = r() * (V.length - 1), a = Math.floor(k), t = k - a, off = (r() + r() + r() - 1.5) * 2400; const x = V[a][0] + (V[a + 1][0] - V[a][0]) * t + off, z = V[a][1] + (V[a + 1][1] - V[a][1]) * t + r.range(-700, 700);
      if (hf.noise(x / 420, z / 420) < 0.02 || Math.hypot(x - MISSION.site.x, z - MISSION.site.z) < 620) continue; const h = hf.height(x, z); if (h < 6 || h > 1150) continue; const sl = Math.abs(hf.height(x + 8, z) - h) + Math.abs(hf.height(x, z + 8) - h); if (sl > 11) continue;
      const S = r.range(1.6, 3.6); m.compose(p.set(x, h - 0.5, z), q.setFromAxisAngle(up, r() * 6.28), s.set(S, S * r.range(0.9, 1.5), S)); const key = Math.floor(x / 3000) + ',' + Math.floor(z / 3000); (buckets.get(key) ?? buckets.set(key, []).get(key)!).push(m.clone()); n++;
    }
    const tg = quadGeometry(treeQuads()), tm = wireMaterial('#3fae7c', { gain: 0.62, heat: 0.16 }); this.geos.push(tg);
    for (const [k, l] of buckets) { const [x, z] = k.split(',').map(e => Number(e) * 3000 + 1500), mesh = new THREE.InstancedMesh(tg, tm, l.length); l.forEach((e, i) => mesh.setMatrixAt(i, e)); mesh.computeBoundingSphere(); this.group.add(mesh); this.cells.push({ mesh, x, z, max: 9000 }); }
    for (const kind of [0, 1]) {
      const l = buildings.filter(b => b.kind === kind); if (!l.length) continue; const g = quadGeometry(kind ? domeQuads() : buildingQuads()), mesh = new THREE.InstancedMesh(g, wireMaterial(PALETTE.city, { gain: 0.95, heat: 0.4 }), l.length), map = new Map<number, number>(); this.geos.push(g);
      l.forEach((b, i) => { m.compose(p.set(b.x, b.y, b.z), q.setFromAxisAngle(up, -b.rot), s.set(b.w, b.h, b.d)); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new THREE.Color().setHSL(0, 0, r.range(0.55, 1))); map.set(b.id, i); }); mesh.computeBoundingSphere(); this.group.add(mesh); this.town.push({ mesh, map });
    }
  }
  collapse(b: Building) { for (const t of this.town) { const i = t.map.get(b.id); if (i === undefined) continue; const m = new THREE.Matrix4(); t.mesh.getMatrixAt(i, m); m.scale(new THREE.Vector3(1.1, 0.18, 1.1)); t.mesh.setMatrixAt(i, m); t.mesh.instanceMatrix.needsUpdate = true; } }
  update(cam: THREE.Vector3, origin: THREE.Vector3) { this.group.position.copy(origin).negate(); for (const c of this.cells) c.mesh.visible = Math.hypot(cam.x - c.x, cam.z - c.z) < c.max; }
  dispose() { this.geos.forEach(g => g.dispose()); this.group.removeFromParent(); }
}
