import * as THREE from 'three';
import { quadGeometry, box, tube, patch, cubeSphere, move, type Quad, type P3 } from '../models/kit';
import { treeQuads, bridgeQuads } from '../models/objects';
import { wireMaterial } from '../render/wire';
import { LOOK, realMaterial } from '../render/real';
import { createRng } from '../core/rng';
import { MISSION } from '../data/mission';
import { PALETTE } from '../data/palette';
import type { Quality } from '../data/quality';
import type { Building } from '../combat/entities';
import type { Heightfield } from './heightfield';
import { Flora } from './flora';

// جنس هر سطح ساختمان (aM): ۰ دیوار، ۱ بام، ۲ شیشه، ۳ بتن و نرده، ۴ فلز، ۵ سفال، ۶ گنبد
type Mat = [number, Quad[]];
function mesh(parts: Mat[]) { const g = quadGeometry(parts.flatMap(p => p[1])), a = new Float32Array(g.getAttribute('position').count); let o = 0; for (const [m, q] of parts) { a.fill(m, o, o += q.length * 6); } g.setAttribute('aM', new THREE.BufferAttribute(a, 1)); return g; }
const scale = (q: Quad[], w: number, h: number, d: number): Quad[] => q.map(f => f.map(p => [p[0] / w, p[1] / h, p[2] / d] as P3) as Quad), sc = (l: Mat[], w: number, h: number, d: number): Mat[] => l.map(([m, q]) => [m, scale(q, w, h, d)]);
/** چهار دیوار و یک بام جدا */
const block = (x: number, z: number, w: number, d: number, y0: number, y1: number, wall = 0, nx = 3, ny = 4): Mat[] => { const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2; return [[wall, [...patch([a, y0, e], [b, y0, e], [b, y1, e], [a, y1, e], nx, ny), ...patch([b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c], nx, ny), ...patch([b, y0, e], [b, y0, c], [b, y1, c], [b, y1, e], nx, ny), ...patch([a, y0, c], [a, y0, e], [a, y1, e], [a, y1, c], nx, ny)]], [1, patch([a, y1, c], [b, y1, c], [b, y1, e], [a, y1, e], 2, 2)]]; };
/** فرم اصلی هر نوع ساختمان؛ همیشه و از هر فاصله کشیده می‌شود */
const BASE: (() => Mat[])[] = [
  () => block(0, 0, 1, 1, 0, 1),
  () => [...block(0, 0, 1, 1, 0, 0.5), [6, cubeSphere(0.36, 6, 1.15).filter(q => q.some(p => p[1] > 0)).map(q => q.map(p => [p[0], p[1] + 0.5, p[2]] as P3) as Quad)], [3, [...tube([0.46, 0, 0.46], [0.46, 1.6, 0.46], 0.05, 0.035, 8, 5), ...tube([-0.46, 0, 0.46], [-0.46, 1.6, 0.46], 0.05, 0.035, 8, 5), ...tube([0.46, 1.6, 0.46], [0.46, 1.75, 0.46], 0.05, 0.005, 8), ...tube([-0.46, 1.6, 0.46], [-0.46, 1.75, 0.46], 0.05, 0.005, 8)]]],
  () => [...block(0, 0, 1, 1, 0, 0.1, 0, 4, 1), ...block(0, 0, 0.84, 0.84, 0.1, 0.8, 2, 4, 9), ...block(0.03, -0.03, 0.6, 0.62, 0.8, 0.965, 2, 3, 2), [4, tube([0.05, 0.965, 0], [0.05, 1.12, 0], 0.012, 0.004, 5, 2)]],
  () => { const a = 0.5, r = 0.56, y = 0.6; return [[0, [...patch([-a, 0, a], [a, 0, a], [a, y, a], [-a, y, a], 2, 1), ...patch([a, 0, -a], [-a, 0, -a], [-a, y, -a], [a, y, -a], 2, 1), ...patch([a, 0, a], [a, 0, -a], [a, y, -a], [a, y, a], 2, 1), ...patch([-a, 0, -a], [-a, 0, a], [-a, y, a], [-a, y, -a], 2, 1), [[a, y, a], [a, y, -a], [a, 0.98, 0], [a, 0.98, 0]], [[-a, y, -a], [-a, y, a], [-a, 0.98, 0], [-a, 0.98, 0]]]], [5, [...patch([-r, y - 0.05, r], [r, y - 0.05, r], [r, 1, 0], [-r, 1, 0], 4, 3), ...patch([r, y - 0.05, -r], [-r, y - 0.05, -r], [-r, 1, 0], [r, 1, 0], 4, 3)]]]; },
  () => [...block(0, -0.2, 1, 0.6, 0, 1, 0, 5, 5), ...block(-0.28, 0.3, 0.44, 0.4, 0, 0.86, 0, 2, 4)],
];
const roofKit = (w: number, h: number, d: number, seed: number): Mat[] => { const r = createRng(seed), m: Quad[] = [], c: Quad[] = [], t: Quad[] = []; for (const [x, z, a, b] of [[0, d / 2 - 0.15, w, 0.3], [0, -d / 2 + 0.15, w, 0.3], [w / 2 - 0.15, 0, 0.3, d], [-w / 2 + 0.15, 0, 0.3, d]]) t.push(...box(x, h + 0.45, z, a, 0.9, b)); c.push(...box(w * 0.18, h + 1.4, -d * 0.15, 4.2, 2.8, 3.4)); for (let i = 0; i < 3; i++) { const x = -w * 0.3 + i * 2.3, z = d * 0.22; m.push(...tube([x, h + 0.7, z], [x, h + 2.4, z], 0.9, 0.9, 12), ...tube([x, h + 2.4, z], [x, h + 2.65, z], 0.9, 0.1, 12)); } for (let i = 0; i < 5; i++) m.push(...box(r.range(-w * 0.38, w * 0.38), h + 0.6, r.range(-d * 0.38, d * 0.02), 1.5, 1.1, 1.1)); m.push(...tube([w * 0.36, h, d * 0.3], [w * 0.36, h + 5, d * 0.3], 0.07, 0.03, 5)); return [[3, t], [0, c], [4, m]]; };
const balcony = (x: number, y: number, z: number, w: number, side: number): Mat[] => { const o: Quad[] = [], g: Quad[] = []; o.push(...box(x, y, z + side * 0.65, w, 0.18, 1.3), ...box(x, y + 1.05, z + side * 1.27, w, 0.08, 0.08)); for (let i = 0; i <= 7; i++) g.push(...box(x - w / 2 + i / 7 * w, y + 0.55, z + side * 1.27, 0.05, 1.0, 0.05)); return [[3, o], [4, g]]; };
/** جزئیاتی که فقط نزدیک دیده می‌شوند: بالکن و نرده، منبع آب، کولر، لبهٔ بام، قاب پنجره */
const DETAIL: (() => Mat[])[] = [
  () => { const w = 30, h = 20, d = 28, l: Mat[] = roofKit(w, h, d, 4); for (let f = 1; f < 6; f++) for (const x of [-9, 0, 9]) for (const s of [-1, 1]) l.push(...balcony(x, f * 3.3, s * d / 2, 4.6, s)); for (const x of [-10, -3.4, 3.4, 10]) l.push([3, box(x, 3.1, d / 2 + 0.8, 5.4, 0.14, 1.8, 2)]); const ac: Quad[] = []; for (let i = 0; i < 9; i++) ac.push(...box(w / 2 + 0.3, 2.2 + (i % 5) * 3.3, -11 + i * 2.7, 0.55, 0.7, 0.9)); l.push([4, ac]); return sc(l, w, h, d); },
  () => { const l: Quad[] = []; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -0.4 + i * 0.2; l.push(...box(x, 0.25, s * 0.51, 0.02, 0.5, 0.03), ...box(x, 0.5, s * 0.51, 0.2, 0.02, 0.04)); } return [[3, l]]; },
  () => { const w = 34, h = 95, d = 34, a = w * 0.42, f: Quad[] = [], m: Quad[] = []; for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { const t = -a + i / 6 * a * 2; f.push(...box(t, h * 0.45, s * (a + 0.2), 0.35, h * 0.7, 0.6), ...box(s * (a + 0.2), h * 0.45, t, 0.6, h * 0.7, 0.35)); } for (let y = 0.1; y < 0.8; y += 0.1) f.push(...box(0, h * y, 0, w * 0.86, 0.5, d * 0.86)); m.push(...box(-3, h * 0.965 + 1.3, 3, 6, 2.6, 5, 3, 1, 3), ...box(5, h * 0.965 + 0.8, -4, 3, 1.6, 3), ...tube([-10, h * 0.8, -10], [-10, h * 0.8 + 2.4, -10], 1.6, 1.6, 14), ...tube([10.5, h * 0.8, 9], [10.5, h * 0.8 + 2, 9], 1.3, 1.3, 14)); f.push(...box(0, 5.2, d / 2 + 1.6, 14, 0.4, 3.4, 4), ...box(0, h * 0.8 + 0.5, a, a * 2, 1, 0.3), ...box(0, h * 0.8 + 0.5, -a, a * 2, 1, 0.3), ...box(a, h * 0.8 + 0.5, 0, 0.3, 1, a * 2), ...box(-a, h * 0.8 + 0.5, 0, 0.3, 1, a * 2)); return sc([[3, f], [4, m]], w, h, d); },
  () => { const w = 16, h = 10, d = 13, t: Quad[] = [], m: Quad[] = []; t.push(...box(4, 8.9, 2.2, 1.1, 3.4, 1.1), ...box(4, 10.6, 2.2, 1.4, 0.25, 1.4), ...box(-3, 2.9, d / 2 + 1.3, 5.4, 0.2, 2.7, 2), ...box(-5.4, 1.4, d / 2 + 2.4, 0.22, 2.9, 0.22), ...box(-0.6, 1.4, d / 2 + 2.4, 0.22, 2.9, 0.22), ...box(-3, 0.15, d / 2 + 1.3, 6, 0.3, 3)); for (const s of [-1, 1]) for (const x of [-5, 5]) t.push(...box(x, 3.9, s * (d / 2 + 0.06), 2.2, 0.14, 0.2), ...box(x, 2.1, s * (d / 2 + 0.1), 2.3, 0.16, 0.3)); for (const [x, z, a, b] of [[0, 12, 26, 0.1], [0, -11, 26, 0.1], [13, 0.5, 0.1, 23], [-13, 0.5, 0.1, 23]]) t.push(...box(x, 0.8, z, a, 1.3, b, 3)); m.push(...box(6.8, 1.0, 9.2, 1.9, 0.9, 4.2, 2, 1, 3), ...box(6.8, 1.65, 9.4, 1.7, 0.6, 2.2, 2, 1, 2, 0.85)); return sc([[3, t], [4, m]], w, h, d); },
  () => { const w = 40, h = 26, d = 25, l: Mat[] = roofKit(w, h, d * 0.6, 9).map(([m, q]) => [m, move(q, 0, 0, -d * 0.2)]); for (let f = 1; f < 8; f++) { for (const x of [-15, -7.5, 0, 7.5, 15]) l.push(...balcony(x, f * 3.25, -d / 2, 4.8, -1)); for (const x of [4, 9, 14.5]) l.push(...balcony(x, f * 3.25, d * 0.1, 3.8, 1)); if (f < 7) l.push(...balcony(-11.2, f * 3.25, d / 2, 6, 1)); } return sc(l, w, h, d); },
];
const PLASTER = ['#e6dcc6', '#d8cbb0', '#cfc6b8', '#e9e6de', '#c9a98a', '#b9b3a6', '#dcc6a4', '#a9583f', '#c4bfb4', '#e2d2b4'], GLASS = ['#5f8794', '#3f6470', '#7d99a0', '#4a5f78', '#86775c'];

