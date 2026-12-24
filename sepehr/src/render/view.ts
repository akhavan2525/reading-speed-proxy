import * as THREE from 'three';
import { Engine } from './engine';
import { G, wireMaterial, ghostMaterial, type WireMat } from './wire';
import { Effects, Trail, TRAIL } from './effects';
import { Terrain } from '../world/terrain';
import { Sky } from '../world/sky';
import { Scenery } from '../world/scenery';
import { AIR, LOOK, PlaneShadow, R as RU, realMaterial } from './real';
import { Blueprint, materialSet, jetSet, groundSet, rotatePart, quadGeometry, loft, type MatSet, type Model } from '../models/kit';
import { f35Blueprint } from '../models/f35';
import { mig29Blueprint } from '../models/mig29';
import { radarBlueprint, aaaBlueprint, spaagBlueprint, cargoBlueprint, towerBlueprint, srRadarBlueprint, srLauncherBlueprint, commandBlueprint, launcherBlueprint, depotBlueprint, tankBlueprint, missileQuads } from '../models/objects';
import { hangarBlueprint, powerBlueprint } from '../models/strike';
import type { WarView } from './war';
import { STORE_SLOTS, type GroundUnit, type Missile, type Plane } from '../combat/entities';
import { missileType } from '../combat/missile';
import { MOODS, PAINTS, type PALETTE } from '../data/palette';
import { MISSION } from '../data/mission';
import type { Quality } from '../data/quality';
import type { Sim } from '../combat/sim';
import { clamp, damp, lerp, smooth } from '../core/math';

const BP = { f35: f35Blueprint, mig29: mig29Blueprint }, cache = new Map<string, Blueprint>();
/** نقشهٔ مدل‌ها یک بار ساخته می‌شود و بین همهٔ نمونه‌ها مشترک است */
export function blueprint(id: keyof typeof BP, d: number) { const k = id + d; let b = cache.get(k); if (!b) cache.set(k, b = BP[id](d)); return b; }
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
const NOZZLES: Record<string, [number, number, number, number][]> = { f35: [[0, 0.05, 6.6, 0.5]], mig29: [[1.14, 0, 7.3, 0.4], [-1.14, 0, 7.3, 0.4]] };
const TIPS: Record<string, [number, number, number]> = { f35: [5.35, 0.02, 3.2], mig29: [5.7, 0.02, 4.4] };

