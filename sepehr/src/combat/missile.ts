import { Vector3, Quaternion } from 'three';
import { MISSILES } from '../data/weapons';
import { clamp, DEG, G0, closestApproach, smooth } from '../core/math';
import { density } from '../flight/physics';
import { newId, type Missile, type Plane, type GroundUnit, type Target, type Decoy, type Side } from './entities';
import type { Heightfield } from '../world/heightfield';
import type { Rng } from '../core/rng';

export type MissileType = (typeof MISSILES)[keyof typeof MISSILES];
export const missileType = (m: { typeId: string }): MissileType => (MISSILES as Record<string, MissileType>)[m.typeId];
export interface MissileEnv { hf: Heightfield; rng: Rng; decoys: Decoy[]; radarTracks(t: Target): boolean; detonate(m: Missile, victim: Target | null, dist: number): void }

const r = new Vector3(), rv = new Vector3(), om = new Vector3(), a = new Vector3(), vh = new Vector3(), los = new Vector3(), dl = new Vector3(), NEG_Z = new Vector3(0, 0, -1);

export function createMissile(typeId: string, side: Side, owner: Plane | GroundUnit, target: Target | null, pos: Vector3, vel: Vector3, dir: Vector3, rng: Rng): Missile {
  const T = missileType({ typeId });
  return { id: newId(), typeId, side, owner, target, tpos: target ? target.pos.clone() : pos.clone().addScaledVector(dir, 5000), tvel: target ? target.vel.clone() : new Vector3(),
    pos: pos.clone(), ppos: pos.clone(), vel: vel.clone(), quat: new Quaternion().setFromUnitVectors(NEG_Z, dir), acc: new Vector3(), age: 0, burning: false, alive: true, rolled: new Set(), lost: 0,
    dud: rng() < T.dud ? rng.range(1, 3) : 0, closing: 0, dist: 1e9, losT: 0, visible: true };
}

/** گرمای دیده‌شده از دید جستجوگر: پس‌سوز و نمای پشت خیلی داغ‌تر است */
export function heatSeen(t: Target, from: Vector3): number {
  if (t.kind !== 'plane') return t.heat;
  const p = t as Plane; dl.copy(from).sub(p.pos).normalize();
  const back = -dl.dot(vh.set(0, 0, -1).applyQuaternion(p.quat));     // ۱: درست از پشت
  return (0.3 + 0.45 * Math.min(1, p.engine) + 1.0 * p.ab) * (0.65 + 0.35 * back);
}