/** شهر و گیاه. ساختمان‌ها همیشه فرم اصلی را دارند و جزئیات فقط دور دوربین ساخته می‌شود. */
export class Scenery {
  group = new THREE.Group(); flora: Flora | null = null; private cells: { mesh: THREE.InstancedMesh; x: number; z: number; max: number }[] = []; private town: { mesh: THREE.InstancedMesh; map: Map<number, number>; near: THREE.InstancedMesh; list: Building[]; tint: Map<Building, THREE.Color> }[] = []; private geos: THREE.BufferGeometry[] = []; private last = new THREE.Vector3(1e9, 0, 0);
  constructor(renderer: THREE.WebGLRenderer, hf: Heightfield, buildings: Building[], private q: Quality) {
    const r = createRng(MISSION.seed + 3), m = new THREE.Matrix4(), extra = this.fill(hf, buildings); if (LOOK.real) { this.flora = new Flora(renderer, MISSION.terrain, q.treeNear, q.treeFar, q.detail, q.treeKeep); this.group.add(this.flora.group); } else this.wireTrees(hf, q.trees);
    const mat = LOOK.real ? realMaterial('house', '#fff', { heat: 0.4 }) : wireMaterial(PALETTE.city, { gain: 0.95, heat: 0.4 }), fine = LOOK.real ? mat : wireMaterial(PALETTE.city, { gain: 0.7, heat: 0.4 }), c = new THREE.Color();
    for (let kind = 0; kind < BASE.length; kind++) {
      const list = buildings.filter(b => b.kind === kind); if (!list.length) continue; const g = mesh(BASE[kind]()), d = mesh(DETAIL[kind]()), base = new THREE.InstancedMesh(g, mat, list.length), near = new THREE.InstancedMesh(d, fine, Math.min(list.length, 260)), map = new Map<number, number>(), tint = new Map<Building, THREE.Color>(), more = extra.filter(b => b.kind === kind); this.geos.push(g, d);
      const paint = (b: Building) => { if (LOOK.real) c.set(kind === 2 ? r.pick(GLASS) : r.pick(PLASTER)).multiplyScalar(r.range(0.72, 1)); else c.setHSL(0, 0, r.range(0.55, 1)); tint.set(b, c.clone()); return c; };
      const B = new Map<string, Building[]>(); for (const b of more) { const k = Math.floor(b.x / 800) + ',' + Math.floor(b.z / 800); (B.get(k) ?? B.set(k, []).get(k)!).push(b); } for (const [k, l] of B) { const [x, z] = k.split(',').map(e => Number(e) * 800 + 400), e = new THREE.InstancedMesh(g, mat, l.length); l.forEach((b, i) => { e.setMatrixAt(i, this.matrix(b, m)); e.setColorAt(i, paint(b)); }); e.computeBoundingSphere(); this.group.add(e); this.cells.push({ mesh: e, x, z, max: q.houseNear * 5 + 1200 }); }
      list.forEach((b, i) => { base.setMatrixAt(i, this.matrix(b, m)); base.setColorAt(i, paint(b)); map.set(b.id, i); }); near.setColorAt(0, c); near.count = 0; near.frustumCulled = false; base.computeBoundingSphere(); this.group.add(base, near); this.town.push({ mesh: base, map, near, list: [...list, ...more], tint });
    }
    if (MISSION.town.count > 300) { const g = mesh([[3, bridgeQuads(150, 17)]]); this.geos.push(g); for (const k of [0.42, -0.36]) { const T = MISSION.town, z = T.z + T.r * k, x = this.riverX(hf, z), b = new THREE.Mesh(g, mat); b.position.set(x, Math.max(hf.ground(x - 78, z), hf.ground(x + 78, z)) + 1.2, z); b.rotation.y = -T.rot; this.group.add(b); } }
  }
  /** ساختمان‌های پرکنندهٔ بلوک‌ها: خانه و آپارتمان کوتاه. فقط دیداری‌اند و با نزدیک شدن دوربین نشان داده می‌شوند */
  private fill(hf: Heightfield, own: Building[]): Building[] {
    const T = MISSION.town, B = T.block, N = Math.ceil(T.r / B), c = Math.cos(T.rot), s = Math.sin(T.rot), r = createRng(MISSION.seed + 9), used = new Map<string, Building>(), o: Building[] = [], big = T.count > 300; for (const b of own) { const dx = b.x - T.x, dz = b.z - T.z; used.set(Math.round((dx * c + dz * s) / B) + ',' + Math.round((-dx * s + dz * c) / B), b); }
    const half = B / 2 - 9.5; for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
      const e = Math.hypot(i, j) * B / T.r; if (e > 1 || (big && ((i % 5) + 5) % 5 === 2 && ((j % 4) + 4) % 4 === 1)) continue; const b = used.get(i + ',' + j), mid = big && e < 0.5, sx = half * 2 / 3;
      for (let k = 0; k < 9; k++) { const u = k % 3 - 1, v = Math.floor(k / 3) - 1; if ((!u && !v) || (mid && (!u || !v)) || r() < (e > 0.8 ? 0.35 : 0.1)) continue; const w = mid ? r.range(18, 24) : r.range(11, sx * 0.72 + 3), d = mid ? r.range(17, 22) : r.range(10, sx * 0.66 + 3), lx = u * (half - w / 2 - 1), lz = v * (half - d / 2 - 1); if (b && Math.abs(lx) < (b.w + w) / 2 + 5 && Math.abs(lz) < (b.d + d) / 2 + 5) continue;
        const gx = i * B + lx, gz = j * B + lz, x = T.x + gx * c - gz * s, z = T.z + gx * s + gz * c; if (Math.abs(hf.river(x, z)) < 2.1 || Math.abs(hf.road(x, z)) < 24) continue; const g = hf.height(x, z); if (g < 3) continue; const kind = mid ? 0 : r() < 0.72 ? 3 : 0; o.push({ id: -1, x, z, y: g - 1.5, w, d, h: kind === 3 ? r.range(7.5, 10.5) : mid ? r.range(14, 30) : r.range(7, 14), rot: T.rot, kind, hp: 40 }); }
    } return o;
  }
  private riverX(hf: Heightfield, z: number) { let best = 0, d = 1e9; for (let x = -1500; x < 1500; x += 6) { const q = Math.abs(hf.river(x, z)); if (q < d) { d = q; best = x; } } return best; }
  private matrix(b: Building, m: THREE.Matrix4) { const dead = b.hp <= 0; return m.compose(P.set(b.x, b.y, b.z), Q.setFromAxisAngle(UP, -b.rot), S.set(b.w * (dead ? 1.1 : 1), b.h * (dead ? 0.18 : 1), b.d * (dead ? 1.1 : 1))); }
  private wireTrees(hf: Heightfield, trees: number) {
    const r = createRng(MISSION.seed + 4), B = new Map<string, THREE.Matrix4[]>(), V = MISSION.terrain.valley; for (let i = 0, n = 0; n < trees && i < trees * 6; i++) { const k = r() * (V.length - 1), a = Math.floor(k), t = k - a, x = V[a][0] + (V[a + 1][0] - V[a][0]) * t + (r() + r() + r() - 1.5) * 2600, z = V[a][1] + (V[a + 1][1] - V[a][1]) * t + r.range(-700, 700), h = hf.height(x, z), sl = Math.hypot(hf.height(x + 6, z) - h, hf.height(x, z + 6) - h) / 6; if (r() > hf.cover(x, z, h, sl)) continue; const s = r.range(1.6, 3.4), key = Math.floor(x / 3000) + ',' + Math.floor(z / 3000); (B.get(key) ?? B.set(key, []).get(key)!).push(new THREE.Matrix4().compose(P.set(x, h - 0.5, z), Q.setFromAxisAngle(UP, r() * 6.28), S.set(s, s * r.range(0.9, 1.5), s))); n++; }
    const g = quadGeometry(treeQuads()), mat = wireMaterial('#3fae7c', { gain: 0.62, heat: 0.16 }); this.geos.push(g); for (const [k, l] of B) { const [x, z] = k.split(',').map(e => Number(e) * 3000 + 1500), e = new THREE.InstancedMesh(g, mat, l.length); l.forEach((q, i) => e.setMatrixAt(i, q)); e.computeBoundingSphere(); this.group.add(e); this.cells.push({ mesh: e, x, z, max: 9000 }); }
  }
  collapse(b: Building) { const m = new THREE.Matrix4(); for (const t of this.town) { const i = t.map.get(b.id); if (i === undefined) continue; t.mesh.setMatrixAt(i, this.matrix(b, m)); t.mesh.instanceMatrix.needsUpdate = true; } this.last.x = 1e9; }
  /** جزئیات نزدیک‌ترین ساختمان‌ها، هر بار که دوربین ۴۰ متر جابه‌جا شود */
  private details(cam: THREE.Vector3) {
    if (this.last.distanceTo(cam) < 40) return; this.last.copy(cam); const R = this.q.houseNear, m = new THREE.Matrix4();
    for (const t of this.town) { const l = t.list.map(b => ({ b, d: Math.hypot(b.x - cam.x, b.z - cam.z, Math.max(0, cam.y - b.y - b.h)) })).filter(e => e.d < R && e.b.hp > 0).sort((a, b) => a.d - b.d), n = Math.min(l.length, t.near.instanceMatrix.count); for (let i = 0; i < n; i++) { t.near.setMatrixAt(i, this.matrix(l[i].b, m)); t.near.setColorAt(i, t.tint.get(l[i].b)!); } t.near.count = n; t.near.visible = n > 0; t.near.instanceMatrix.needsUpdate = true; t.near.instanceColor!.needsUpdate = true; }
  }
  get pending() { return this.flora?.pending ?? 0; }
  update(cam: THREE.Vector3, origin: THREE.Vector3) { this.group.position.copy(origin).negate(); if (this.flora) { this.flora.group.position.copy(origin); this.flora.update(cam, origin); } this.details(cam); for (const c of this.cells) c.mesh.visible = Math.hypot(cam.x - c.x, cam.z - c.z) < c.max; }
  dispose() { this.flora?.dispose(); for (const c of this.cells) c.mesh.dispose(); for (const t of this.town) { t.mesh.dispose(); t.near.dispose(); } this.geos.forEach(g => g.dispose()); this.group.removeFromParent(); }
}
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
