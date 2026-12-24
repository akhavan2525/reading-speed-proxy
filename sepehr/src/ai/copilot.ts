import { Vector3 } from 'three';
import type { Sim } from '../combat/sim';
import { steer } from '../flight/autopilot';

const UP = new Vector3(0, 1, 0);
/** خلبان خودکار: مرحله‌های مأموریت را دنبال می‌کند، از موشک فرار می‌کند، می‌جنگد و برمی‌گردد */
export class Copilot {
  private d = new Vector3(); private g = new Vector3(); private away = 0;
  constructor(private s: Sim) {}
  step(dt: number) {
    const s = this.s, p = s.player, { d, g } = this; if (!p.alive) return; p.firing = false; p.ctrl.throttle = 0.78; p.ctrl.brake = 0;
    const inc = s.threats()[0], goal = s.director.goal(), en = s.enemies().sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
    if (inc && inc.dist / Math.max(200, inc.closing) < 3.5) { d.copy(inc.pos).sub(p.pos); d.crossVectors(d, UP).normalize(); if (d.dot(p.vel) < 0) d.negate(); steer(p, d, 4); if (inc.dist / Math.max(200, inc.closing) < 2.8) s.dropFlares(p); return; }
    const D = s.director, near = s.sams.find(q => !q.blind && q.radar.pos.distanceTo(p.pos) < 7000)?.radar, tg = en && en.pos.distanceTo(p.pos) < 5200 && s.alerted ? en : D.def.kind === 'destroy' ? near ?? D.targets()[0] : D.def.kind === 'air' && en ? en : null;
    if (tg) {
      if (p.target !== tg) { p.target = tg; p.lock = 0; } const dist = tg.pos.distanceTo(p.pos), air = tg.kind === 'plane'; if (s.leadPoint(p, tg, g) === null || dist > 2500) g.copy(tg.pos); d.copy(g).sub(p.pos).normalize();
      if (!air && dist < 700) this.away = 5; if (this.away > 0) { this.away -= dt; d.set(p.vel.x, 0, p.vel.z).normalize(); d.y = s.agl(p) < 900 ? 0.4 : 0.05; } else if (!air && dist > 3000) d.y += 0.05;
      const a = steer(p, d.normalize(), 3); p.firing = this.away <= 0 && a < 0.03 && dist < 1300; p.ctrl.throttle = !air && dist < 2500 ? 0.6 : 1; const busy = s.missiles.some(m => m.side === 'own' && m.target === tg); if (p.lock >= 1 && dist < s.maxRange(p, tg) * (air ? 0.6 : 0.8) && !busy) s.fireMissile(p, tg);
    } else { if (goal.pos) g.set(goal.pos.x, Math.max(goal.pos.y, s.hf.ground(p.pos.x + p.vel.x * 6, p.pos.z + p.vel.z * 6) + 250), goal.pos.z); else g.set(0, 1500, -4000); steer(p, d.copy(g).sub(p.pos).normalize(), 2.5); }
  }
}