export function stepMissile(m: Missile, dt: number, env: MissileEnv) {
  const T = missileType(m);
  m.ppos.copy(m.pos); m.age += dt;
  const V = Math.max(1, m.vel.length()); vh.copy(m.vel).divideScalar(V);
  const t = m.age - T.delay; m.burning = t > 0 && t < T.burn;

  // --- جستجوگر
  if (m.target && !m.target.alive && m.target.kind !== 'flare') m.target = null;
  if (m.target) {
    los.copy(m.target.pos).sub(m.pos); const dist = los.length(); los.divideScalar(dist || 1);
    const nose = T.kind === 'ir' || m.age > 1 ? vh : los;
    if (m.age > 0.6 && dist > 80 && nose.dot(los) < Math.cos(T.gimbal * DEG)) m.target = null;             // از میدان دید بیرون رفت
    else {
      if ((m.losT -= dt) <= 0) { m.losT = 0.2; m.visible = env.hf.clear(m.pos.x, m.pos.y, m.pos.z, m.target.pos.x, m.target.pos.y + 3, m.target.pos.z); }
      let guided = m.visible;
      if (T.kind === 'radar' && m.target.kind === 'plane') guided = guided && env.radarTracks(m.target);   // هدایت نیمه‌فعال: رادار باید روشن و بینا باشد
      if (guided) { m.lost = 0; m.tpos.copy(m.target.pos); m.tvel.copy(m.target.vel); }
      else { m.lost += dt; m.tpos.addScaledVector(m.tvel, dt); if (m.lost > 1.5) m.target = null; }
    }
    // --- فریب: برای هر فلر/چف تازه یک بار تاس می‌اندازیم
    if (m.target && m.target.kind === 'plane') for (const d of env.decoys) {
      if (d.side === m.side || !d.alive || d.chaff !== (T.kind === 'radar') || m.rolled.has(d.id)) continue;
      dl.copy(d.pos).sub(m.pos).normalize();
      if (dl.dot(los) < Math.cos(T.seekerFov * DEG) || d.pos.distanceTo(m.pos) > 3500) continue;
      m.rolled.add(d.id);
      let chance: number;
      if (d.chaff) {                                                                           // چف وقتی مؤثر است که هدف عمود بر رادار پرواز کند
        const p = m.target, radial = Math.abs(p.vel.dot(los)) / Math.max(1, p.vel.length());
        chance = (1 - T.ccm) * (radial < 0.4 ? 1.25 : 0.4);
      } else chance = (1 - T.ccm) * 0.13 / Math.max(0.35, heatSeen(m.target, m.pos));
      if (env.rng() < clamp(chance, 0, 0.85)) { m.target = d; break; }
    }
  } else m.tpos.addScaledVector(m.tvel, dt);
  if (m.dud && m.age > m.dud) m.target = null;

  // --- نیروها
  const rho = density(m.pos.y), gAvail = T.gMax * clamp((V * V * rho) / 260000, 0.05, 1);
  a.set(0, 0, 0);
  if (t > 0.15 && (m.target || m.lost > 0 && m.lost <= 1.5)) {
    // ناوبری تناسبی: a = N · Vc · (Ω × خط دید)
    r.copy(m.tpos).sub(m.pos); rv.copy(m.tvel).sub(m.vel); const d2 = Math.max(1, r.lengthSq()), d = Math.sqrt(d2);
    m.closing = -r.dot(rv) / d; m.dist = d;
    om.crossVectors(r, rv).divideScalar(d2);
    a.crossVectors(om, r.divideScalar(d)).multiplyScalar(T.nav * Math.max(150, m.closing));
    if (T.kind === 'radar' && d > 5000) a.y += 6;                                               // کمی مسیر بالاتر برای حفظ انرژی
    a.y += G0; a.addScaledVector(vh, -a.dot(vh));
    const L = a.length(), lim = gAvail * G0; if (L > lim) a.multiplyScalar(lim / L);
  }
  m.acc.lerp(a, 1 - Math.exp(-dt / T.tau));
  const load = m.acc.length() / (T.gMax * G0);
  const drag = T.drag * rho * V * V * (1 + T.induced * load * load * smooth(200, 700, V));
  m.vel.addScaledVector(m.acc, dt).addScaledVector(vh, ((m.burning ? T.accel : 0) - drag) * dt); m.vel.y -= G0 * dt * (t < 0 ? 0.9 : 1);
  m.pos.addScaledVector(m.vel, dt);
  if (t > 0) m.quat.setFromUnitVectors(NEG_Z, vh.copy(m.vel).normalize());

  // --- انفجار: مجاورت هدف با برخورد پیوسته، زمین، یا پایان عمر
  if (m.target && m.age > 0.5) {
    r.copy(m.target.pos).sub(m.ppos).addScaledVector(m.target.vel, -dt); rv.copy(m.target.vel).sub(m.vel);
    const c = closestApproach(r, rv, dt), touch = m.target.kind === 'ground' ? m.target.radius : 0;
    if (c.d < T.fuze + touch && c.t < dt * 0.999) { m.pos.copy(m.ppos).addScaledVector(m.vel, c.t); m.alive = false; env.detonate(m, m.target, Math.max(0, c.d - touch)); return; }
  }
  if (m.pos.y < env.hf.ground(m.pos.x, m.pos.z)) { m.pos.y = env.hf.ground(m.pos.x, m.pos.z); m.alive = false; env.detonate(m, null, 0); return; }
  if (m.age > T.life || (t > T.burn && V < 170)) { m.alive = false; env.detonate(m, null, -1); }
}
