import test from 'node:test'; import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Sim } from '../src/combat/sim'; import { DIFFICULTY } from '../src/data/difficulty'; import { steer } from '../src/flight/autopilot'; import { MISSIONS, setMission } from '../src/data/mission';

/** بازیکن خودکار: دره را دنبال می‌کند، رادار را می‌زند، می‌جنگد و برمی‌گردد */
export function bot(s: Sim, limit = 780) {
  const p = s.player, d = new Vector3(), g = new Vector3(); let t = 0, away = 0; const log: string[] = [];
  s.bus.on('stage', e => log.push(`${e.done}@${s.time.toFixed(0)}`));
  while (s.status === 'play' && t < limit) {
    t += 1 / 60; p.firing = false; p.ctrl.throttle = 0.78; p.ctrl.brake = 0;
    const inc = s.threats()[0], goal = s.director.goal(), en = s.enemies().sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
    if (inc && inc.dist / Math.max(200, inc.closing) < 3.5) { d.copy(inc.pos).sub(p.pos); d.crossVectors(d, new Vector3(0, 1, 0)).normalize(); if (d.dot(p.vel) < 0) d.negate(); steer(p, d, 4); if (inc.dist / Math.max(200, inc.closing) < 2.8) s.dropFlares(p); }
    else {
      const D = s.director, near = s.sams.find(q => !q.blind && q.radar.pos.distanceTo(p.pos) < 7000)?.radar, tg = en && en.pos.distanceTo(p.pos) < 5200 && s.alerted ? en : D.def.kind === 'destroy' ? near ?? D.targets()[0] : D.def.kind === 'air' && en ? en : null;
      if (tg) {
        if (p.target !== tg) { p.target = tg; p.lock = 0; } const dist = tg.pos.distanceTo(p.pos), air = tg.kind === 'plane'; if (s.leadPoint(p, tg, g) === null || dist > 2500) g.copy(tg.pos); d.copy(g).sub(p.pos).normalize();
        if (!air && dist < 700) { away = 5; } if (away > 0) { away -= 1 / 60; d.set(p.vel.x, 0, p.vel.z).normalize(); d.y = s.agl(p) < 900 ? 0.4 : 0.05; } else if (!air && dist > 3000) d.y += 0.05;
        const a = steer(p, d.normalize(), 3); p.firing = away <= 0 && a < 0.03 && dist < 1300; p.ctrl.throttle = !air && dist < 2500 ? 0.6 : 1; const busy = s.missiles.some(m => m.side === 'own' && m.target === tg); if (p.lock >= 1 && dist < s.maxRange(p, tg) * (air ? 0.6 : 0.8) && !busy) s.fireMissile(p, tg);
      }
      else { const q = goal.pos ? new Vector3(goal.pos.x, Math.max(goal.pos.y, s.hf.ground(p.pos.x + p.vel.x * 6, p.pos.z + p.vel.z * 6) + 250), goal.pos.z) : new Vector3(0, 1500, -4000); steer(p, d.copy(q).sub(p.pos).normalize(), 2.5); }
    }
    s.step(1 / 60);
  }
  return { status: s.status, reason: s.reason, t: Math.round(t), log, hp: Math.round(p.hp), stats: s.stats, score: s.director.result().total };
}
for (const M of MISSIONS) test(`مرحلهٔ «${M.name}» قابل برد است و سختی اثر دارد`, t => {
  setMission(M.id); const wins: Record<string, number> = {};
  for (const lv of ['easy', 'normal', 'nightmare']) { wins[lv] = 0; for (let i = 0; i < 5; i++) { const r = bot(new Sim(DIFFICULTY[lv], 50 + i)); if (r.status === 'win') wins[lv]++; if (i < 3) t.diagnostic(lv + ' ' + JSON.stringify(r)); } }
  t.diagnostic(JSON.stringify(wins)); assert.ok(wins.easy >= 3); assert.ok(wins.easy >= wins.nightmare);
});