export class PlaneVisual {
  root = new THREE.Group(); mats: MatSet; lods: { m: Model; far: number }[] = []; stores: THREE.Mesh[] = []; plumes: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = []; tips: Trail[] = []; smoke: Trail | null = null; private boom: THREE.Mesh; private boomT = 1; private wasSub = true;
  constructor(readonly typeId: keyof typeof BP, colors: { body: string; wing: string; cockpit: string; paint?: (typeof PAINTS)[number] }, detail: number, fx: Effects | null) {
    this.mats = colors.paint ? jetSet(colors.paint, typeId) : materialSet(colors.body, colors.wing, colors.cockpit);
    for (const [d, far] of [[detail, 140], [detail * 0.55, 600], [0.24, 1e9]] as const) { const m = blueprint(typeId, d).build(this.mats); if (colors.paint) for (const c of m.group.children) if (c.userData.ch === 'cockpit') c.renderOrder = 1; this.root.add(m.group); this.lods.push({ m, far }); }
    STORE_SLOTS[typeId].forEach(s => { const m = new THREE.Mesh(missileGeo(), this.mats.store); m.position.set(...s); this.root.add(m); this.stores.push(m); });
    for (const n of NOZZLES[typeId]) { const mat = plumeMaterial(), mesh = new THREE.Mesh(plumeGeo(), mat); mesh.position.set(n[0], n[1], n[2]); mesh.scale.set(n[3], n[3], 1); mesh.renderOrder = 3; this.root.add(mesh); this.plumes.push({ mesh, mat }); }
    this.boom = new THREE.Mesh(boomGeo(), ghostMaterial('#bfe8ff', 0)); this.boom.visible = false; this.root.add(this.boom);
    if (fx) { this.tips = [new Trail(fx, TRAIL.vapor), new Trail(fx, TRAIL.vapor)]; this.smoke = new Trail(fx, TRAIL.damage); }
  }
  pose(p: Plane, dist: number, cockpitView: boolean) {
    let shown = false; for (const l of this.lods) { const on = !shown && dist < l.far; l.m.group.visible = on; shown ||= on; if (on) { this.animate(l.m, p); for (const c of l.m.group.children) c.visible = !cockpitView || c.userData.ch === 'wing'; } }
    const T = p.type; this.stores.forEach((s, i) => { s.visible = !cockpitView && dist < 900 && (i < T.internal ? i < p.internal && p.bay > 0.04 : i - T.internal < p.external); });
    for (const m of Object.values(this.mats)) m.uniforms.uDamage.value = clamp(1 - p.hp / T.hp) * 1.15; if (LOOK.real) this.mats.engine.uniforms.uColor.value.setRGB(3.2, 1.15, 0.3).multiplyScalar(p.ab * 1.6 + p.engine * 0.12); else this.mats.engine.uniforms.uColor.value.setRGB(0.25 + p.ab * 1.3, 0.3 + p.ab * 0.5, 0.9 - p.ab * 0.2).multiplyScalar(0.35 + p.engine * 1.3);
    for (const e of this.plumes) { e.mesh.visible = p.engine > 0.3 && !cockpitView; const f = 0.94 + 0.06 * Math.sin(G.uTime.value * 61); e.mesh.scale.z = (1.6 + p.engine * 1.6 + p.ab * 7.5) * f; e.mat.uniforms.uAb.value = p.ab; e.mat.uniforms.uPow.value = p.engine; }
    const sub = p.mach < 0.985; if (sub !== this.wasSub) { this.wasSub = sub; this.boomT = 0; }                                    // شکستن دیوار صوتی
    this.boom.visible = this.boomT < 1 && !cockpitView; if (this.boomT < 1) { this.boomT += 0.012; (this.boom.material as WireMat).uniforms.uGain.value = 1.4 * Math.sin(Math.min(1, this.boomT) * Math.PI); this.boom.scale.setScalar(0.9 + this.boomT * 0.35); }
  }
  private animate(m: Model, p: Plane) {
    const s = p.surf, R = (n: string, a: number) => rotatePart(m, n, a);
    if (this.typeId === 'f35') {
      R('stabR', -s.pitch * 0.38 - s.roll * 0.16); R('stabL', s.pitch * 0.38 - s.roll * 0.16); const fl = 0.12 * clamp((p.alpha - 0.08) * 6), br = s.brake * 0.5;
      R('flapR', s.roll * 0.4 - fl + br); R('flapL', s.roll * 0.4 + fl - br); R('slatR', fl * 1.6); R('slatL', -fl * 1.6); R('rudderR', -s.yaw * 0.45 - s.brake * 0.5); R('rudderL', -s.yaw * 0.45 + s.brake * 0.5);
      R('bayOutR', -p.bay * 1.5); R('bayOutL', p.bay * 1.5); R('bayInR', p.bay * 1.35); R('bayInL', -p.bay * 1.35); const g = (1 - smooth(0, 1, p.gear)) * 1.6; R('gearN', -g); R('gearMR', g * 0.95); R('gearML', -g * 0.95); for (const n of ['gearN', 'gearMR', 'gearML']) { const e = m.parts.get(n); if (e) e.mesh.scale.setScalar(p.gear > 0.02 ? 1 : 0.001); }
      const nz = m.parts.get('nozzle'); if (nz) { const k = 1.0 + p.ab * 0.1 - 0.09 * smooth(0.3, 0.8, p.engine) * (1 - p.ab); nz.mesh.scale.set(k, k, 1); }
    } else {
      R('stabR', -s.pitch * 0.4 - s.roll * 0.18); R('stabL', s.pitch * 0.4 - s.roll * 0.18); R('ailR', s.roll * 0.4); R('ailL', s.roll * 0.4); const fl = 0.16 * clamp((p.alpha - 0.1) * 6); R('slatR', fl * 1.5); R('slatL', -fl * 1.5); R('flapR', -fl); R('flapL', fl); R('rudderR', -s.yaw * 0.45); R('rudderL', -s.yaw * 0.45); R('brake', -s.brake * 0.9);
      for (const n of ['nozzleR', 'nozzleL']) { const e = m.parts.get(n); if (e) { const k = 0.92 + p.ab * 0.18; e.mesh.scale.set(k, k, 1); } }
    }
  }
  effects(p: Plane, fx: Effects, origin: THREE.Vector3, pos: THREE.Vector3, quat: THREE.Quaternion, cam: number, cockpit: boolean) {
    const [x, y, z] = TIPS[this.typeId], pull = p.g > 4.6 || p.alpha > 0.24; for (let i = 0; i < 2; i++) { v.set(i ? -x : x, y, z).applyQuaternion(quat).add(pos); this.tips[i].emit(v, pull && cam < 5000); }
    v.set(0.3, 0.2, 5).applyQuaternion(quat).add(pos); this.smoke!.emit(v, p.hp < p.type.hp * 0.62); if (p.hp < p.type.hp * 0.4 && Math.random() < 0.6 && cam < 4000) fx.sparkTrail(v, w.copy(p.vel).multiplyScalar(0.8), 1, 1.4);
    if (p.ab > 0.1 || cam > 700) for (const n of NOZZLES[this.typeId]) { if (cockpit) break; v.set(n[0], n[1], n[2]).applyQuaternion(quat).add(pos); const facing = 0.4 + 0.6 * clamp(w.copy(fx.group.userData.cam ?? v).sub(v).normalize().dot(v2.set(0, 0, 1).applyQuaternion(quat))); const k = (0.12 + p.ab * 0.9) * facing; fx.beams.glow(v, 1.3, 1.0 * k, 0.55 * k, 0.75 * k); }
    if (p.side === 'own' && !cockpit && Math.floor(G.uTime.value * 1.4) % 2 === 0) { v.set(x, y, z - 0.6).applyQuaternion(quat).add(pos); fx.beams.glow(v, 0.35, 0.1, 0.9, 0.3); v.set(-x, y, z - 0.6).applyQuaternion(quat).add(pos); fx.beams.glow(v, 0.35, 1, 0.15, 0.1); }
  }
  shift(d: THREE.Vector3) { this.tips.forEach(t => t.shift(d)); this.smoke?.shift(d); }
}
const v2 = new THREE.Vector3(), v3b = new THREE.Vector3();
let _m: THREE.BufferGeometry, _p: THREE.BufferGeometry, _b: THREE.BufferGeometry, _h: THREE.BufferGeometry, _s: THREE.BufferGeometry;
const missileGeo = () => _m ??= quadGeometry(missileQuads(3, 0.07)), hawkGeo = () => _h ??= quadGeometry(missileQuads(5, 0.18)), spearGeo = () => _s ??= quadGeometry(missileQuads(1.9, 0.09));
const plumeGeo = () => _p ??= quadGeometry(loft([{ z: 0, w: 1, h: 1 }, { z: 0.2, w: 1.08, h: 1.08 }, { z: 0.6, w: 0.66, h: 0.66 }, { z: 1, w: 0.03, h: 0.03 }], 18, 0.055));
const boomGeo = () => _b ??= quadGeometry(loft([{ z: -1.5, w: 2.2, h: 2.2 }, { z: 0.5, w: 6.2, h: 6.2 }, { z: 2.6, w: 8, h: 8 }], 40, 0.4));
/** شعلهٔ اگزوز: آبی، بنفش، نارنجی، با حلقه‌های موج ضربه‌ای */
function plumeMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...G, uAb: { value: 0 }, uPow: { value: 0 } },
    vertexShader: `attribute vec2 aQ; uniform float uTime, uAb; varying vec2 vQ; varying float vZ; varying vec3 vN, vV; void main() { vec3 p = position; vZ = p.z; p.xy *= 1.0 + 0.1 * uAb * sin(p.z * 38.0 - uTime * 30.0) + 0.05 * sin(uTime * 47.0 + p.z * 20.0); vec4 m = modelViewMatrix * vec4(p, 1.0); vQ = aQ; vN = normalMatrix * normal; vV = m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uAb, uPow, uPx, uThermal, uTime, uReal; varying vec2 vQ; varying float vZ; varying vec3 vN, vV; vec2 edge2(vec2 q, vec2 w) { vec2 d = min(q, 1.0 - q) / w; return 1.0 - smoothstep(vec2(0.0), vec2(uPx), d); }
      void main() { vec2 l = edge2(vQ, max(fwidth(vQ), vec2(1e-5))); float line = max(l.x, l.y) * (1.0 - uReal), f = abs(dot(normalize(vN), normalize(vV)));
        vec3 c = mix(vec3(0.3, 0.6, 1.5), vec3(0.75, 0.35, 1.4), smoothstep(0.05, 0.4, vZ)); c = mix(c, vec3(1.5, 0.55, 0.15), smoothstep(0.35, 0.85, vZ));
        float sh = pow(max(0.0, sin(vZ * 38.0)), 6.0) * (1.0 - vZ) * uAb; float a = (line * 0.4 + f * 0.22 + sh * 0.7) * (1.0 - vZ) * (0.07 + 0.95 * uAb) * (0.4 + uPow * 0.6); a *= mix(1.0, (0.35 + 2.6 * f * f) * (0.25 + 1.5 * uAb), uReal); c *= a; if (uThermal > 0.5) c = vec3(a * 1.6); gl_FragColor = vec4(c, 1.0); }` });
}

