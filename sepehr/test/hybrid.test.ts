import test from 'node:test'; import assert from 'node:assert/strict';
import { Sim } from '../src/combat/sim'; import { Strike, type Salvo } from '../src/combat/strike'; import { Copilot } from '../src/ai/copilot'; import { DIFFICULTY } from '../src/data/difficulty'; import { setMission } from '../src/data/mission';
setMission('silent-harbor');
type P = [string, Salvo['weapon'], number, string, Salvo['side']];
const make = (lv = 'normal', seed = 1) => { const s = new Sim(DIFFICULTY[lv], seed); return { s, k: new Strike(s) }; };
const plan = (k: Strike, l: P[], sync = true) => { l.forEach(([launcher, weapon, count, target, side], i) => k.salvos.push({ id: 100 + i, launcher, weapon, count, target, side, delay: 0 })); if (sync) k.sync(); };
const run = (k: Strike) => { k.fire(); let t = 0; while (k.running && t < 600) { k.step(1 / 60); t += 1 / 60; } assert.ok(t < 600, 'حمله تمام نشد'); return t; };
const st = (k: Strike) => k.def.targets.map(t => t.id + ':' + k.state(t)).join(' ');
export const GOOD: P[] = [['east', 'graphite', 1, 'power', 0], ['west', 'drone', 6, 'hawk', 0], ['west', 'cruise', 1, 'hawk', 1], ['mid', 'multi', 1, 'depot', 0], ['west', 'cruise', 1, 'hq', 0]];

/** پرواز با خلبان خودکار بعد از حمله */
const fly = (s: Sim, k: Strike) => { k.beginFlight(); const c = new Copilot(s); let t = 0; while (s.status === 'play' && t < 600) { c.step(1 / 60); s.step(1 / 60); t += 1 / 60; } return { st: s.status, r: s.reason, t: Math.round(t), hp: Math.round(s.player.hp) }; };
// LV یک سطح را جدا اجرا می‌کند تا سه سطح هم‌زمان پیش بروند
for (const lv of process.env.LV ? [process.env.LV] : ['easy', 'normal', 'hard']) test('حملهٔ خوب پرواز را آسان می‌کند: ' + lv, t => {
  let g = 0, z = 0; const n = 8; for (let i = 0; i < n; i++) { const a = make(lv, 30 + i); const cost = a.k.budget; plan(a.k, GOOD); if (i === 0) t.diagnostic(`هزینه ${a.k.cost()} از ${cost}`); const T = run(a.k), s = st(a.k), f = fly(a.s, a.k); if (f.st === 'win') g++; if (i < 5) t.diagnostic(`${T.toFixed(0)}ث ${s} از دست رفته ${a.k.lost}/${a.k.fired} ${JSON.stringify(f)} ${a.s.director.result().total}`);
    const b = make(lv, 30 + i), q = fly(b.s, b.k); if (q.st === 'win') z++; if (i < 2) t.diagnostic('بی‌موشک ' + JSON.stringify(q)); }
  t.diagnostic(`برد با حمله ${g}، بی‌حمله ${z}`); assert.ok(g >= z); if (lv === 'easy') assert.ok(g >= 7);
});
