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
import { MISSION } from '../data/mission';
import type { Difficulty } from '../data/difficulty';
import { createPlane, newId, STORE_SLOTS, type Plane, type Target, type GroundUnit, type Missile, type Decoy, type Bullet, type Building } from './entities';
import { createMissile, stepMissile, missileType, type MissileEnv } from './missile';
import { SamSystem } from './sam';
import { CoverageMap } from './radar';
import { MissionDirector } from './mission';
import { Pilot } from '../ai/pilot';

const F = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
export type Status = 'play' | 'dying' | 'win' | 'lose';
type GunId = keyof typeof GUNS;

/** کل وضعیت یک مأموریت، بدون هیچ وابستگی به تصویر یا صدا. برای همین بدون پنجره هم آزمایش می‌شود. */
export class Sim implements MissileEnv {
  bus = new Bus(); rng: Rng; hf: Heightfield; time = 0; status: Status = 'play'; reason = ''; alerted = false; endT = 0;
  planes: Plane[] = []; pilots = new Map<number, Pilot>(); missiles: Missile[] = []; decoys: Decoy[] = []; ground: GroundUnit[] = []; buildings: Building[] = [];
  bullets: Bullet[] = Array.from({ length: 420 }, () => ({ alive: false, side: 'own', pos: v3(), ppos: v3(), vel: v3(), age: 0, gun: 'gau22', owner: null }));
  player: Plane; sam: SamSystem; director: MissionDirector; coverage: CoverageMap; gcas = false;
  stats = { shots: 0, hits: 0, airKills: 0, aceKills: 0, groundScore: 0, civilians: 0, damageTaken: 0, missilesFired: 0, missilesHit: 0, dodged: 0 };
  private bi = 0; private grid = new Map<string, Building[]>();

