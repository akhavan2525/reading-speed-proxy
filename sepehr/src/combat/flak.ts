import { Vector3 } from 'three';
import { FLAK } from '../data/defense';
import { GUNS } from '../data/weapons';
import { clamp, G0, interceptTime } from '../core/math';
import type { Sim } from './sim';
import type { GroundUnit } from './entities';

const r = new Vector3(), v = new Vector3(), want = new Vector3(), from = new Vector3(), side = new Vector3();
/** توپ‌های ضدهوایی: جلوتر از هواپیما را می‌زنند، رگبار کوتاه. تغییر مسیر و ارتفاع بهترین دفاع است. */
export class Flak {
  firing = false; off = false; /** بدون برق: نشانه‌روی با چشم */ dark = 0;
  private guns: { u: GroundUnit; t: number; see: number; ok: boolean; acc: number; ph: number }[];
  constructor(private sim: Sim) { this.guns = sim.ground.filter(g => g.role === 'aaa').map(u => ({ u, t: sim.rng() * 2, see: sim.rng() * 0.4, ok: false, acc: 0, ph: sim.rng() * 6.28 })); }
  get left() { return this.guns.filter(g => g.u.alive).length; } get total() { return this.guns.length; }
  step(dt: number) {
    const s = this.sim, p = s.player, G = GUNS.aaa35, skill = s.diff.samAccuracy;
    this.firing = false; if (this.off) return; if (this.dark > 0) this.dark -= dt;
    for (const g of this.guns) {
      if (!g.u.alive) continue; from.copy(g.u.pos); from.y += 1.6; r.copy(p.pos).sub(from); const d = r.length();
      if ((g.see -= dt) <= 0) { g.see = 0.35; g.ok = p.alive && d < FLAK.range && s.hf.clear(from.x, from.y + 1, from.z, p.pos.x, p.pos.y, p.pos.z); }
      if (!g.ok) { g.acc = 0; continue; }
      const t = interceptTime(r, v.copy(p.vel), G.speed) ?? d / G.speed; want.copy(r).addScaledVector(p.vel, t); want.y += 0.5 * G0 * t * t; want.normalize();
      // خطای خدمه: آرام دور نقطهٔ درست می‌چرخد
      const e = FLAK.error * (1.25 - skill) * (this.dark > 0 ? 2.6 : 1), k = s.time * 0.9 + g.ph; side.set(-want.z, 0, want.x).normalize(); want.addScaledVector(side, Math.sin(k) * e); want.y += Math.cos(k * 1.31) * e; want.normalize();
      const an = g.u.aim.angleTo(want); g.u.aim.lerp(want, clamp(FLAK.slew * dt / Math.max(an, 1e-4))).normalize(); if (g.u.aim.y < 0.03) g.u.aim.setY(0.03).normalize();
      g.t += dt; const cyc = FLAK.burst + FLAK.pause * (1.6 - skill); if (g.t % cyc > FLAK.burst || an > 0.12) { g.acc = 0; continue; }
      this.firing = true; g.acc += dt * G.rate; while (g.acc >= 1) { g.acc--; from.addScaledVector(g.u.aim, 3); s.shoot('aaa35', from, g.u.aim, 'enemy'); }
    }
  }
}
