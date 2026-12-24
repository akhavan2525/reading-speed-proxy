import { Vector3 } from 'three';
import { Bus } from '../core/events';
import { createRng, type Rng } from '../core/rng';
import { clamp, DEG, G0, interceptTime, v3 } from '../core/math';
import { createHeightfield, type Heightfield } from '../world/heightfield';
import { stepPlane } from '../flight/physics';
import { steer, escapeClearance, escapeDir } from '../flight/autopilot';
import { GUNS, COUNTERMEASURE, MISSILES } from '../data/weapons';
import { DEFENSE, STRUCTURES } from '../data/defense';
import { LOADOUTS } from '../data/arsenal';
import { MISSION, type SiteDef } from '../data/mission';
import type { Difficulty } from '../data/difficulty';
import { createPlane, newId, STORE_SLOTS, type Plane, type Target, type GroundUnit, type Missile, type Decoy, type Bullet, type Building } from './entities';
import { createMissile, stepMissile, missileType, type MissileEnv } from './missile';
import { SamSystem } from './sam';
import { Flak } from './flak';
import { MissionDirector } from './mission';
import { Pilot } from '../ai/pilot';

const F = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
export type Status = 'play' | 'dying' | 'win' | 'lose';
type GunId = keyof typeof GUNS;

/** کل وضعیت یک مأموریت، بدون هیچ وابستگی به تصویر یا صدا. برای همین بدون پنجره هم آزمایش می‌شود. */
export class Sim implements MissileEnv {
  bus = new Bus(); rng: Rng; hf: Heightfield; time = 0; status: Status = 'play'; reason = ''; alerted = false; endT = 0;
  planes: Plane[] = []; pilots = new Map<number, Pilot>(); missiles: Missile[] = []; decoys: Decoy[] = []; ground: GroundUnit[] = []; buildings: Building[] = [];
  bullets: Bullet[] = Array.from({ length: 900 }, () => ({ alive: false, side: 'own', pos: v3(), ppos: v3(), vel: v3(), age: 0, gun: 'gau22', owner: null }));
  player: Plane; sams: SamSystem[] = []; flak: Flak; director: MissionDirector; gcas = false;
  /** قفل خودکار: هر هدفی که دماغه رویش برود انتخاب و قفل می‌شود. با T و G می‌شود دستی انتخاب کرد. */
  autoLock = false; private hold = 0; private autoT = 0; private wasLocked = false;
  stats = { shots: 0, hits: 0, airKills: 0, aceKills: 0, groundScore: 0, civilians: 0, damageTaken: 0, missilesFired: 0, missilesHit: 0, dodged: 0 };
  private bi = 0; private grid = new Map<string, Building[]>();

