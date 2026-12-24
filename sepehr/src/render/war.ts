import * as THREE from 'three';
import type { View } from './view';
import type { Shot, Strike } from '../combat/strike';
import type { GroundUnit } from '../combat/entities';
import { Trail, type TrailStyle } from './effects';
import { LOOK, R as RU, realMaterial } from './real';
import { G, wireMaterial } from './wire';
import { groundSet, materialSet, quadGeometry, rotatePart, type Model, type Quad } from '../models/kit';
import { droneTruckBlueprint, GEO, telBlueprint } from '../models/strike';
import { clamp, damp, smooth } from '../core/math';
import { MISSION } from '../data/mission';

const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), geo = new Map<string, THREE.BufferGeometry>(), G3 = (k: keyof typeof GEO) => geo.get(k) ?? geo.set(k, GEO[k]()).get(k)!;
const STYLE: Record<string, TrailStyle> = {
  multi: { width: 1.6, grow: 5.5, life: 26, alpha: 1, color: [1.7, 1.0, 0.5], step: 60, lap: 0.5 }, warhead: { width: 0.7, grow: 2.6, life: 7, alpha: 0.9, color: [1.8, 0.8, 0.35], step: 40 }, cruise: { width: 0.25, grow: 1.1, life: 5, alpha: 0.45, color: [0.7, 0.85, 1], step: 26 },
  drone: { width: 0.12, grow: 0.5, life: 2.6, alpha: 0.35, color: [0.7, 0.8, 0.9], step: 16 }, sam: { width: 0.5, grow: 2.4, life: 13, alpha: 1, color: [1.6, 0.7, 0.4], step: 34 },
};
export type WarCam = 'map' | 'auto' | 'chase' | 'target';
/** تصویر اتاق جنگ: دوربین نقشه و دنبال‌کننده، سکوهای خودی، موشک‌ها و باند فرودگاه. روی همان View و همان زمین واقعی کار می‌کند. */
export class WarView {
  cam: WarCam = 'map'; map = { ...MISSION.strike!.view }; focus: Shot | null = null; private held = 0; private last = new THREE.Vector3(); private side = 1; private stand = new THREE.Vector3(); private standId = 0; private launchers: { id: string; pos: THREE.Vector3; m: Model; raise: number; want: number; kind: 'multi' | 'cruise' | 'drone'; n: number }[] = []; private vis = new Map<number, { mesh: THREE.Mesh; trail: Trail | null }>(); private mats: { own: THREE.Material; foe: THREE.Material }; private runway: THREE.Mesh[] = []; private fog: number; private split: number; private smooth = { ...MISSION.strike!.view }; private snap = true; shiftX = 0;
  constructor(readonly view: View, readonly strike: Strike) {
    const real = LOOK.real, W = view.engine.world, hf = strike.sim.hf; this.mats = { own: real ? realMaterial('store', '#c9ccc4', { heat: 0.8 }) : wireMaterial('#ffffff', { heat: 0.8, gain: 1.3 }), foe: real ? realMaterial('store', '#d8d4c8', { heat: 0.8 }) : wireMaterial('#ff9a8a', { heat: 0.8, gain: 1.4 }) }; this.fog = G.uFog.value; this.split = view.terrain.split;
    for (const l of strike.def.launchers) { const kinds = [l.weapons.includes('multi') ? telBlueprint(0.95, 12.2) : telBlueprint(0.55, 8.6), ...(l.weapons.includes('drone') ? [droneTruckBlueprint()] : [telBlueprint(0.55, 8.6)])]; kinds.forEach((bp, i) => { const kind = i && l.weapons.includes('drone') ? 'drone' as const : !i && l.weapons.includes('multi') ? 'multi' as const : 'cruise' as const; const x = l.x + (i ? 26 : 0), z = l.z + (i ? 12 : 0), m = bp.build(real ? groundSet() : materialSet(view.pal.ally, view.pal.ally, '#ffffff')); m.group.rotation.y = -(l.heading - 90) * Math.PI / 180; W.add(m.group); this.launchers.push({ id: l.id, pos: new THREE.Vector3(x, hf.ground(x, z), z), m, raise: 0, want: 0, kind, n: 0 }); }); }
    const D = strike.def.runway; if (D) { const strip = (x0: number, x1: number, z0: number, z1: number, nx: number, up: number): Quad[] => Array.from({ length: nx }, (_, i) => { const a = x0 + (x1 - x0) * i / nx, b = x0 + (x1 - x0) * (i + 1) / nx, P = (x: number, z: number): [number, number, number] => [x - D.x, hf.ground(x, z) + up, z - D.z]; return [P(a, z0), P(b, z0), P(b, z1), P(a, z1)]; }), h = D.l / 2;
      const tar = [...strip(D.x - h, D.x + h, D.z - D.w / 2, D.z + D.w / 2, 60, 1.1), ...strip(D.x - 620, D.x + 420, D.z + 118, D.z + 142, 34, 1.05), ...[-620, -270, 60, 400].flatMap(o => strip(D.x + o - 12, D.x + o + 12, D.z + 20, D.z + 130, 2, 1.0)), ...[-260, 40].flatMap(o => strip(D.x + o - 40, D.x + o + 40, D.z + 140, D.z + 285, 3, 1.0))], paint: Quad[] = []; for (let x = -h + 70; x < h - 70; x += 60) paint.push(...strip(D.x + x, D.x + x + 32, D.z - 0.7, D.z + 0.7, 1, 1.35)); for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) if (i) paint.push(...strip(D.x + s * (h - 20), D.x + s * (h - 55), D.z + i * 4.6 - 1, D.z + i * 4.6 + 1, 1, 1.35));
      for (const [g, c, k] of [[tar, '#2b2c2e', 0], [paint, '#d9d9d2', 1]] as const) { const m = new THREE.Mesh(quadGeometry(g as Quad[]), real ? realMaterial(k ? 'store' : 'dark', c) : wireMaterial(k ? '#ffffff' : view.pal.danger, { gain: k ? 1 : 0.45 })); m.renderOrder = -3; W.add(m); this.runway.push(m); } }
    const b = strike.sim.bus; b.on('strike-launch', ({ shot }) => { const l = this.site(shot); if (l) { l.want = l.raise = 1; this.rails.set(shot.id, this.muzzle(l)); } const big = shot.weapon === 'multi'; for (let i = 0; i < (big ? 60 : 18); i++) view.fx.dust(v.copy(l?.pos ?? shot.pos).add(w.set(big ? -6 : -4, 0.6, 0).applyQuaternion(l?.m.group.quaternion ?? q.identity())).add(w.set((Math.random() - 0.5) * (big ? 16 : 5), 0, (Math.random() - 0.5) * (big ? 16 : 5))).sub(view.origin), false); if (this.cam === 'auto' && !this.focus) this.pick(shot); });
    b.on('strike-split', ({ from, to }) => { if (this.focus === from) this.focus = to; }); b.on('strike-sam', ({ shot }) => { for (let i = 0; i < 14; i++) view.fx.dust(v.copy(shot.pos).sub(view.origin), false); });
    b.on('strike-hit', ({ shot }) => { if (shot.data.blackout) for (let i = 0; i < 90; i++) view.fx.sparkTrail(v.copy(shot.pos).sub(view.origin).add(w.set((Math.random() - 0.5) * 130, -Math.random() * 110, (Math.random() - 0.5) * 130)), w.set(0, -12, 0), 2, 1.6); }); view.war = this;
  }
  private site(s: Shot) { const l = this.launchers.filter(e => e.id === s.launcher), k = s.weapon === 'graphite' ? 'cruise' : s.weapon; return l.find(e => e.kind === k) ?? l[0]; }
  /** پرتابه از داخل لولهٔ خودش یا از یکی از پنج ریل کامیون پهپاد بیرون می‌آید */
  private rails = new Map<number, { p: THREE.Vector3; d: THREE.Vector3; q: THREE.Quaternion }>();
  private angle(k: string) { return k === 'multi' ? 1.48 : 0.34; }
  private muzzle(l: (typeof this.launchers)[number]) { const a = this.angle(l.kind), dr = l.kind === 'drone', u = dr ? 3.4 : l.kind === 'multi' ? 6.1 : 4.6, h = dr ? 0.86 + 0.72 * (4 - l.n++ % 5) : l.kind === 'multi' ? 0.95 : 0.55, x0 = dr ? -4.6 : -6.2, r = l.m.group.quaternion, p = new THREE.Vector3(x0 + u * Math.cos(a) - h * Math.sin(a), 1.9 + u * Math.sin(a) + h * Math.cos(a), 0).applyQuaternion(r).add(l.pos), d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(r); m4.lookAt(new THREE.Vector3(), d, Y); return { p, d, q: new THREE.Quaternion().setFromRotationMatrix(m4) }; }
  /** جای دیدنی پرتابه: ثانیه‌های اول روی راستای لوله، بعد نرم روی مسیر پرواز */
  place(s: Shot, alpha: number, p: THREE.Vector3, qt: THREE.Quaternion) { p.lerpVectors(s.ppos, s.pos, alpha); qt.copy(s.quat); const r = this.rails.get(s.id); if (!r) return 9; const t = s.t * s.path!.T, k = smooth(0.7, s.weapon === 'multi' ? 4 : 3.4, t); if (k >= 1) { this.rails.delete(s.id); return 9; } const d = p.distanceTo(s.path!.pts[0]) * (s.weapon === 'multi' ? 1 : Math.min(1, 0.12 + t * 0.6)); p.lerp(w.copy(r.p).addScaledVector(r.d, d), 1 - k); qt.slerp(r.q, 1 - k); return t; }
  /** سایت‌هایی که هنوز پیدا نشده‌اند روی نقشه دیده نمی‌شوند */
  hides(g: GroundUnit) { const s = this.strike; if (s.running) return false; const t = s.def.targets.find(e => e.site === g.site); return !!t && (!s.seen.has(t.id) || (!g.tag && !s.detail.has(t.id) && t.id !== 'hawk')); }
  pick(s: Shot | null) { this.focus = s; this.held = 0; this.side = Math.random() < 0.5 ? -1 : 1; if (s) this.last.copy(s.pos); }
  /** موشک بعدی برای تماشا */
  next(dir = 1) { const l = this.strike.shots.filter(s => s.own && s.alive); if (!l.length) return; const i = l.indexOf(this.focus!); this.pick(l[(i + dir + l.length) % l.length]); if (this.cam === 'map') this.cam = 'chase'; }
  private lead() { return this.strike.shots.filter(s => s.own && s.alive).sort((a, b) => (this.strike.tti(a) - this.strike.tti(b)) || (a.weapon === 'drone' ? 1 : -1))[0] ?? null; }

  /** دوربین؛ جای updateCamera را می‌گیرد */
  camera(dt: number) {
    const V = this.view, C = V.engine.camera, S = this.strike, hf = S.sim.hf; let fov = 46, cut = this.snap; this.snap = false;
    if (this.cam !== 'map') {
      if (this.focus && !this.focus.alive) { this.held += dt; if (this.held > (this.focus.fate === 'hit' ? 2.6 : 1.3)) { this.pick(this.lead()); cut = true; } } else if (!this.focus) { this.pick(this.lead()); cut = true; }
    }
    const f = this.focus, near = f && f.path ? S.tti(f) : 99, mode = this.cam === 'map' || !f ? 'map' : this.cam === 'auto' ? (near < (f.warhead ? 3.6 : 7) && f.fate !== 'shot') ? 'target' : f.t * f.path!.T < 4.5 ? 'launch' : 'chase' : this.cam; if (mode !== this.was) { cut ||= mode !== 'map' || this.was !== 'map'; this.was = mode; if (mode === 'map') { this.snap = true; } this.standId = 0; }
    if (mode === 'map') {
      const a = this.map, s = this.smooth, k = cut ? 1 : 1 - Math.exp(-dt * 9); s.x += (a.x - s.x) * k; s.z += (a.z - s.z) * k; s.dist += (a.dist - s.dist) * k; s.pitch += (a.pitch - s.pitch) * k; let dy = a.yaw - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * k;
      const g = hf.ground(s.x, s.z); v.set(s.x, g, s.z); w.set(Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch)); V.camPos.copy(v).addScaledVector(w, s.dist); m4.lookAt(V.camPos, v, Y); V.camQuat.setFromRotationMatrix(m4); v.set(this.shiftX * s.dist, 0, 0).applyQuaternion(V.camQuat); V.camPos.add(v); fov = 40;
    } else if (mode === 'launch') {
      const l = this.site(f!), p = l?.pos ?? f!.path!.pts[0]; if (this.standId !== f!.id) { this.standId = f!.id; const d = w.copy(f!.path!.pts[8]).sub(f!.path!.pts[0]).setY(0).normalize(), big = f!.weapon === 'multi' ? 1.7 : 1; this.stand.copy(p).addScaledVector(d, 58 * big).add(v.set(-d.z, 0, d.x).multiplyScalar(46 * big * this.side)); this.stand.y = hf.ground(this.stand.x, this.stand.z) + 9; }
      V.camPos.copy(this.stand); this.place(f!, 1, v, q); m4.lookAt(V.camPos, v, Y); q.setFromRotationMatrix(m4); if (cut) V.camQuat.copy(q); else V.camQuat.slerp(q, 1 - Math.exp(-dt * 7)); fov = 52;
    } else if (mode === 'target') {
      const e = f!.end, id = Math.round(e.x / 200) * 1000 + Math.round(e.z / 200) + 7; if (this.standId !== id) { this.standId = id; const T = S.center(S.target(f!.target), v); w.copy(T).sub(f!.path!.pts[0]).setY(0).normalize(); const R = f!.weapon === 'multi' ? 1 : 0.55; this.stand.copy(T).addScaledVector(w, 330 * R).add(new THREE.Vector3(-w.z, 0, w.x).multiplyScalar(300 * R * this.side)); this.stand.y = Math.max(T.y, hf.ground(this.stand.x, this.stand.z)) + 130 * R; this.base.copy(T).setY(T.y + 20); }
      V.camPos.copy(this.stand); const k = f!.alive ? 0.35 + 0.65 * smooth(5, 0, near) : 1; v.copy(f!.alive ? f!.pos : f!.fate === 'hit' ? f!.pos : this.base); v.lerp(this.base, f!.alive ? k * 0.9 : 0.75); m4.lookAt(V.camPos, v, Y); q.setFromRotationMatrix(m4); if (cut) V.camQuat.copy(q); else V.camQuat.slerp(q, 1 - Math.exp(-dt * 4)); fov = 48; const sh = V.fx.shake * V.shakeScale, t = G.uTime.value; q.setFromEuler(new THREE.Euler(Math.sin(t * 47) * sh * 0.012, Math.sin(t * 39) * sh * 0.012, 0)); V.camQuat.multiply(q);
    } else {
      const big = f!.weapon === 'multi' ? f!.warhead ? 70 : 46 : f!.weapon === 'drone' ? 13 : 20; if (f!.alive) { w.set(0, 0, -1).applyQuaternion(f!.quat); const flat = v.set(-w.z, 0, w.x).normalize(); this.last.copy(f!.pos).addScaledVector(w, -big).addScaledVector(flat, big * 0.45 * this.side).addScaledVector(Y, big * 0.3); }
      if (cut) V.camPos.copy(this.last); else if (f!.alive) V.camPos.copy(this.last); m4.lookAt(V.camPos, v.copy(f!.pos).addScaledVector(w.set(0, 0, -1).applyQuaternion(f!.quat), big * 0.8), Y); q.setFromRotationMatrix(m4); if (cut) V.camQuat.copy(q); else V.camQuat.slerp(q, 1 - Math.exp(-dt * 8)); fov = 56;
    }
    this.mode = mode; if (mode !== 'map') V.camPos.y = Math.max(V.camPos.y, hf.ground(V.camPos.x, V.camPos.z) + 3); G.uFog.value = this.fog * (mode === 'map' ? 0.22 : 0.8); V.terrain.split = (mode === 'map' ? Math.max(2.5, this.split * 1.7) : this.split); V.sky.showClouds(mode !== 'map');
    C.fov = cut || mode === 'map' ? fov : damp(C.fov, fov, 5, dt); C.updateProjectionMatrix(); C.position.copy(V.camPos).sub(V.origin); C.quaternion.copy(V.camQuat); C.updateMatrixWorld();
  }
  mode = 'map'; private was = 'map'; private base = new THREE.Vector3();

  /** هر فریم بعد از View: موشک‌ها، دود، سکوها */
  frame(dt: number, alpha: number) {
    const V = this.view, O = V.origin, B = V.fx.beams, map = this.mode === 'map', cam = V.engine.camera.position; for (const m of this.runway) { const D = this.strike.def.runway!; m.position.set(D.x, 0, D.z).sub(O); }
    for (const l of this.launchers) { if (this.strike.running && this.strike.next(l.id, l.kind === 'drone', l.kind === 'multi') < 5) l.want = 1; l.raise = damp(l.raise, l.want, 1.1, dt); if (!this.strike.running) l.want = 0; l.m.group.position.copy(l.pos).sub(O); const d = l.m.group.position.distanceTo(cam); l.m.group.scale.setScalar(map ? clamp(d / 700, 1, 26) : 1); rotatePart(l.m, 'arm', this.angle(l.kind) * Math.max(l.raise, 0.08)); }
    const seen = new Set<number>(); for (const s of this.strike.shots) {
      if (!s.alive) continue; seen.add(s.id); const key = s.warhead ? 'warhead' : s.weapon, st = STYLE[s.warhead ? 'warhead' : s.weapon === 'graphite' ? 'cruise' : s.weapon]; let e = this.vis.get(s.id); if (!e) { const mesh = new THREE.Mesh(G3(key), s.own ? this.mats.own : this.mats.foe); V.engine.world.add(mesh); this.vis.set(s.id, e = { mesh, trail: new Trail(V.fx, { ...st }) }); }
      const age = this.place(s, alpha, e.mesh.position, q), p = e.mesh.position.sub(O), d = p.distanceTo(cam); e.mesh.quaternion.copy(q); if (s.weapon === 'cruise' || s.weapon === 'graphite') e.mesh.geometry = G3(age < 0.9 ? 'folded' : 'cruise'); e.mesh.scale.setScalar(s.scale * (s.warhead ? 1 : 1) * (1 + clamp((d - 80) / 900, 0, map ? 30 : 5) * 1.6)); v.set(0, 0, s.weapon === 'multi' && !s.warhead ? 5.6 : 2.6).applyQuaternion(e.mesh.quaternion).add(p); const burn = s.weapon === 'sam' ? s.t < 9 : s.weapon === 'multi' ? s.warhead || s.t < 0.5 : s.weapon !== 'drone' || !map; e.trail!.style.step = st.step * clamp(age === 9 ? 1 : age / 5, 0.14, 1); e.trail!.emit(v, burn);
      const boost = s.own && !s.warhead && s.path!.T * s.t < 5, f = 0.8 + Math.random() * 0.4, g = s.warhead ? 2.6 : s.weapon === 'multi' ? (s.t < 0.5 ? 6 : 0) : s.weapon === 'sam' ? 2.4 : boost ? 3 : s.weapon === 'drone' ? 0 : 0.7; if (g) { B.glow(v, g * f, 1.7 * f, 1.0 * f, 0.45 * f); if (boost || s.weapon === 'sam') { w.set(0, 0, (s.weapon === 'multi' ? 22 : 8) * f).applyQuaternion(e.mesh.quaternion).add(v); B.beam(w, v, s.weapon === 'multi' ? 1.2 : 0.4, 1.6, 0.75, 0.25); } }
    }
    for (const [id, e] of this.vis) if (!seen.has(id)) { V.engine.world.remove(e.mesh); this.vis.delete(id); }
  }
  shift(d: THREE.Vector3) { for (const e of this.vis.values()) e.trail?.shift(d); }
  /** پایان: دوربین و مه به حالت پرواز برمی‌گردند. باند و سکوها می‌مانند */
  end() { G.uFog.value = this.fog; this.view.terrain.split = this.split; this.view.sky.showClouds(true); for (const e of this.vis.values()) this.view.engine.world.remove(e.mesh); this.vis.clear(); this.view.war = null; this.view.scene = () => { const O = this.view.origin, D = this.strike.def.runway!; for (const m of this.runway) m.position.set(D.x, 0, D.z).sub(O); for (const l of this.launchers) { l.m.group.scale.setScalar(1); l.m.group.position.copy(l.pos).sub(O); } }; }
}
/** برق شهر: ۲ روشن، ۰ خاموش */
export const setPower = (k: number) => { RU.uPower.value = k; };
