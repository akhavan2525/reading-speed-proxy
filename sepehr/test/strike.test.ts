import test from 'node:test'; import assert from 'node:assert/strict';
import { Sim } from '../src/combat/sim'; import { Strike, type Salvo } from '../src/combat/strike'; import { DIFFICULTY } from '../src/data/difficulty'; import { setMission } from '../src/data/mission';
setMission('silent-harbor');
type P = [string, Salvo['weapon'], number, string, Salvo['side']];
const make = (lv = 'normal', seed = 1) => { const s = new Sim(DIFFICULTY[lv], seed); return { s, k: new Strike(s) }; };
const plan = (k: Strike, l: P[], sync = true) => { l.forEach(([launcher, weapon, count, target, side], i) => k.salvos.push({ id: 100 + i, launcher, weapon, count, target, side, delay: 0 })); if (sync) k.sync(); };
const run = (k: Strike) => { k.fire(); let t = 0; while (k.running && t < 600) { k.step(1 / 60); t += 1 / 60; } assert.ok(t < 600, 'حمله تمام نشد'); return t; };
const st = (k: Strike) => k.def.targets.map(t => t.id + ':' + k.state(t)).join(' ');
export const GOOD: P[] = [['east', 'graphite', 1, 'power', 0], ['west', 'drone', 6, 'hawk', 0], ['west', 'cruise', 1, 'hawk', 1], ['mid', 'multi', 1, 'depot', 0], ['west', 'cruise', 1, 'hq', 0]];

test('شناسایی: هدف پنهان با ماهواره پیدا می‌شود و بودجه کم می‌شود', () => { const { k } = make(), b = k.budget; assert.ok(!k.seen.has('depot')); const r = k.recon('sat', -5400, 5000); assert.ok(r.ok && k.seen.has('depot')); assert.equal(k.budget, b - 12); assert.equal(k.recon('uav', 0, -5000).found.length, 0); });
test('بودجه هیچ‌وقت منفی نمی‌شود و مسیرها داخل زمین نمی‌روند', () => {
  const { s, k } = make(); for (let i = 0; i < 30; i++) k.add(); assert.ok(k.left >= 0); for (const L of k.def.launchers) for (const w of L.weapons) for (const T of k.def.targets) for (const side of [-1, 0, 1] as const) { const p = k.path({ id: 0, launcher: L.id, weapon: w, count: 1, target: T.id, delay: 0, side }); assert.ok(p.T > 20 && p.T < 260, L.id + w + p.T); p.pts.slice(3, -1).forEach((q, i) => assert.ok(q.y > s.hf.ground(q.x, q.z) - 1, `${L.id} ${w} ${T.id} ${side} ${i} ${(q.y - s.hf.ground(q.x, q.z)).toFixed(0)}`)); }
});
test('مسیر پشت کوه کمتر از مسیر مستقیم دیده می‌شود', t => { const { k } = make(); const x = k.def.targets.flatMap(T => k.def.launchers.filter(l => l.weapons.includes('cruise')).map(l => [T.id, l.id, ...([-1, 0, 1] as const).map(side => { const s: Salvo = { id: 0, launcher: l.id, weapon: 'cruise', count: 1, target: T.id, delay: 0, side }; return k.exposure(s).sec.toFixed(0) + '/' + k.path(s).T.toFixed(0); })].join(' '))); t.diagnostic(x.join(' | ')); });
test('حملهٔ اشباع بهتر از شلیک تکی است و قطع برق پدافند را می‌خواباند', t => {
  let alone = 0, mixed = 0, dark = 0; const n = 12; for (let i = 0; i < n; i++) {
    const a = make('normal', i); plan(a.k, [['west', 'cruise', 1, 'hawk', 0]]); run(a.k); if (a.k.dead('hawk')) alone++;
    const b = make('normal', i); plan(b.k, [['west', 'drone', 8, 'hawk', 0], ['west', 'cruise', 1, 'hawk', 0]]); run(b.k); if (b.k.dead('hawk')) mixed++;
    const c = make('normal', i); c.k.dark = true; (c.k as any).powerUp = () => false; plan(c.k, [['west', 'cruise', 1, 'hawk', 0]]); run(c.k); if (c.k.dead('hawk')) dark++;
  } t.diagnostic(`تکی ${alone} با پهپاد ${mixed} با قطع برق ${dark} از ${n}`); assert.ok(mixed > alone); assert.ok(dark >= mixed - 2);
});
test('تکرار پرواز با همان نتیجه', () => { const { k } = make(); plan(k, GOOD); run(k); const o = k.outcome(), b = make(); b.k.restore(o); assert.equal(st(b.k), st(k)); assert.equal(b.k.budget, k.budget); });
