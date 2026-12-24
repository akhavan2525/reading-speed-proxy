import { Vector3 } from 'three';
import { clamp, DEG, interceptTime } from '../core/math';
import { steer, terrainDanger, escapeClearance, escapeDir } from '../flight/autopilot';
import { GUNS, MISSILES } from '../data/weapons';
import { MISSION } from '../data/mission';
import type { Plane, Missile } from '../combat/entities';
import type { Sim } from '../combat/sim';

const F = new Vector3(), rel = new Vector3(), rv = new Vector3(), esc = new Vector3(), tmp = new Vector3(), side = new Vector3(), UP = new Vector3(0, 1, 0);
export type PilotState = 'patrol' | 'attack' | 'defend' | 'evade' | 'extend' | 'retreat' | 'terrain';

/**
 * خلبان دشمن. تصمیم‌ها ۸ بار در ثانیه، پرواز در هر گام. مهارت (۰ تا ۱) روی زمان واکنش، خطای نشانه‌روی،
 * مقدار جی، استفادهٔ درست از فلر و حفظ انرژی اثر دارد؛ جان هواپیما را زیاد نمی‌کند.
 */
export class Pilot {
  state: PilotState = 'patrol'; dir = new Vector3(0, 0, -1); danger = 0; lock = 0;
  private t = 0; private stateT = 0; private missileCd: number; private phase: number; private react = 0; private threat: Missile | null = null; private noise = new Vector3(); private jink = 1; private gScale = 1;
  constructor(readonly p: Plane, readonly skill: number, readonly slot: number, private sim: Sim) {
    this.phase = slot * Math.PI + sim.rng() * 0.5; this.missileCd = 5 + slot * 4; p.gLimit = 5.4 + 3.6 * skill; this.jink = sim.rng.sign();
  }
  private set(s: PilotState) { if (s !== this.state) { this.state = s; this.stateT = 0; } }

  step(dt: number) {
    const p = this.p, s = this.sim;
    this.stateT += dt; this.missileCd -= dt; p.ctrl.brake = 0;
    if ((this.t -= dt) <= 0) { this.t = 0.125; this.think(0.125); }
    if (this.danger > 0.28) {                                     // زمین از هر چیزی مهم‌تر است
      escapeDir(p, esc); p.ctrl.throttle = 1; p.firing = false;
      const g = p.gLimit; p.gLimit = 9; p.nAvail = Math.max(p.nAvail, 1); steer(p, esc, 4, 1); p.gLimit = g; this.state = 'terrain'; return;
    }
    if (this.state === 'terrain') this.set('attack');
    steer(p, this.dir, 1.6 + this.skill * 1.1, this.gScale);
    if (!s.player.alive) p.firing = false;
  }

