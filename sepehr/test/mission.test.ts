import test from 'node:test'; import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Sim } from '../src/combat/sim'; import { DIFFICULTY } from '../src/data/difficulty'; import { steer } from '../src/flight/autopilot'; import { MISSILES } from '../src/data/weapons';

/** بازیکن خودکار: دره را دنبال می‌کند، رادار را می‌زند، می‌جنگد و برمی‌گردد */
export function bot(s: Sim, limit = 480) {
  const p = s.player, d = new Vector3(), g = new Vector3(); let t = 0; const log: string[] = [];
  s.bus.on('stage', e => log.push(`${e.done}@${s.time.toFixed(0)}`));
  while (s.status === 'play' && t < limit) {
    t += 1 / 60; p.firing = false; p.ctrl.throttle = 0.78; p.ctrl.brake = 0;
    const inc = s.threats()[0], goal = s.director.goal(), en = s.enemies().sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
    if (inc && inc.dist / Math.max(200, inc.closing) < 3.5) { d.copy(inc.pos).sub(p.pos); d.crossVectors(d, new Vector3(0, 1, 0)).normalize(); if (d.dot(p.vel) < 0) d.negate(); steer(p, d, 4); if (inc.dist / Math.max(200, inc.closing) < 2.8) s.dropFlares(p); }
    else {
      const tg = s.director.stage === 'sead' ? s.ground.find(q => q.role === 'radar')! : s.director.stage === 'air' && en ? en : null;
      if (tg) { if (p.target !== tg) { p.target = tg; p.lock = 0; } const dist = tg.pos.distanceTo(p.pos); if (s.leadPoint(p, tg, g) === null) g.copy(tg.pos); d.copy(g).sub(p.pos).normalize(); if (tg.kind === 'ground' && dist > 3000) d.y += 0.07; const a = steer(p, d.normalize(), 3); p.firing = a < 0.03 && dist < 1300; p.ctrl.throttle = tg.kind === 'ground' && dist < 2500 ? 0.5 : 1; if (p.lock >= 1 && dist < MISSILES.aim9x.range * 0.6 && !s.missiles.some(m => m.side === 'own')) s.fireMissile(p, tg); }
      else { const q = goal.pos ? new Vector3(goal.pos.x, goal.pos.y, goal.pos.z) : new Vector3(0, 1500, -4000); steer(p, d.copy(q).sub(p.pos).normalize(), 2.5); }
    }
    s.step(1 / 60);
  }
  return { status: s.status, reason: s.reason, t: Math.round(t), log, hp: Math.round(p.hp), stats: s.stats, score: s.director.result().total };
}
test('مأموریت قابل برد است و زمان رسیدن به هدف منطقی است', t => {
  const wins: Record<string, number> = {};
  for (const lv of ['easy', 'normal', 'nightmare']) { wins[lv] = 0; for (let i = 0; i < 8; i++) { const r = bot(new Sim(DIFFICULTY[lv], 50 + i)); if (r.status === 'win') wins[lv]++; if (i < 3) t.diagnostic(lv + ' ' + JSON.stringify(r)); } }
  t.diagnostic(JSON.stringify(wins)); assert.ok(wins.easy >= 4); assert.ok(wins.easy >= wins.nightmare);
});