  constructor(public diff: Difficulty, seed = MISSION.seed, loadout = LOADOUTS.heavy) {
    this.rng = createRng(seed); this.hf = createHeightfield(MISSION.terrain);
    const S = MISSION.start; this.player = createPlane('f35', 'own', v3(S.x, S.y, S.z), S.heading, S.speed); this.planes.push(this.player);
    this.player.useFuel = diff.limited; this.player.external = loadout.external; this.player.internal = loadout.internal; this.player.missiles = loadout.external + loadout.internal;
    this.sam = this.buildSite(); this.buildTown();
    this.coverage = new CoverageMap(this.hf, this.sam.eye);
    this.director = new MissionDirector(this);
    for (let i = 0; i < diff.enemies; i++) {
      const P = MISSION.patrol, an = i * Math.PI;
      this.addEnemy(v3(P.x + Math.cos(an) * P.r, P.alt + i * 120, P.z + Math.sin(an) * P.r), 90, diff.skill, i);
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
  private unit(role: GroundUnit['role'], x: number, z: number, d: { name: string; hp: number; radius: number; height: number; heat: number; score: number }): GroundUnit {
    const u: GroundUnit = { id: newId(), kind: 'ground', role, name: d.name, side: 'enemy', alive: true, pos: v3(x, this.hf.ground(x, z) + d.height * 0.35, z), vel: v3(), radius: d.radius, heat: d.heat, hp: d.hp, maxHp: d.hp,
      heading: this.rng() * 6.28, rails: role === 'launcher' ? 3 : 0, reload: 0, aim: v3(0, 0.6, 1).normalize(), score: d.score };
    this.ground.push(u); return u;
  }
  private buildSite() {
    const s = MISSION.site, L = MISSION.siteLayout, P = DEFENSE.hawk.parts, at = (o: number[]) => [s.x + o[0], s.z + o[1]] as const;
    const radar = this.unit('radar', ...at(L.radar), P.radar), cmd = this.unit('command', ...at(L.command), P.command);
    const ls = L.launchers.map(o => this.unit('launcher', ...at(o), P.launcher));
    this.unit('depot', ...at(L.depot), STRUCTURES.depot); L.tanks.forEach(o => this.unit('tank', ...at(o), STRUCTURES.tank));
    return new SamSystem(this, radar, cmd, ls);
  }
  private buildTown() {
    const T = MISSION.town, r = createRng(MISSION.seed + 7), rot = 0.35;
    for (let i = 0; i < T.count * 3 && this.buildings.length < T.count; i++) {
      const gxi = Math.floor(r.range(-8, 9)), gzi = Math.floor(r.range(-8, 9)); const lx = gxi * 78 + r.range(-9, 9), lz = gzi * 78 + r.range(-9, 9);
      const d = Math.hypot(lx, lz); if (d > T.r) continue;
      const x = T.x + lx * Math.cos(rot) - lz * Math.sin(rot), z = T.z + lx * Math.sin(rot) + lz * Math.cos(rot);
      if (this.buildings.some(q => Math.hypot(q.x - x, q.z - z) < 46)) continue;
      const tall = d < 280 && r() < 0.5, h = tall ? r.range(36, 95) : r.range(9, 24), g = this.hf.height(x, z); if (g < 3) continue;
      const q: Building = { id: this.buildings.length, x, z, y: g - 2, w: r.range(18, 36), d: r.range(18, 36), h, rot, kind: r() < 0.08 ? 1 : 0, hp: 40 };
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
  radarTracks(t: Target) { return t === this.player && this.sam.tracking(); }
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
      this.updateLock(pl, dt);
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
    this.sam.step(dt);
    for (const m of this.missiles) if (m.alive) {
      const was = m.target === pl; stepMissile(m, dt, this);
      if (was && m.target !== pl && m.alive && pl.alive) { this.stats.dodged++; this.bus.emit('dodged', { m }); }
    }
    this.stepBullets(dt);
    for (const d of this.decoys) { d.ppos.copy(d.pos); d.age += dt; d.vel.multiplyScalar(Math.exp(-dt * (d.chaff ? 3 : 0.75))); d.vel.y -= (d.chaff ? 1 : 6) * dt; d.pos.addScaledVector(d.vel, dt); if (d.age > d.life) d.alive = false; }
    this.missiles = this.missiles.filter(m => m.alive); this.decoys = this.decoys.filter(d => d.alive);
    if (this.time % 0.1 < dt) this.coverage.update(pl.pos.y, Math.max(2500, this.sam.range || 9000), 6);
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
  private updateLock(p: Plane, dt: number) {
    const t = p.target, M = MISSILES[p.type.missile as keyof typeof MISSILES];
    if (!t || !t.alive || p.missiles <= 0) { p.lock = 0; return; }
    a.copy(t.pos).sub(p.pos); const d = a.length(), max = t.kind === 'ground' ? M.groundRange : M.range;
    const ok = d < max && d > M.minRange && Math.acos(clamp(this.forward(p, F).dot(a.divideScalar(d)), -1, 1)) < p.type.sensors.lockCone * DEG && this.hf.clear(p.pos.x, p.pos.y, p.pos.z, t.pos.x, t.pos.y + 4, t.pos.z);
    p.lock = ok ? Math.min(1, p.lock + dt / (M.lockTime * (1.3 - 0.5 * this.diff.aimAssist))) : Math.max(0, p.lock - dt * 2.5);
  }
  fireMissile(p: Plane, target: Target | null): boolean {
    if (!p.alive || p.missiles <= 0 || p.pending) return false;
    const slots = STORE_SLOTS[p.typeId], fromBay = p.external <= 0; const slot = fromBay ? p.internal - 1 : p.type.internal + p.external - 1;
    p.pending = { t: fromBay ? 0.32 : 0.02, target, slot: Math.min(slot, slots.length - 1) }; if (fromBay) p.bayTimer = 1.3;
    return true;
  }
  private releaseMissile(p: Plane) {
    const { target, slot } = p.pending!; p.pending = null;
    if (p.external > 0) p.external--; else p.internal--; p.missiles = p.external + p.internal;
    a.set(...STORE_SLOTS[p.typeId][slot]).applyQuaternion(p.quat).add(p.pos); this.forward(p, F);
    b.copy(p.vel).addScaledVector(c.set(0, -1, 0).applyQuaternion(p.quat), 9);
    if (p === this.player) this.stats.missilesFired++;
    this.launch(createMissile(p.type.missile, p.side, p, target?.alive ? target : null, a, b, F, this.rng));
  }
  launch(m: Missile) { this.missiles.push(m); this.bus.emit('launch', { m }); if (m.target === this.player) this.director.say(missileType(m).kind === 'ir' ? 'missileAir' : 'missileSam'); }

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
  private stepBullets(dt: number) {
    for (const q of this.bullets) {
      if (!q.alive) continue; const g = GUNS[q.gun as GunId];
      q.ppos.copy(q.pos); q.vel.y -= G0 * dt; q.pos.addScaledVector(q.vel, dt); if ((q.age += dt) > g.life) { q.alive = false; continue; }
      for (const p of this.planes) {                                       // پاره‌خط گلوله در برابر کرهٔ هدف، تا گلولهٔ تند رد نشود
        if (!p.alive || p.side === q.side) continue; if (this.segHit(q, p.pos, p.radius * 0.62)) {
          q.alive = false; if (q.owner === this.player) this.stats.hits++; this.bus.emit('hit', { pos: q.pos.clone(), vel: p.vel });
          this.hurtPlane(p, p === this.player ? g.damage * 0.55 : g.damage, 'gun', q.owner === this.player); break;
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
  private hurtGround(g: GroundUnit, dmg: number) {
    if (!g.alive) return; g.hp -= dmg; if (g.hp > 0) return; g.alive = false; this.stats.groundScore += g.score;
    this.bus.emit('unit-lost', { g }); this.bus.emit('explosion', { pos: g.pos.clone(), vel: v3(), kind: g.role === 'depot' || g.role === 'tank' ? 'big' : 'ground' });
    if (g.role === 'depot' || g.role === 'tank') this.splash(g.pos, 45, 70, false, g);
  }
  private hurtBuilding(q: Building, dmg: number) {
    if (q.hp <= 0) return; q.hp -= dmg; if (q.hp > 0) return; this.stats.civilians++; this.director.say('civilian', undefined, false);
    this.bus.emit('building', { q }); this.bus.emit('explosion', { pos: v3(q.x, q.y + 6, q.z), vel: v3(), kind: 'ground' });
  }

  // ---------- انتخاب هدف
  contacts(): Plane[] { const p = this.player; return this.enemies().filter(e => e.pos.distanceTo(p.pos) < p.type.sensors.range && this.hf.clear(p.pos.x, p.pos.y, p.pos.z, e.pos.x, e.pos.y, e.pos.z)); }
  cycle(kind: 'air' | 'ground') {
    const p = this.player, list: Target[] = kind === 'air' ? this.contacts() : this.ground.filter(g => g.alive && g.role !== 'tank'); if (!list.length) return false;
    this.forward(p, F); const val = (t: Target) => t.pos.distanceTo(p.pos) * (1 + 1.4 * (1 - F.dot(a.copy(t.pos).sub(p.pos).normalize())));
    if (kind === 'ground' && !list.includes(p.target!)) p.target = list.find(t => (t as GroundUnit).role === 'radar') ?? list.sort((x, y) => val(x) - val(y))[0];
    else { list.sort(kind === 'air' ? (x, y) => val(x) - val(y) : (x, y) => x.id - y.id); p.target = list[(list.indexOf(p.target!) + 1) % list.length]; }
    p.lock = 0; return true;
  }
}