/** رنگ جنگنده‌های دشمن در ظاهر واقعی */
const FOE_PAINT = { id: 'foe', name: '', body: '#64757c', wing: '#50636c', tape: '#47545a', metal: 0.25, rough: 0.5, carbon: 0 }, ACE_PAINT = { id: 'ace', name: '', body: '#4a4f57', wing: '#7a2f28', tape: '#33373d', metal: 0.35, rough: 0.4, carbon: 0 };
const q0 = new THREE.Quaternion();
interface UnitVisual { m: Model; g: GroundUnit; missiles: THREE.Mesh[]; mats: MatSet; dead: boolean }
export type CameraMode = 'cockpit' | 'chase' | 'cinematic' | 'missile' | 'orbit' | 'war';

/** پل بین شبیه‌سازی و تصویر. همه‌چیز نسبت به مبدأ شناور رسم می‌شود. */
export class View {
  origin = new THREE.Vector3(); fx: Effects; terrain: Terrain; sky: Sky; scenery: Scenery; planes = new Map<number, PlaneVisual>(); private units: UnitVisual[] = []; private missiles = new Map<number, { mesh: THREE.Mesh; trail: Trail }>(); private decoys = new Map<number, Trail>();
  mode: CameraMode = 'cockpit'; prevMode: CameraMode = 'cockpit'; camPos = new THREE.Vector3(); camQuat = new THREE.Quaternion(); private look = new THREE.Vector3(0, 0, -1); private cine = new THREE.Vector3(); private cineT = 0; missileCam: Missile | null = null; private mcHold = 0; private hitFlash = 0; private black = 0; private red = 0; private deathPos = new THREE.Vector3();
  head = { yaw: 0, pitch: 0 }; headQuat = new THREE.Quaternion(); aim = new THREE.Vector3(0, 0, -1); freeLook = false; lookTarget = false; seeThrough = 0; private bob = new THREE.Vector3();
  tgpCam = new THREE.PerspectiveCamera(6, 4 / 3, 8, 60000); tgpRT: THREE.WebGLRenderTarget; tgp = { zoom: 1, thermal: true, point: null as THREE.Vector3 | null, pos: new THREE.Vector3(), dist: 0, locked: false, fov: 5 }; private tgpT = 0;
  /** در اتاق جنگ دوربین و موشک‌ها دست این است؛ در پرواز تهی */
  war: WarView | null = null; scene: (() => void) | null = null;
  constructor(readonly engine: Engine, readonly sim: Sim, readonly q: Quality, readonly pal: typeof PALETTE, scheme: { body: string; wing: string; paint: string }, mood: keyof typeof MOODS, public shakeScale: number, public flashScale: number) {
    const real = LOOK.real; G.uReal.value = real ? 1 : 0; engine.setLook(real, AIR[mood].expo); this.shadow = real && q.shadow ? new PlaneShadow() : null; RU.uShOn.value = 0; RU.uPower.value = 2;
    this.mOwn = real ? realMaterial('store', '#c9ccce', { heat: 0.8 }) : wireMaterial('#ffffff', { heat: 0.8 }); this.mFoe = real ? realMaterial('store', '#d8d4c8', { heat: 0.8 }) : wireMaterial('#ff9a8a', { heat: 0.8, gain: 1.4 });
    const W = engine.world; W.clear(); this.origin.copy(sim.player.pos).round(); this.fx = new Effects(q, sim.hf); this.terrain = new Terrain(MISSION.terrain, q.cells, q.split, q.view, q.treeFar); this.sky = new Sky(q.clouds, 11); this.sky.setMood(mood); this.terrain.setMood(MOODS[mood], this.sky.sun); G.uFog.value = 1.15 / q.view * 1.9 * (real ? 0.8 : 1);
    this.scenery = new Scenery(engine.renderer, sim.hf, sim.buildings, q); W.add(this.sky.group, this.terrain.group, this.scenery.group, this.fx.group);
    this.own = scheme; for (const p of sim.planes) this.addPlane(p);
    const mk = { radar: radarBlueprint, command: commandBlueprint, launcher: launcherBlueprint, depot: depotBlueprint, tank: tankBlueprint, aaa: aaaBlueprint, spaag: spaagBlueprint, truck: cargoBlueprint, tower: towerBlueprint, hangar: hangarBlueprint, power: powerBlueprint, 'crotale-radar': srRadarBlueprint, 'crotale-launcher': srLauncherBlueprint } as Record<string, () => Blueprint>, bps = new Map<string, Blueprint>();
    for (const g of sim.ground) { const mats = real ? groundSet() : materialSet(pal.danger, pal.danger, '#ffffff'); mats.wing.uniforms.uGain.value = 1.25; for (const m of Object.values(mats)) m.uniforms.uHeat.value = g.role === 'depot' ? 0.45 : 0.75; const bp = bps.get(g.model) ?? bps.set(g.model, mk[g.model]()).get(g.model)!; const m = bp.build(mats); m.group.rotation.y = g.heading; if (real) { const h = (x: number, z: number) => sim.hf.ground(g.pos.x + x, g.pos.z + z), n = new THREE.Vector3(h(-5, 0) - h(5, 0), 10, h(0, -5) - h(0, 5)).normalize(); m.group.quaternion.premultiply(q0.setFromUnitVectors(Y, n)); } W.add(m.group); const ms: THREE.Mesh[] = [];
      if (g.model === 'launcher') { const r = m.parts.get('rails')!.mesh; for (const x of [-1.1, 0, 1.1]) { const e = new THREE.Mesh(hawkGeo(), mats.store); e.position.set(x, 1.28, -0.4); r.add(e); ms.push(e); } } this.units.push({ m, g, missiles: ms, mats, dead: false }); }
    this.tgpRT = new THREE.WebGLRenderTarget(q.tgp[0], q.tgp[1], { samples: q.msaa ? 4 : 0, type: THREE.HalfFloatType }); this.wire(); this.look.set(0, 0, -1).applyQuaternion(sim.player.quat); this.aim.copy(this.look);
  }
  private own: { body: string; wing: string; paint: string }; private shadow: PlaneShadow | null;
  private addPlane(p: Plane) { const e = this.pal.enemy, c = p.side === 'own' ? { ...this.own, cockpit: this.pal.cockpit } : { body: e, wing: e, cockpit: p.ace ? '#ffffff' : '#ffb3a8' }, paint = !LOOK.real ? undefined : p.side === 'own' ? PAINTS.find(e => e.id === this.own.paint) ?? PAINTS[0] : p.ace ? ACE_PAINT : FOE_PAINT, vis = new PlaneVisual(p.typeId, { ...c, paint }, this.q.detail, this.fx); if (this.shadow && p.side === 'own') vis.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !m.transparent) o.layers.enable(2); }); if (p.ace) vis.mats.wing.uniforms.uGain.value = 1.5; this.engine.world.add(vis.root); this.planes.set(p.id, vis); }
  private rel(p: THREE.Vector3, out = new THREE.Vector3()) { return out.copy(p).sub(this.origin); }
  private wire() {
    const b = this.sim.bus;
    b.on('spawn', d => this.addPlane(d.plane));
    b.on('explosion', d => this.fx.explosion(d.kind, this.rel(d.pos), d.vel, d.pos.distanceTo(this.camPos), this.origin));
    b.on('hit', d => this.fx.hit(this.rel(d.pos), d.vel)); b.on('dust', d => { if (d.pos.distanceTo(this.camPos) < 6000) this.fx.dust(this.rel(d.pos), d.water); });
    b.on('flak', d => { v.copy(d.pos).sub(this.origin); this.flash.push({ p: v.clone(), t: 0.06 }); });
    b.on('blackout', () => { RU.uPower.value = 0; }); b.on('building', d => this.scenery.collapse(d.q));
    b.on('damage', d => { if (d.p === this.sim.player) { this.hitFlash = 1; this.fx.shake = Math.max(this.fx.shake, 0.6); } });
    b.on('launch', d => { if (d.m.owner === this.sim.player) this.missileCam ??= d.m; if (d.m.typeId === 'hawk' || d.m.typeId === 'crotale') for (let i = 0; i < 40; i++) this.fx.dust(this.rel(d.m.pos), false); });
    b.on('kill', d => {
      const p = d.p as Plane, vis = this.planes.get(p.id); if (!vis) return; vis.root.visible = false; const pos = this.rel(p.pos), boost = d.by === 'terrain' ? 0.12 : 0.75;
      for (const e of blueprint(p.typeId, this.q.detail * 0.55).debris()) { const m = new THREE.Mesh(e.g, vis.mats[e.ch]); m.quaternion.copy(p.quat); v.copy(e.c).applyQuaternion(p.quat); const out = v.clone().normalize().multiplyScalar(14 + Math.random() * 30); if (d.by === 'terrain') out.y = Math.abs(out.y) + 18; this.fx.addDebris(m, v.add(pos), out.add(w.copy(p.vel).multiplyScalar(boost)), 1, 7 + Math.random() * 4, true); }
      for (const m of Object.values(vis.mats)) m.uniforms.uDamage.value = 1.3; if (p === this.sim.player) { this.deathPos.copy(p.pos); this.hitFlash = 1; }
    });
    b.on('unit-lost', d => { const u = this.units.find(e => e.g === d.g); if (!u) return; u.dead = true; for (const m of Object.values(u.mats)) { m.uniforms.uDamage.value = 2.2; m.uniforms.uGain.value = 0.55; } u.m.group.rotation.z = (Math.random() - 0.5) * 0.3; u.m.group.scale.y = 0.62; });
  }

  private rebase() { const c = this.war ? this.camPos : this.sim.player.pos; if (c.distanceTo(this.origin) < 4000) return; const n = c.clone().round(), d = n.clone().sub(this.origin); this.origin.copy(n); this.fx.shift(d); for (const p of this.planes.values()) p.shift(d); for (const m of this.missiles.values()) m.trail.shift(d); this.war?.shift(d); for (const t of this.decoys.values()) t.shift(d); }
  /** پیش از شروع، تکه‌های نزدیک زمین آماده می‌شوند */
  preload() { if (this.war) { this.updateCamera(this.sim.player, this.sim.player.pos, this.sim.player.quat, 0); } else this.camPos.copy(this.sim.player.pos); this.terrain.update(this.camPos, this.origin); this.scenery.update(this.camPos, this.origin); return this.terrain.pending + this.scenery.pending; }

  private updateCamera(p: Plane, pos: THREE.Vector3, quat: THREE.Quaternion, dt: number) {
    if (this.war) { this.war.camera(dt); this.active = 'war'; return; }
    const cam = this.engine.camera, dead = !p.alive, sh = this.fx.shake * this.shakeScale, t = G.uTime.value; let fov = 62;
    if (this.missileCam && !this.missileCam.alive) { this.mcHold += dt; if (this.mcHold > 1.6) { this.missileCam = null; this.mcHold = 0; } }
    // شتاب صاف‌شده: دوربین بیرونی مثل بازوی فنری از هواپیما عقب می‌ماند؛ نزدیک زمین و کوه هوا ناآرام‌تر است
    if (dt > 0) { v.copy(p.vel).sub(this.pv).divideScalar(Math.max(dt, 1 / 120)); if (v.length() > 160) v.setLength(160); this.acc.lerp(v, 1 - Math.exp(-dt * 9)); this.pv.copy(p.vel); this.lag.lerp(v.copy(this.acc).multiplyScalar(-0.042).clampLength(0, 4.2), 1 - Math.exp(-dt * 4)); const low = clamp(1 - (pos.y - this.sim.hf.ground(pos.x, pos.z)) / 900); this.rough = damp(this.rough, (0.12 + 0.88 * low * low) * smooth(110, 330, p.speed) * (0.55 + 0.45 * Math.sin(t * 0.7) * Math.sin(t * 1.9 + 2)), 2, dt); }
    let mode = this.mode; if (mode === 'missile' && !this.missileCam) mode = this.prevMode === 'missile' ? 'chase' : this.prevMode; if (dead) mode = 'cinematic';
    const tgt = this.lookTarget && p.target?.alive ? p.target : null;
    if (mode === 'cockpit') {
      if (tgt) { v.copy(tgt.pos).sub(pos).normalize().applyQuaternion(q.copy(quat).invert()); this.head.yaw = damp(this.head.yaw, clamp(Math.atan2(-v.x, -v.z), -2.5, 2.5), 9, dt); this.head.pitch = damp(this.head.pitch, clamp(Math.asin(v.y), -0.9, 1.4), 9, dt); }
      else if (!this.freeLook) { this.head.yaw = damp(this.head.yaw, 0, 8, dt); this.head.pitch = damp(this.head.pitch, -this.seeThrough * 0.55, 8, dt); }
      const free = tgt || this.freeLook ? 0 : 1, pull = clamp((p.g - 1.6) / 7);                    // نگاه خلبان کمی به داخل گردش می‌رود و سر با جی پایین می‌نشیند
      this.lean = damp(this.lean, free * pull * 0.11, 3.5, dt); this.tilt = damp(this.tilt, free * clamp(p.rate.z * 0.035, -0.07, 0.07), 5, dt); this.headQuat.setFromEuler(new THREE.Euler(this.head.pitch + this.lean, this.head.yaw, this.tilt, 'YXZ'));
      v.set(-p.rate.z * 0.011 - p.beta * 0.05, -(p.g - 1) * 0.0068, clamp(this.acc.dot(w.set(0, 0, -1).applyQuaternion(quat)) * 0.0022, -0.03, 0.03) + p.ab * 0.008); for (let k = 0; k < 2; k++) { const h = Math.min(dt, 0.05) / 2; this.bobV.addScaledVector(w.copy(v).sub(this.bob), 150 * h).multiplyScalar(Math.exp(-h * 13)); this.bob.addScaledVector(this.bobV, h); }
      this.camPos.set(0, 0.98, -3.75).applyQuaternion(quat).add(pos); this.camQuat.copy(quat).multiply(this.headQuat);
      fov = 61 + p.ab * 2 + smooth(140, 430, p.speed) * 5; const rumble = (p.ab * 0.0009 + this.rough * 0.0015 + smooth(0.18, 0.4, p.alpha) * 0.004 + smooth(0.9, 0.98, p.mach) * (1 - smooth(0.98, 1.06, p.mach)) * 0.003 + (p.firing && !p.gunLocked && p.rounds > 0 ? 0.0022 : 0) + sh * 0.012) * this.shakeScale;
      q.setFromEuler(new THREE.Euler(Math.sin(t * 71) * rumble + Math.sin(t * 43) * rumble, Math.sin(t * 57 + 1) * rumble, Math.sin(t * 38) * rumble * 1.5)); this.camQuat.multiply(q);
      this.engine.cockpitCam.position.copy(this.bob).add(v.set(Math.sin(t * 61) * rumble * 0.7, Math.sin(t * 83) * rumble * 0.7, 0)); this.engine.cockpitCam.quaternion.copy(this.headQuat);
    } else if (mode === 'chase') {
      if (tgt) v.copy(tgt.pos).sub(pos).normalize(); else if (this.freeLook) v.set(0, 0, -1).applyEuler(new THREE.Euler(this.head.pitch, this.head.yaw, 0, 'YXZ')).applyQuaternion(q.setFromAxisAngle(Y, Math.atan2(-p.vel.x, -p.vel.z))); else { v.copy(this.aim).lerp(w.copy(p.vel).normalize(), 0.35).normalize(); this.head.yaw = this.head.pitch = 0; }
      this.look.lerp(v, 1 - Math.exp(-dt * (tgt || this.freeLook ? 9 : 5.5))).normalize(); if (Math.abs(this.look.y) > 0.985) this.look.y *= 0.985, this.look.normalize();
      const D = 23 + p.ab * 3.5 + smooth(150, 420, p.speed) * 3; w.set(0, 1, 0).applyQuaternion(quat); this.camPos.copy(pos).addScaledVector(this.look, -D).addScaledVector(Y, 4.6).addScaledVector(w, 1.2).add(this.lag);
      this.upv.lerp(v2.set(0, 1, 0).lerp(w, 0.3).normalize(), 1 - Math.exp(-dt * 3.2)).normalize(); cam.up.copy(this.upv); m4.lookAt(ZERO, this.look, cam.up); this.camQuat.setFromRotationMatrix(m4); fov = 57 + p.ab * 5 + smooth(140, 430, p.speed) * 9;
      q.setFromEuler(new THREE.Euler(Math.sin(t * 47) * sh * 0.02, Math.sin(t * 39 + 2) * sh * 0.02, Math.sin(t * 31) * sh * 0.02 + (p.ab * 0.0007 + this.rough * 0.0016) * Math.sin(t * 66) * this.shakeScale)); this.camQuat.multiply(q);
    } else if (mode === 'orbit') {
      const a = this.orbit; w.copy(p.vel).setY(0).normalize(); v2.crossVectors(w, Y); this.camPos.copy(pos).addScaledVector(w, Math.cos(a.yaw) * a.dist * Math.cos(a.pitch)).addScaledVector(v2, Math.sin(a.yaw) * a.dist * Math.cos(a.pitch)).addScaledVector(Y, Math.sin(a.pitch) * a.dist); m4.lookAt(this.camPos, v.copy(pos).addScaledVector(v3b.crossVectors(v2.copy(pos).sub(this.camPos).normalize(), Y), a.shift), Y); this.camQuat.setFromRotationMatrix(m4); fov = 42;
    } else if (mode === 'missile') {
      const m = this.missileCam!; v.set(0, 0, -1).applyQuaternion(m.quat); if (m.alive) this.camPos.copy(m.pos).addScaledVector(v, -9).addScaledVector(Y, 2); m4.lookAt(this.camPos, w.copy(m.alive ? m.pos : m.tpos).addScaledVector(v, 30), Y); q.setFromRotationMatrix(m4); this.camQuat.slerp(q, 1 - Math.exp(-dt * 14)); fov = 58;
    } else {
      const focus = dead ? this.deathPos : pos; this.cineT -= dt;
      if (this.cineT <= 0 || (!dead && this.cine.distanceTo(focus) > 650)) { this.cineT = dead ? 99 : 7; v.copy(p.vel).normalize(); w.crossVectors(v, Y).normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1); if (dead) this.cine.copy(this.camPos).lerp(focus, 0.1).addScaledVector(Y, 12); else this.cine.copy(pos).addScaledVector(p.vel, 1.3).addScaledVector(w, 32 + Math.random() * 40).addScaledVector(Y, Math.random() * 26 - 6); this.cine.y = Math.max(this.cine.y, this.sim.hf.ground(this.cine.x, this.cine.z) + 6); }
      this.camPos.copy(this.cine); m4.lookAt(this.camPos, focus, Y); this.camQuat.setFromRotationMatrix(m4); fov = clamp(4200 / Math.max(60, this.camPos.distanceTo(focus)), 14, 60); q.setFromEuler(new THREE.Euler(Math.sin(t * 47) * sh * 0.015, Math.sin(t * 39) * sh * 0.015, 0)); this.camQuat.multiply(q);
    }
    if (mode !== 'cockpit') this.camPos.y = Math.max(this.camPos.y, this.sim.hf.ground(this.camPos.x, this.camPos.z) + 3);
    this.active = mode; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = mode === 'cinematic' ? fov : damp(cam.fov, fov, 6, dt); cam.updateProjectionMatrix(); }
    cam.position.copy(this.camPos).sub(this.origin); cam.quaternion.copy(this.camQuat); cam.updateMatrixWorld();
  }
  private pv = new THREE.Vector3(); private acc = new THREE.Vector3(); private lag = new THREE.Vector3(); private upv = new THREE.Vector3(0, 1, 0); private bobV = new THREE.Vector3(); private lean = 0; private tilt = 0; private rough = 0;
  active: CameraMode = 'cockpit'; orbit = { yaw: 0.6, pitch: 0.3, dist: 30, shift: 0 };

  /** alpha سهم درون‌یابی بین دو گام شبیه‌سازی */
  frame(alpha: number, dt: number, paused: boolean) {
    const s = this.sim, pl = s.player, simDt = paused ? 0 : dt; G.uTime.value += simDt; this.rebase(); const O = this.origin, L = s.time;
    ipos.lerpVectors(pl.ppos, pl.pos, alpha); iquat.slerpQuaternions(pl.pquat, pl.quat, alpha); this.updateCamera(pl, ipos, iquat, dt);
    this.fx.group.userData.cam = this.engine.camera.position; const B = this.fx.beams; B.begin();
    for (const p of s.planes) {
      const vis = this.planes.get(p.id); if (!vis) continue; if (!p.alive || this.war) { vis.root.visible = false; continue; } vis.root.visible = true;
      const pos = tp.lerpVectors(p.ppos, p.pos, alpha), qt = tq.slerpQuaternions(p.pquat, p.quat, alpha), d = pos.distanceTo(this.camPos); vis.root.position.copy(pos).sub(O); vis.root.quaternion.copy(qt); if (p === pl && this.active !== 'orbit' && this.active !== 'cockpit') { const k = this.rough * 0.011 + smooth(0.2, 0.42, p.alpha) * 0.012, t = G.uTime.value; vis.root.quaternion.multiply(q.setFromEuler(eul.set(Math.sin(t * 7.3) * Math.sin(t * 2.9) * k, 0, Math.sin(t * 5.1 + 1) * Math.sin(t * 3.3) * k * 1.8, 'XYZ'))); }
      const far = p === pl ? 1 : 1 + clamp((d - 500) / 2600) * 1.3; vis.root.scale.setScalar(far); const ck = p === pl && this.active === 'cockpit'; vis.pose(p, d / far, ck); if (!paused) vis.effects(p, this.fx, O, vis.root.position, qt, d, ck);
    }
    this.scene?.();
    for (const u of this.units) {
      if (this.war) { u.m.group.visible = !this.war.hides(u.g); u.m.group.scale.setScalar(this.war.mode === 'map' ? clamp(w.copy(u.g.pos).sub(this.camPos).length() / 2600, 1, 5) : 1); if (u.dead) u.m.group.scale.y *= 0.62; } else if (!u.m.group.visible || u.m.group.scale.x !== 1) { u.m.group.visible = true; u.m.group.scale.set(1, u.dead ? 0.62 : 1, 1); }
      u.m.group.position.copy(u.g.pos).sub(O); u.m.group.position.y = s.hf.ground(u.g.pos.x, u.g.pos.z) - O.y; if (u.dead) { if (Math.random() < simDt * 14) this.fx.sparkTrail(v.copy(u.m.group.position).addScaledVector(Y, 2), w.set(4, 14, 2), 2, 3); continue; }
      const S = s.sams.find(q => q.radar === u.g || q.launchers.includes(u.g)); if (u.g.vel.lengthSq() > 1) { const n = tn.set(s.hf.ground(u.g.pos.x - 4, u.g.pos.z) - s.hf.ground(u.g.pos.x + 4, u.g.pos.z), 8, s.hf.ground(u.g.pos.x, u.g.pos.z - 4) - s.hf.ground(u.g.pos.x, u.g.pos.z + 4)).normalize(); u.m.group.quaternion.setFromUnitVectors(Y, n).multiply(q.setFromAxisAngle(Y, u.g.heading)); if (Math.random() < simDt * 9 && u.m.group.position.distanceTo(this.engine.camera.position) < 3500) this.fx.dust(v.copy(u.m.group.position), false); }
      if (u.g.role === 'aaa') { const a = u.g.aim, yaw = Math.atan2(-a.x, -a.z) - u.g.heading; rotatePart(u.m, 'turret', yaw); rotatePart(u.m, 'antenna', L * 5); u.m.parts.get('guns')?.mesh.quaternion.setFromEuler(eul.set(Math.asin(clamp(a.y, -0.1, 1)), yaw, 0, 'YXZ')); }
      if (u.g.role === 'radar') rotatePart(u.m, 'antenna', (S?.track ?? 0) >= 1 ? Math.atan2(-(ipos.x - u.g.pos.x), -(ipos.z - u.g.pos.z)) - u.g.heading : L * 1.9);
      if (u.g.role === 'launcher') { v.copy(ipos).sub(u.g.pos); const tr = (S?.track ?? 0) > 0.4; const e = u.m.parts.get('rails')!.mesh, yaw = tr ? Math.atan2(-v.x, -v.z) - u.g.heading : Math.sin(L * 0.2 + u.g.id) * 0.8, el = tr ? clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), 0.25, 1.2) : 0.35; eul.set(el, yaw, 0, 'YXZ'); e.quaternion.slerp(q.setFromEuler(eul), 1 - Math.exp(-simDt * 2)); u.missiles.forEach((m, i) => { m.visible = i < u.g.rails; }); }
    }
    const seen = new Set<number>();
    for (const m of s.missiles) {
      seen.add(m.id); let e = this.missiles.get(m.id); if (!e) { const T = missileType(m), mesh = new THREE.Mesh(T.length > 4 ? hawkGeo() : m.typeId === 'spear3' ? spearGeo() : missileGeo(), m.side === 'own' ? this.mOwn : this.mFoe); this.engine.world.add(mesh); e = { mesh, trail: new Trail(this.fx, TRAIL.missile) }; this.missiles.set(m.id, e); }
      const pos = tp.lerpVectors(m.ppos, m.pos, alpha), d = pos.distanceTo(this.camPos); e.mesh.position.copy(pos).sub(O); e.mesh.quaternion.copy(m.quat); e.mesh.scale.setScalar(1 + clamp((d - 100) / 1500) * 2.5);
      v.set(0, 0, 1.6).applyQuaternion(m.quat).add(e.mesh.position); e.trail.emit(v, m.burning); if (m.burning) { const f = 0.8 + Math.random() * 0.4; B.glow(v, 2.4 * f, 1.6 * f, 0.95 * f, 0.45 * f); w.set(0, 0, 7 * f).applyQuaternion(m.quat).add(v); B.beam(w, v, 0.35, 1.5, 0.7, 0.2); }
    }
    for (const [id, e] of this.missiles) if (!seen.has(id)) { this.engine.world.remove(e.mesh); this.missiles.delete(id); }
    const ds = new Set<number>();
    for (const d of s.decoys) { ds.add(d.id); v.lerpVectors(d.ppos, d.pos, alpha).sub(O); if (d.chaff) { if (d.age < 0.05 || Math.random() < 0.5) for (let i = 0; i < 3; i++) this.fx.particles.add(v, w.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26).add(d.vel), 1.4, 2.5, 2, 0.05, 0.03, 1, 0.5, 0.75, 0.85); continue; } let t = this.decoys.get(d.id); if (!t) this.decoys.set(d.id, t = new Trail(this.fx, TRAIL.flare)); t.emit(v); const k = clamp(1.4 - d.age / d.life) * (0.8 + Math.random() * 0.4) * lerp(0.5, 1, this.flashScale); B.glow(v, 3.2, 1.7 * k, 1.25 * k, 0.6 * k); }
    for (const id of this.decoys.keys()) if (!ds.has(id)) this.decoys.delete(id);
    for (const b of s.bullets) if (b.alive) { v.lerpVectors(b.ppos, b.pos, alpha).sub(O); w.copy(b.vel).multiplyScalar(-Math.min(0.016, b.age)).add(v); if (b.side === 'own') B.beam(w, v, 0.09, 1.6, 1.25, 0.45); else if (b.owner) B.beam(w, v, 0.09, 1.7, 0.5, 0.3); else { w.copy(b.vel).multiplyScalar(-Math.min(0.03, b.age)).add(v); B.beam(w, v, 0.22, 1.9, 0.75, 0.22); } }
    if (pl.alive && pl.firing && !pl.gunLocked && pl.rounds > 0 && this.active !== 'cockpit') { v.set(-0.9, 0.5, -4.4).applyQuaternion(iquat).add(ipos).sub(O); B.glow(v, 1.6 * Math.random() + 0.6, 1.5, 1.1, 0.5); }
    for (const f of this.flash) { B.glow(f.p, 2.6, 2.4, 1.5, 0.55); f.t -= simDt; } this.flash = this.flash.filter(f => f.t > 0);
    // ذرات معلق نزدیک دوربین: حس سرعت
    if (!paused && this.active !== 'cinematic' && this.active !== 'orbit' && !this.war && pl.speed > 120) for (let i = 0; i < 3; i++) { v.set((Math.random() - 0.5) * 160, (Math.random() - 0.5) * 100, -170 - Math.random() * 60).applyQuaternion(this.camQuat).add(this.engine.camera.position); B.beam(v, w.copy(pl.vel).multiplyScalar(-0.012).add(v), 0.02, 0.08, 0.13, 0.16); }
    this.war?.frame(simDt, alpha); B.end(); this.fx.update(simDt, O); this.terrain.update(this.camPos, O); this.scenery.update(this.camPos, O); this.sky.update(O, this.camPos); RU.uOrigin.value.copy(O); const me = this.planes.get(pl.id); if (this.shadow && me) this.shadow.render(this.engine.renderer, this.engine.world, me.root.position, pl.alive && this.active !== 'cockpit' && !this.war);
    const gr = this.engine.grade.uniforms; this.black = damp(this.black, pl.alive ? smooth(6.6, 9.4, pl.g) * 0.62 : 0, pl.g > 6 ? 0.55 : 1.6, simDt); this.red = damp(this.red, pl.alive ? smooth(-1.4, -3, pl.g) : 0, 2, simDt); this.hitFlash *= Math.exp(-simDt * 3.5); const demo = this.active === 'orbit' || this.war ? 0 : 1; gr.uBlack.value = this.black * demo; gr.uRed.value = this.red * demo; gr.uHit.value = this.hitFlash * this.flashScale;
  }
  /** اثرهای ضربه و جی از تصویر پاک می‌شوند (بعد از پرش به نتیجه) */
  calm() { this.hitFlash = this.red = this.black = 0; }
  private flash: { p: THREE.Vector3; t: number }[] = [];
  private mOwn: WireMat; private mFoe: WireMat;

  /** دوربین هدف‌گیری: رندر دوم و واقعی همان صحنه با بزرگ‌نمایی، نه تصویر ثابت */
  renderTgp(dt: number) {
    if ((this.tgpT -= dt) > 0) return; this.tgpT = 1 / this.q.tgpHz - 0.002; const T = this.tgp, s = this.sim, p = s.player, tg = p.target?.alive ? p.target : null, R = this.engine.renderer;
    v.set(0, -1.1, -5).applyQuaternion(iquat).add(ipos); if (T.point) T.pos.copy(T.point); else if (tg) T.pos.copy(tg.pos); else { w.set(0, -0.09, -1).applyQuaternion(iquat).normalize(); const d = s.hf.ray(v, w, 14000) ?? 9000; T.pos.lerp(ipos.clone().addScaledVector(w, d), 0.35); } T.locked = !!(T.point || tg);
    T.dist = T.pos.distanceTo(v); const fov = [14, 4, 1][T.zoom]; T.fov += (fov - T.fov) * 0.25; const c = this.tgpCam; c.fov = T.fov; c.position.copy(v).sub(this.origin); m4.lookAt(v, T.pos, w.set(0, 1, 0)); c.quaternion.setFromRotationMatrix(m4); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const own = this.planes.get(p.id)!.root, was = own.visible, U = this.terrain.material.uniforms, d0 = U.uD0.value, px = G.uPx.value, fog = G.uFog.value, st = R.getRenderTarget(); own.visible = false; U.uD0.value = d0 * 0.55 * Math.tan(0.52) / Math.tan(T.fov * Math.PI / 360); G.uPx.value = 1; G.uFog.value = fog * 0.35; G.uThermal.value = T.thermal ? 1 : 0;
    const ground = !tg || tg.kind === 'ground'; this.fx.trails.mesh.visible = !ground; R.setRenderTarget(this.tgpRT); R.clear(); R.render(this.engine.world, c); R.setRenderTarget(st);
    this.fx.trails.mesh.visible = true; own.visible = was; U.uD0.value = d0; G.uPx.value = px; G.uFog.value = fog; G.uThermal.value = 0;
  }
  cycleCamera() { const o: CameraMode[] = this.missileCam ? ['cockpit', 'chase', 'cinematic', 'missile'] : ['cockpit', 'chase', 'cinematic']; this.prevMode = this.mode; this.mode = o[(o.indexOf(this.mode) + 1) % o.length]; this.cineT = 0; this.look.copy(this.aim); }
  dispose() { this.terrain.dispose(); this.sky.dispose(); this.scenery.dispose(); this.fx.dispose(); this.tgpRT.dispose(); this.shadow?.dispose(); this.engine.world.clear(); }
}
const ZERO = new THREE.Vector3(), m4 = new THREE.Matrix4(), ipos = new THREE.Vector3(), iquat = new THREE.Quaternion(), tp = new THREE.Vector3(), tq = new THREE.Quaternion(), eul = new THREE.Euler(), tn = new THREE.Vector3();
