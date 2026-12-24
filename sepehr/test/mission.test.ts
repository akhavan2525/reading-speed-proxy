import test from 'node:test'; import assert from 'node:assert/strict';
import { Sim } from '../src/combat/sim'; import { DIFFICULTY } from '../src/data/difficulty'; import { Copilot } from '../src/ai/copilot'; import { MISSIONS, setMission } from '../src/data/mission';

/** بازیکن خودکار: همان خلبان خودکار بازی */
export function bot(s: Sim, limit = 780) {
  const c = new Copilot(s), log: string[] = []; let t = 0; s.bus.on('stage', e => log.push(`${e.done}@${s.time.toFixed(0)}`));
  while (s.status === 'play' && t < limit) { t += 1 / 60; c.step(1 / 60); s.step(1 / 60); }
  return { status: s.status, reason: s.reason, t: Math.round(t), log, hp: Math.round(s.player.hp), stats: s.stats, score: s.director.result().total };
}
for (const M of MISSIONS.filter(m => !m.strike)) test(`مرحلهٔ «${M.name}» قابل برد است و سختی اثر دارد`, t => {
  setMission(M.id); const wins: Record<string, number> = {};
  for (const lv of ['easy', 'normal', 'nightmare']) { wins[lv] = 0; for (let i = 0; i < 5; i++) { const r = bot(new Sim(DIFFICULTY[lv], 50 + i)); if (r.status === 'win') wins[lv]++; if (i < 3) t.diagnostic(lv + ' ' + JSON.stringify(r)); } }
  t.diagnostic(JSON.stringify(wins)); assert.ok(wins.easy >= 3); assert.ok(wins.easy >= wins.nightmare);
});