  private think(dt: number) {
    const p = this.p, s = this.sim, tgt = s.player, sk = this.skill;
    this.danger = Math.max(terrainDanger(p, s.hf, 5.5, 110), escapeClearance(p, s.hf, 7) < (this.state === 'terrain' ? 130 : 60) ? 1 : 0);
    p.firing = false; this.gScale = 1;
    if (p.speed < 130) { this.dir.copy(p.vel).normalize(); this.dir.y = Math.min(this.dir.y, -0.12); this.dir.normalize(); p.ctrl.throttle = 1; return; }   // انرژی تمام شده

    // --- موشک به سمت من
    const inc = s.missiles.find(m => m.alive && m.target === p && m.age > 0.3 && m.dist < 4500) ?? null;
    if (inc && inc !== this.threat) { this.threat = inc; this.react = 1.7 - 1.35 * sk + s.rng() * 0.5; }
    if (!inc) this.threat = null;
    if (inc && (this.react -= dt) <= 0) {
      this.set('evade'); rel.copy(inc.pos).sub(p.pos); const d = rel.length(), tti = d / Math.max(120, inc.closing); rel.divideScalar(d);
      side.crossVectors(rel, UP).normalize(); if (side.dot(p.vel) < 0) side.negate();
      this.dir.copy(side); this.dir.y += s.agl(p) > 900 ? -0.25 : 0.15; this.dir.normalize();                 // عمود بر مسیر موشک
      if (tti < 1.6) this.dir.addScaledVector(rel, 0.9).normalize();                                          // شکست آخر به سمت موشک
      p.ctrl.throttle = sk > 0.6 && p.speed > 200 ? 0.6 : 1;                                                  // خلبان ماهر پس‌سوز را می‌بندد
      if (tti < 1.6 + 2.2 * sk && p.flareCd <= 0 && s.rng() < 0.16 + 0.5 * sk) s.dropFlares(p);
      return;
    }
    if (p.fled) return;
    if (p.hp < 38 && sk > 0.35 && this.state !== 'retreat') { this.set('retreat'); s.director.say('flee'); }
    rel.copy(tgt.pos).sub(p.pos); const d = rel.length(); rel.divideScalar(d || 1);
    if (this.state === 'retreat') {
      this.dir.copy(rel).negate(); this.dir.y = 0.05; this.dir.normalize(); p.ctrl.throttle = 1;
      if (d > 11000) { p.fled = true; p.alive = false; s.bus.emit('fled', { plane: p }); } return;
    }
    if (!s.alerted || !tgt.alive) {
      this.set('patrol'); const c = MISSION.patrol, a = this.phase + s.time * 0.075;
      tmp.set(c.x + Math.cos(a) * c.r, c.alt + this.slot * 120, c.z + Math.sin(a) * c.r).sub(p.pos); this.dir.copy(tmp).normalize(); p.ctrl.throttle = 0.6; return;
    }

    F.set(0, 0, -1).applyQuaternion(p.quat); const nose = Math.acos(clamp(F.dot(rel), -1, 1)) / DEG;
    const his = Math.acos(clamp(-tmp.set(0, 0, -1).applyQuaternion(tgt.quat).dot(rel), -1, 1)) / DEG;       // زاویهٔ دماغهٔ بازیکن از من
    // --- دفاع: بازیکن پشت سر من است
    if (this.state === 'defend') {
      side.crossVectors(rel, UP).normalize().multiplyScalar(this.jink);
      this.dir.copy(side).addScaledVector(rel, 0.55); this.dir.y += Math.sin(s.time * (0.9 + sk) + this.phase) * 0.5; this.dir.normalize();
      p.ctrl.throttle = 1; p.ctrl.brake = sk > 0.7 && d < 500 && p.speed > 220 ? 1 : 0;
      if (this.stateT > 2.2 + 2 * sk) { this.jink = -this.jink; this.set(his < 30 && nose > 100 ? 'defend' : 'attack'); this.stateT = 0; }
      return;
    }
    if (his < 24 && nose > 95 && d < 2300 && s.rng() < 0.05 + 0.4 * sk) { this.set('defend'); return; }
    // --- انرژی: خلبان ماهر به‌موقع از دور بیرون می‌رود
    if (this.state === 'extend') {
      this.dir.copy(p.vel).normalize(); this.dir.y = clamp(this.dir.y, -0.1, 0.12); this.dir.normalize(); p.ctrl.throttle = 1;
      if (p.speed > 270 || this.stateT > 6) this.set('attack'); return;
    }
    if (p.speed < 135 + 45 * sk && nose > 50 && sk > 0.3) { this.set('extend'); return; }

    // --- حمله
    this.set('attack');
    const gun = GUNS[p.type.gun as keyof typeof GUNS], err = (1 - sk) * 0.055 + 0.004;
    this.noise.x += ((s.rng() - 0.5) * 2 * err - this.noise.x) * 0.15; this.noise.y += ((s.rng() - 0.5) * 2 * err - this.noise.y) * 0.15; this.noise.z += ((s.rng() - 0.5) * 2 * err - this.noise.z) * 0.15;
    rv.copy(tgt.vel).sub(p.vel); tmp.copy(tgt.pos).sub(p.pos);
    const ti = d < 1600 ? interceptTime(tmp, rv, gun.speed) ?? 0 : clamp(d / 900, 0, 3) * 0.45 * sk;
    this.dir.copy(tmp).addScaledVector(rv, ti); if (d < 1600) this.dir.y += 4.9 * ti * ti; this.dir.normalize().add(this.noise).normalize();
    const leadErr = Math.acos(clamp(F.dot(this.dir), -1, 1)) / DEG;
    if (d > 2500 && this.slot % 2) { side.crossVectors(rel, UP); this.dir.addScaledVector(side, 0.35).normalize(); }   // زوج پروازی از پهلو می‌آید
    if (d < 420 && rv.dot(rel) < -120) { side.crossVectors(rel, UP); this.dir.copy(rel).addScaledVector(side, 0.8 * this.jink); this.dir.y += 0.5; this.dir.normalize(); }   // جلوگیری از شاخ‌به‌شاخ
    if (s.agl(p) < 380) this.dir.y = Math.max(this.dir.y, 0.03);
    p.ctrl.throttle = d < 900 && p.speed > tgt.speed + 60 ? 0.35 : d < 2500 && p.speed > 330 ? 0.7 : 1;
    this.gScale = d > 4500 ? 0.6 : 1;

    const M = MISSILES[p.type.missile as keyof typeof MISSILES];
    if (d > M.minRange && d < M.range * (0.5 + 0.4 * sk) && nose < 22 && s.hf.clear(p.pos.x, p.pos.y, p.pos.z, tgt.pos.x, tgt.pos.y, tgt.pos.z)) this.lock = Math.min(1, this.lock + dt / (M.lockTime * (1.9 - sk)));
    else this.lock = Math.max(0, this.lock - dt * 1.5);
    if (this.lock >= 1 && this.missileCd <= 0 && p.missiles > 0 && s.missiles.filter(m => m.alive && m.side === 'enemy').length < (sk > 0.7 ? 2 : 1)) {
      if (s.fireMissile(p, tgt)) { this.missileCd = 16 - 8 * sk + s.rng() * 4; this.lock = 0; }
    }
    p.firing = d < 950 && leadErr < 1.6 + (1 - sk) * 1.4;
  }
}