  constructor(public diff: Difficulty, seed = MISSION.seed, loadout = LOADOUTS.heavy) {
    this.rng = createRng(seed); this.hf = createHeightfield(MISSION.terrain);
    const S = MISSION.start; this.player = createPlane('f35', 'own', v3(S.x, S.y, S.z), S.heading, S.speed); this.planes.push(this.player);
    this.player.useFuel = diff.limited; this.player.external = loadout.external; this.player.internal = loadout.internal; this.player.missiles = loadout.external + loadout.internal; this.player.agm = loadout.agm;
    MISSION.sites.forEach((d, i) => this.buildSite(d, i)); this.buildConvoy(); this.flak = new Flak(this); this.buildTown();
    this.director = new MissionDirector(this);
    if (!MISSION.strike) this.patrol(diff.enemies);
  }
  /** گشتی‌های دشمن. در مأموریت ترکیبی بعد از حملهٔ موشکی و به تعداد باقی‌مانده بلند می‌شوند */
  patrol(n: number) {
    for (let i = 0; i < n; i++) {
      const P = MISSION.patrol, an = i * Math.PI, e = this.addEnemy(v3(P.x + Math.cos(an) * P.r, P.alt + i * 120, P.z + Math.sin(an) * P.r), 90, this.diff.skill, i); this.bus.emit('spawn', { plane: e });
    }
  }
  private addEnemy(pos: Vector3, hdg: number, skill: number, slot: number) {
    const e = createPlane('mig29', 'enemy', pos, hdg, 230); e.pos.y = Math.max(e.pos.y, this.hf.ground(pos.x, pos.z) + 500); e.ppos.copy(e.pos); e.useFuel = false;
    this.planes.push(e); this.pilots.set(e.id, new Pilot(e, skill, slot, this)); return e;
  }
  spawnAce() {
    const R = MISSION.reinforcement, e = this.addEnemy(v3(R.x, R.alt, R.z), 90, clamp(this.diff.skill + 0.28), 0);
    e.ace = true; e.name = 'تک‌خال'; e.flares += 12; this.bus.emit('spawn', { plane: e });
  }
  private unit(role: GroundUnit['role'], x: number, z: number, site: number, model: string, tag: string, d: { name: string; hp: number; radius: number; height: number; heat: number; score: number }): GroundUnit {
    const u: GroundUnit = { id: newId(), kind: 'ground', role, site, model, tag, name: d.name, side: 'enemy', alive: true, pos: v3(x, this.hf.ground(x, z) + d.height * 0.35, z), vel: v3(), radius: d.radius, heat: d.heat, hp: d.hp, maxHp: d.hp,
      heading: this.rng() * 6.28, rails: 0, reload: 0, aim: v3(0, 0.6, 1).normalize(), score: d.score };
    this.ground.push(u); return u;
  }
  private buildSite(d: SiteDef, i: number) {
    const at = (o: number[]) => [d.x + o[0], d.z + o[1], i] as const, tag = d.tag ?? '';
    if (d.system && d.radar) {
      const D = DEFENSE[d.system], P = D.parts, k = d.system === 'hawk' ? '' : d.system + '-', radar = this.unit('radar', ...at(d.radar), k + 'radar', tag, P.radar), cmd = d.command ? this.unit('command', ...at(d.command), 'command', '', P.command) : null;
      const ls = (d.launchers ?? []).map(o => this.unit('launcher', ...at(o), k + 'launcher', '', P.launcher)); ls.forEach(l => { l.rails = D.railCount; }); this.sams.push(new SamSystem(this, D, radar, cmd, ls));
    }
    for (const q of d.depots ?? []) this.unit('depot', ...at(q.at), 'depot', q.tag ?? '', { ...STRUCTURES.depot, name: q.name ?? STRUCTURES.depot.name });
    for (const o of d.tanks ?? []) this.unit('tank', ...at(o), 'tank', '', STRUCTURES.tank); for (const o of d.aaa ?? []) this.unit('aaa', ...at(o), 'aaa', '', STRUCTURES.aaa);
    for (const q of d.hangars ?? []) this.unit('hangar', ...at(q.at), 'hangar', q.tag ?? '', STRUCTURES.hangar).heading = 0; if (d.power) this.unit('power', ...at(d.power), 'power', 'power', STRUCTURES.power).heading = 0.2;
    if (d.tower) this.unit('tower', ...at(d.tower.at), 'tower', d.tower.tag ?? '', STRUCTURES.tower);
  }
  private convoy: { u: GroundUnit; z: number }[] = [];
  private buildConvoy() {
    const C = MISSION.convoy; if (!C) return;
    for (let i = 0; i < C.n; i++) { const gun = i === 1 || i === C.n - 1, z = C.from + i * 34, x = this.hf.roadX(z), u = this.unit(gun ? 'aaa' : 'truck', x, z, -1, gun ? 'spaag' : 'truck', C.tag, gun ? STRUCTURES.spaag : STRUCTURES.truck); this.convoy.push({ u, z }); }
    this.stepConvoy(0);
  }
  /** چند متر تا رسیدن ستون به شهر مانده */
  get convoyLeft() { const C = MISSION.convoy, l = this.convoy.filter(c => c.u.alive); return C && l.length ? Math.min(...l.map(c => c.z)) - C.to : 1e9; }
  private stepConvoy(dt: number) {
    const C = MISSION.convoy; if (!C) return; let lead = 1e9;                                                  // ماشین سوخته راه را نمی‌بندد؛ بقیه از کنارش می‌گذرند
    for (const c of this.convoy) { if (!c.u.alive) continue; const v = Math.min(C.speed, Math.max(0, (c.z - lead - 24)) * 0.8); if (lead > 1e8 || v > 0.2) c.z -= (lead > 1e8 ? C.speed : v) * dt; lead = c.z;
      const x = this.hf.roadX(c.z), x2 = this.hf.roadX(c.z - 12), y = this.hf.ground(x, c.z); c.u.vel.set((x2 - x), this.hf.ground(x2, c.z - 12) - y, -12).setLength(C.speed); c.u.pos.set(x, y + 1.6, c.z); c.u.heading = Math.atan2(-c.u.vel.x, -c.u.vel.z) + Math.PI / 2; }
  }
  /** سامانهٔ اصلی مأموریت */
  get sam() { return this.sams[0]; }
  /** خطرناک‌ترین رادار در این لحظه؛ برای هشدارها */
  get threat() { const live = this.sams.filter(s => !s.blind); return live.sort((a, b) => (b.track + (b.sees ? 1 : 0) + (b.inRange ? 0.1 : 0)) - (a.track + (a.sees ? 1 : 0) + (a.inRange ? 0.1 : 0)))[0] ?? this.sams[0]; }
  private buildTown() {
    const T = MISSION.town, r = createRng(MISSION.seed + 7), rot = T.rot, B = T.block, N = Math.ceil(T.r / B);
    const used = new Set<string>();
    for (let i = 0; i < T.count * 6 && this.buildings.length < T.count; i++) {
      const gxi = Math.floor(r.range(-N, N + 1)), gzi = Math.floor(r.range(-N, N + 1)); if (used.has(gxi + ',' + gzi) || (((gxi % 5) + 5) % 5 === 2 && ((gzi % 4) + 4) % 4 === 1 && T.count > 300)) continue; const lx = gxi * B + r.range(-4, 4), lz = gzi * B + r.range(-4, 4);
      const d = Math.hypot(lx, lz); if (d > T.r) continue;
      const x = T.x + lx * Math.cos(rot) - lz * Math.sin(rot), z = T.z + lx * Math.sin(rot) + lz * Math.cos(rot);
      if (Math.abs(this.hf.river(x, z)) < 2.4 || Math.abs(this.hf.road(x, z)) < 34) continue; const g = this.hf.height(x, z); if (g < 3) continue; used.add(gxi + ',' + gzi);
      // مرکز شهر: برج‌ها؛ میانه: آپارتمان؛ حاشیه: خانهٔ شیروانی
      const e = d / T.r, u = r(), big = T.count > 300, kind = u < 0.03 ? 1 : big ? (e < 0.34 ? (u < 0.62 ? 2 : 0) : e < 0.7 ? (u < 0.12 ? 2 : u < 0.55 ? 4 : 0) : u < 0.6 ? 3 : u < 0.75 ? 4 : 0) : e < 0.36 && u < 0.45 ? 2 : e > 0.7 && u < 0.4 ? 3 : 0;
      const h = kind === 2 ? T.tall * r.range(0.42, 1) * (1 - e * 0.7) : kind === 4 ? r.range(18, 34) : kind === 3 ? r.range(8, 12) : kind === 1 ? r.range(16, 24) : r.range(11, 28), k0 = big ? B / 78 : 1;
      const q: Building = { id: this.buildings.length, x, z, y: g - 2, w: (kind === 4 ? r.range(34, 44) : kind === 3 ? r.range(13, 20) : r.range(20, 36)) * k0, d: (kind === 4 ? r.range(22, 28) : kind === 3 ? r.range(11, 16) : r.range(20, 34)) * k0, h, rot, kind, hp: 40 };
      this.buildings.push(q); const k = this.cell(x, z); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k)!.push(q);
    }
  }
  private cell = (x: number, z: number) => Math.floor(x / 100) + ',' + Math.floor(z / 100);
  private buildingAt(p: Vector3, pad = 0): Building | null {
    const T = MISSION.town; if (Math.abs(p.x - T.x) > T.r + 150 || Math.abs(p.z - T.z) > T.r + 150) return null;
    const cx = Math.floor(p.x / 100), cz = Math.floor(p.z / 100);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of this.grid.get((cx + i) + ',' + (cz + j)) ?? [])
      if (Math.hypot(p.x - q.x, p.z - q.z) < Math.max(q.w, q.d) * 0.6 + pad && p.y < q.y + q.h + pad) return q;
    return null;
  }

  agl(p: { pos: Vector3 }) { return p.pos.y - this.hf.ground(p.pos.x, p.pos.z); }
  enemies() { return this.planes.filter(p => p.side === 'enemy' && p.alive); }
  threats() { return this.missiles.filter(m => m.alive && m.target === this.player); }
  radarTracks(t: Target) { return t === this.player && this.sams.some(s => s.tracking()); }
  forward(p: Plane, out: Vector3) { return out.set(0, 0, -1).applyQuaternion(p.quat); }

  // ---------- گام اصلی
  step(dt: number) {
    this.time += dt;
    for (const p of this.planes) { p.ppos.copy(p.pos); p.pquat.copy(p.quat); }
    const pl = this.player;
    if (pl.alive) {
      const was = this.gcas; this.gcas = false;
      if (this.diff.physics !== 'sim') {                                   // کمک پرواز: جلوگیری از برخورد با زمین
        if (escapeClearance(pl, this.hf) < (was ? 90 : 28)) { this.gcas = true; escapeDir(pl, a); steer(pl, a, 4, 1); pl.ctrl.throttle = Math.max(pl.ctrl.throttle, 0.8); }
      }
      if (this.autoLock) this.autoTarget(pl, dt); this.updateLock(pl, dt);
    }
    for (const p of this.planes) {
      if (!p.alive) continue;
      this.pilots.get(p.id)?.step(dt);
      if (!p.alive) continue;
      p.flareCd -= dt; p.gear += clamp((p.gearDown ? 1 : 0) - p.gear, -dt * 0.5, dt * 0.5);
      p.bayTimer -= dt; p.bay += clamp((p.bayTimer > 0 ? 1 : 0) - p.bay, -dt * 2.2, dt * 4);
      if (p.pending && (p.pending.t -= dt) <= 0) this.releaseMissile(p);
      stepPlane(p, dt, p === pl ? this.diff.physics : 'easy', this.rng);
      this.stepGun(p, dt); this.checkCrash(p);
    }
    this.stepConvoy(dt); for (const s of this.sams) s.step(dt); this.flak.step(dt);
    for (const m of this.missiles) if (m.alive) {
      const was = m.target === pl; stepMissile(m, dt, this);
      if (was && m.target !== pl && m.alive && pl.alive) { this.stats.dodged++; this.bus.emit('dodged', { m }); }
    }
    this.stepBullets(dt);
    for (const d of this.decoys) { d.ppos.copy(d.pos); d.age += dt; d.vel.multiplyScalar(Math.exp(-dt * (d.chaff ? 3 : 0.75))); d.vel.y -= (d.chaff ? 1 : 6) * dt; d.pos.addScaledVector(d.vel, dt); if (d.age > d.life) d.alive = false; }
    this.missiles = this.missiles.filter(m => m.alive); this.decoys = this.decoys.filter(d => d.alive);
    if (this.time % 0.1 < dt) for (const s of this.sams) if (!s.blind) s.coverage.update(pl.pos.y, Math.max(2500, s.range || 9000), 6);
    this.director.step(dt);
    if (this.status === 'dying' && (this.endT -= dt) <= 0) { this.status = 'lose'; this.bus.emit('end', { status: 'lose' }); }
  }
  finish(s: 'win' | 'lose', reason = '') { if (this.status !== 'play') return; this.status = s; this.reason = reason; this.bus.emit('end', { status: s }); }

  private checkCrash(p: Plane) {
    if (p.pos.y < this.hf.ground(p.pos.x, p.pos.z) + 2.2) { p.pos.y = this.hf.ground(p.pos.x, p.pos.z) + 1; this.destroyPlane(p, 'terrain'); return; }
    const q = this.buildingAt(p.pos, 3); if (q) { this.destroyPlane(p, 'terrain'); return; }
    if (p !== this.player && this.player.alive && p.pos.distanceTo(this.player.pos) < 9) { this.destroyPlane(p, 'collision'); this.destroyPlane(this.player, 'collision'); }
  }

  // ---------- قفل و موشک
  /** سلاحی که برای این هدف شلیک می‌شود: برای زمین اول موشک هوا به زمین */
  weaponFor(p: Plane, t: Target | null) { const id = t?.kind === 'ground' && p.agm > 0 ? p.type.agm : p.type.missile; return { id, data: MISSILES[id as keyof typeof MISSILES], left: id === p.type.agm ? p.agm : p.missiles }; }
  maxRange(p: Plane, t: Target) { const M = this.weaponFor(p, t).data; return t.kind === 'ground' ? M.groundRange : M.range; }
  /** بعد از شلیک، قفل خودکار آزاد است سراغ هدف بعدی برود */
  release() { this.hold = 0; }
  private autoTarget(p: Plane, dt: number) {
    this.hold -= dt; if ((this.autoT -= dt) > 0) return; this.autoT = 0.1; const cur = p.target; if (cur?.alive && this.hold > 0) return; this.forward(p, F);
    const score = (t: Target) => {                                          // کمتر بهتر؛ بی‌نهایت یعنی نامناسب
      a.copy(t.pos).sub(p.pos); const d = a.length(), max = this.maxRange(p, t) || 1, an = Math.acos(clamp(F.dot(a.divideScalar(d)), -1, 1)); if (an > 24 * DEG || d > max * 1.35 || d < 120) return 1e9;
      const g = t.kind === 'ground' ? t as GroundUnit : null, busy = this.missiles.some(m => m.alive && m.owner === p && m.target === t);
      return (an + 0.05) * (0.6 + d / max) * (g?.tag ? g.tag === this.director.stage ? 0.55 : 0.75 : 1) * (g?.role === 'command' ? 1.4 : 1) * (busy ? 5 : 1);
    };
    let best: Target | null = null, bs = 1e8;
    for (const t of [...this.enemies(), ...this.ground] as Target[]) { if (!t.alive || ['tank', 'power'].includes((t as GroundUnit).role)) continue; const k = score(t); if (k < bs && this.hf.clear(p.pos.x, p.pos.y, p.pos.z, t.pos.x, t.pos.y + 4, t.pos.z)) { bs = k; best = t; } }
    if (!best || best === cur) return; if (cur?.alive && score(cur) < bs * 1.7) return;   // هدف فعلی بی‌دلیل عوض نشود
    p.target = best; p.lock = 0;
  }
  private updateLock(p: Plane, dt: number) {
    const t = p.target, W = this.weaponFor(p, t), M = W.data;
    if (!t || !t.alive || W.left <= 0) { p.lock = 0; this.wasLocked = false; return; }
    a.copy(t.pos).sub(p.pos); const d = a.length(), max = this.maxRange(p, t);
    const ok = d < max && d > M.minRange && Math.acos(clamp(this.forward(p, F).dot(a.divideScalar(d)), -1, 1)) < p.type.sensors.lockCone * DEG && this.hf.clear(p.pos.x, p.pos.y, p.pos.z, t.pos.x, t.pos.y + 4, t.pos.z);
    p.lock = ok ? Math.min(1, p.lock + dt / (M.lockTime * (1.3 - 0.5 * this.diff.aimAssist))) : Math.max(0, p.lock - dt * 2.5);
    if (p.lock >= 1 && !this.wasLocked) this.bus.emit('locked', { t }); this.wasLocked = p.lock >= 1;
  }
  fireMissile(p: Plane, target: Target | null): boolean {
    const W = this.weaponFor(p, target); if (!p.alive || W.left <= 0 || p.pending) return false;
    const slots = STORE_SLOTS[p.typeId], agm = W.id === p.type.agm, fromBay = agm || p.external <= 0; const slot = agm ? p.agm % 4 : fromBay ? p.internal - 1 : p.type.internal + p.external - 1;
    p.pending = { t: fromBay ? 0.32 : 0.02, target, slot: Math.min(slot, slots.length - 1), type: W.id }; if (fromBay) p.bayTimer = 1.3;
    return true;
  }
  private releaseMissile(p: Plane) {
    const { target, slot, type } = p.pending!; p.pending = null;
    if (type === p.type.agm) p.agm--; else if (p.external > 0) p.external--; else p.internal--; p.missiles = p.external + p.internal;
    a.set(...STORE_SLOTS[p.typeId][slot]).applyQuaternion(p.quat).add(p.pos); this.forward(p, F);
    b.copy(p.vel).addScaledVector(c.set(0, -1, 0).applyQuaternion(p.quat), 9);
    if (p === this.player) this.stats.missilesFired++;
    this.launch(createMissile(type, p.side, p, target?.alive ? target : null, a, b, F, this.rng));
  }
  launch(m: Missile) { this.missiles.push(m); this.bus.emit('launch', { m }); if (m.target === this.player) this.director.say(missileType(m).kind === 'ir' ? 'missileAir' : m.typeId === 'hawk' ? 'missileSam' : 'missileCrotale'); }

  detonate(m: Missile, victim: Target | null, dist: number) {
    const T = missileType(m);
    if (dist < 0) { this.bus.emit('explosion', { pos: m.pos.clone(), vel: v3(), kind: 'fizzle' }); return; }
    const onGround = !victim; this.bus.emit('explosion', { pos: m.pos.clone(), vel: victim ? victim.vel.clone().multiplyScalar(0.4) : v3(), kind: onGround || victim!.kind === 'ground' ? 'ground' : 'air' });
    const dmg = T.damage * clamp(1.15 - dist / (T.fuze * 1.5), 0.2, 1);
    if (victim?.kind === 'plane') { if (m.owner === this.player) this.stats.missilesHit++; this.hurtPlane(victim as Plane, dmg, 'missile', m.owner === this.player); }
    else if (victim?.kind === 'ground') { if (m.owner === this.player) this.stats.missilesHit++; this.hurtGround(victim as GroundUnit, dmg); }
    if (onGround || victim?.kind === 'ground') this.splash(m.pos, 24, 45, m.side === 'own', victim);
  }
  private splash(pos: Vector3, r: number, dmg: number, byPlayer: boolean, skip: Target | null = null) {
    for (const g of this.ground) if (g !== skip && g.alive && g.pos.distanceTo(pos) < r + g.radius) this.hurtGround(g, dmg);
    if (byPlayer) { const q = this.buildingAt(pos, r * 0.4); if (q) this.hurtBuilding(q, dmg); }
  }

  // ---------- فلر
  dropFlares(p: Plane) {
    if (p.flares <= 0 || p.flareCd > 0 || !p.alive) return; const C = COUNTERMEASURE; p.flareCd = C.cooldown;
    const n = Math.min(C.perPress, p.flares); p.flares -= n;
    for (let i = 0; i < n + 1; i++) {
      const chaff = i === n, s = i % 2 ? 1 : -1;
      a.set(s * (chaff ? 0 : 26), -22 - this.rng() * 8, 12).applyQuaternion(p.quat); b.set(s * 0.8, -0.8, 5).applyQuaternion(p.quat).add(p.pos);
      const d: Decoy = { id: newId(), kind: 'flare', name: '', side: p.side, chaff, alive: true, radius: 1, heat: 2, pos: b.clone(), ppos: b.clone(), vel: p.vel.clone().multiplyScalar(0.82).add(a), age: 0, life: chaff ? C.chaffLife : C.flareLife };
      this.decoys.push(d); this.bus.emit('decoy', { d });
    }
  }

  // ---------- توپ
  /** نقطهٔ پیش‌بینی: جایی که باید لوله را نشانه رفت تا گلوله به هدف متحرک برسد */
  leadPoint(p: Plane, t: Target, out: Vector3): number | null {
    const g = GUNS[p.type.gun as GunId]; a.copy(t.pos).sub(p.pos); b.copy(t.vel).sub(p.vel); const ti = interceptTime(a, b, g.speed);
    if (ti === null || ti > g.life) return null;
    out.copy(t.pos).addScaledVector(b, ti); out.y += 0.5 * G0 * ti * ti; return ti;
  }
  private stepGun(p: Plane, dt: number) {
    const g = GUNS[p.type.gun as GunId];
    p.gunHeat = clamp(p.gunHeat + (p.firing && !p.gunLocked && p.rounds > 0 ? g.heatUp : -g.heatDown) * dt); if (p.gunHeat >= 1) p.gunLocked = true; if (p.gunHeat < 0.35) p.gunLocked = false;
    if (!p.firing || p.gunLocked || p.rounds <= 0) { p.gunAcc = 0; return; }
    p.gunAcc += dt * g.rate;
    while (p.gunAcc >= 1 && p.rounds > 0) {
      p.gunAcc--; if (p !== this.player || this.diff.limited || p.rounds > 1) p.rounds--; if (p === this.player) { this.stats.shots++; if (!this.diff.limited && p.rounds < 50) p.rounds = p.type.gunRounds; }
      const q = this.bullets[this.bi = (this.bi + 1) % this.bullets.length]; this.forward(p, F);
      if (p === this.player && this.diff.aimAssist > 0) {                // کمک هدف‌گیری: گلوله کمی به سمت نقطهٔ درست می‌رود
        let best: Target | null = null, ba = (0.8 + 2.2 * this.diff.aimAssist) * DEG;
        for (const t of [...this.enemies(), ...this.ground.filter(x => x.alive)]) if (t.pos.distanceTo(p.pos) < 1800 && this.leadPoint(p, t, c) !== null) { const an = F.angleTo(c.sub(p.pos)); if (an < ba) { ba = an; best = t; } }
        if (best) { this.leadPoint(p, best, c); F.lerp(c.sub(p.pos).normalize(), 0.35 + 0.6 * this.diff.aimAssist).normalize(); }
      }
      F.x += (this.rng() - 0.5) * 2 * g.spread; F.y += (this.rng() - 0.5) * 2 * g.spread; F.z += (this.rng() - 0.5) * 2 * g.spread; F.normalize();
      q.alive = true; q.side = p.side; q.age = 0; q.gun = p.type.gun; q.owner = p; q.pos.set(...(g.offset as [number, number, number])).applyQuaternion(p.quat).add(p.pos); q.ppos.copy(q.pos); q.vel.copy(p.vel).addScaledVector(F, g.speed);
      this.bus.emit('shot', { p, pos: q.pos });
    }
  }
  /** گلولهٔ بی‌هواپیما: توپ زمینی */
  shoot(gun: GunId, from: Vector3, dir: Vector3, side: 'own' | 'enemy') {
    const g = GUNS[gun], q = this.bullets[this.bi = (this.bi + 1) % this.bullets.length]; c.copy(dir); c.x += (this.rng() - 0.5) * 2 * g.spread; c.y += (this.rng() - 0.5) * 2 * g.spread; c.z += (this.rng() - 0.5) * 2 * g.spread;
    q.alive = true; q.side = side; q.age = 0; q.gun = gun; q.owner = null; q.pos.copy(from); q.ppos.copy(from); q.vel.copy(c.normalize()).multiplyScalar(g.speed); this.bus.emit('flak', { pos: q.pos, dir: q.vel });
  }
  stepBullets(dt: number) {
    for (const q of this.bullets) {
      if (!q.alive) continue; const g = GUNS[q.gun as GunId];
      q.ppos.copy(q.pos); q.vel.y -= G0 * dt; q.pos.addScaledVector(q.vel, dt); if ((q.age += dt) > g.life) { q.alive = false; continue; }
      for (const p of this.planes) {                                       // پاره‌خط گلوله در برابر کرهٔ هدف، تا گلولهٔ تند رد نشود
        if (!p.alive || p.side === q.side) continue; if (this.segHit(q, p.pos, p.radius * 0.62)) {
          q.alive = false; if (q.owner === this.player) this.stats.hits++; this.bus.emit('hit', { pos: q.pos.clone(), vel: p.vel });
          this.hurtPlane(p, p === this.player ? g.damage * (q.owner ? 0.55 : 0.32) : g.damage, q.owner ? 'gun' : 'flak', q.owner === this.player); break;
        }
      }
      if (!q.alive) continue;
      if (q.side === 'own' && q.pos.y < 1200) for (const u of this.ground) if (u.alive && this.segHit(q, u.pos, u.radius * 0.8)) { q.alive = false; this.stats.hits++; this.bus.emit('hit', { pos: q.pos.clone(), vel: u.vel }); this.hurtGround(u, g.damage); break; }
      if (!q.alive) continue;
      const gy = this.hf.ground(q.pos.x, q.pos.z);
      if (q.pos.y < gy) { q.alive = false; q.pos.y = gy; this.bus.emit('dust', { pos: q.pos.clone(), water: gy <= 0 }); if (q.side === 'own') { for (const u of this.ground) if (u.alive && u.pos.distanceTo(q.pos) < g.splash + u.radius) { this.stats.hits++; this.hurtGround(u, g.damage * 0.6); break; } } }
      else if (q.side === 'own') { const bl = this.buildingAt(q.pos); if (bl) { q.alive = false; this.bus.emit('hit', { pos: q.pos.clone(), vel: this.ground[0].vel }); this.hurtBuilding(bl, g.damage); } }
    }
  }
  private segHit(q: Bullet, center: Vector3, r: number) {
    a.copy(q.pos).sub(q.ppos); b.copy(center).sub(q.ppos); const t = clamp(b.dot(a) / Math.max(1e-6, a.lengthSq())); return b.addScaledVector(a, -t).lengthSq() < r * r;
  }

  // ---------- آسیب
  hurtPlane(p: Plane, dmg: number, by: string, byPlayer: boolean) {
    if (!p.alive || (p === this.player && this.status !== 'play')) return;
    if (p === this.player) { dmg *= this.diff.damage; this.stats.damageTaken += dmg; }
    const before = p.hp; p.hp -= dmg; p.lastHitBy = by;
    if (p.hp <= 0) { this.destroyPlane(p, by, byPlayer); return; }
    if (dmg > 15 || Math.floor(before / 25) !== Math.floor(p.hp / 25)) {
      const r = this.rng(); if (r < 0.3 && !p.dmg.engine) { p.dmg.engine = 1; if (p === this.player) this.director.say('engine'); } else if (r < 0.6) p.dmg.wing = this.rng.sign(); else if (r < 0.8) p.dmg.fuel = 1;
      if (p === this.player) this.director.say('hit', { n: Math.ceil(p.hp) }, false);
    }
    this.bus.emit('damage', { p, dmg });
  }
  destroyPlane(p: Plane, by: string, byPlayer = false) {
    if (!p.alive) return; p.alive = false; p.hp = 0; p.firing = false;
    this.bus.emit('kill', { p, by, byPlayer }); this.bus.emit('explosion', { pos: p.pos.clone(), vel: p.vel.clone().multiplyScalar(by === 'terrain' ? 0.1 : 0.55), kind: by === 'terrain' ? 'crash' : 'plane' });
    if (p === this.player) { this.reason = by; if (this.status === 'play') { this.status = 'dying'; this.endT = 3.4; } return; }
    if (p.ace) this.stats.aceKills++; else this.stats.airKills++; this.director.say(p.ace ? 'aceDown' : 'kill', undefined, false);
  }
  hurtGround(g: GroundUnit, dmg: number) {
    if (!g.alive) return; g.hp -= dmg; if (g.hp > 0) return; g.alive = false; this.stats.groundScore += g.score; if (g.role === 'power') { this.stats.civilians += 2; this.director.say('civilian', undefined, false); }
    this.bus.emit('unit-lost', { g }); this.bus.emit('explosion', { pos: g.pos.clone(), vel: v3(), kind: g.role === 'depot' || g.role === 'tank' ? 'big' : 'ground' });
    if (g.role === 'depot' || g.role === 'tank') this.splash(g.pos, 45, 70, false, g);
  }
  hurtBuilding(q: Building, dmg: number) {
    if (q.hp <= 0) return; q.hp -= dmg; if (q.hp > 0) return; this.stats.civilians++; this.director.say('civilian', undefined, false);
    this.bus.emit('building', { q }); this.bus.emit('explosion', { pos: v3(q.x, q.y + 6, q.z), vel: v3(), kind: 'ground' });
  }

  // ---------- انتخاب هدف
  contacts(): Plane[] { const p = this.player; return this.enemies().filter(e => e.pos.distanceTo(p.pos) < p.type.sensors.range && this.hf.clear(p.pos.x, p.pos.y, p.pos.z, e.pos.x, e.pos.y, e.pos.z)); }
  cycle(kind: 'air' | 'ground') {
    const p = this.player, list: Target[] = kind === 'air' ? this.contacts() : this.ground.filter(g => g.alive && g.role !== 'tank' && g.role !== 'power'); if (!list.length) return false;
    this.forward(p, F); const val = (t: Target) => t.pos.distanceTo(p.pos) * (1 + 1.4 * (1 - F.dot(a.copy(t.pos).sub(p.pos).normalize())));
    if (kind === 'ground' && !list.includes(p.target!)) p.target = list.find(t => (t as GroundUnit).tag === this.director.stage) ?? list.sort((x, y) => val(x) - val(y))[0];
    else { list.sort(kind === 'air' ? (x, y) => val(x) - val(y) : (x, y) => x.id - y.id); p.target = list[(list.indexOf(p.target!) + 1) % list.length]; }
    p.lock = 0; this.hold = 9; return true;
  }
}
