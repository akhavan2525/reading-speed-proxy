import test from 'node:test'; import assert from 'node:assert/strict'; import { Vector3 } from 'three';
import { createPlane } from '../src/combat/entities'; import { stepPlane } from '../src/flight/physics'; import { Sim } from '../src/combat/sim'; import { DIFFICULTY } from '../src/data/difficulty'; import { MISSION } from '../src/data/mission'; import { demoStart, demoFly } from '../src/flight/demo'; import { steer } from '../src/flight/autopilot';
/** بازیکن گزارش داد هواپیما در پرواز مستقیم مدام چپ و راست می‌شود. اینجا بعد از ۱۰ ثانیه باید آرام باشد. */
test('پرواز مستقیم بدون لق زدن، در همهٔ سرعت‌ها', t => {
  let worst = 0;
  for (const type of ['f35', 'mig29'] as const) for (const gain of [1.1, 2.2, 2.7]) for (const v of [140, 200, 260, 380]) for (const [n, dir] of [['تراز', [0, 0, -1]], ['صعود', [0, 0.06, -1]], ['نزول', [0, -0.06, -1]], ['۳ درجه راست', [0.05, 0, -1]]] as const) {
    const p = createPlane(type, 'own', new Vector3(0, 3000, 0), 0, v), d = new Vector3(...dir).normalize(), r = new Vector3(); p.ctrl.throttle = v > 300 ? 1 : 0.72; let bank = 0, flips = 0, last = 0;
    for (let i = 0; i < 1200; i++) { steer(p, d, gain); stepPlane(p, 1 / 60, 'easy', () => 0.3); if (i > 600) { bank = Math.max(bank, Math.abs(Math.asin(r.set(1, 0, 0).applyQuaternion(p.quat).y)) * 57.3); if (Math.abs(p.rate.z) > 0.02 && Math.sign(p.rate.z) !== last) { flips++; last = Math.sign(p.rate.z); } } }
    worst = Math.max(worst, bank); assert.ok(bank < 1.5 && flips < 3, `${type} ${gain} ${v} ${n}: ${bank} ${flips}`);
  }
  t.diagnostic(`بیشترین غلت ${worst.toFixed(1)}°`);
});
test('پرواز نمایشی منو آرام است: غلت محدود، بدون ضدبرخورد', t => {
  const s = new Sim({ ...DIFFICULTY.easy, enemies: 0, limited: false }, MISSION.seed), p = s.player, r = new Vector3(); demoStart(s); s.sam.radar.alive = false; s.director.step = () => {}; const dir = p.vel.clone().normalize();
  let bank = 0, rate = 0, low = 1e9, gcas = 0, n = 0, tr = ''; while (n < 60 * 90 && p.alive && !demoFly(s, dir, 1 / 60)) { const b = Math.asin(r.set(1, 0, 0).applyQuaternion(p.quat).y) * 57.3; bank = Math.max(bank, Math.abs(b)); rate = Math.max(rate, Math.abs(p.rate.z) * 57.3); low = Math.min(low, p.pos.y - s.hf.ground(p.pos.x, p.pos.z)); if (s.gcas) gcas++; if (n % 120 === 0) tr += b.toFixed(0) + '/' + (p.pos.y - s.hf.ground(p.pos.x, p.pos.z)).toFixed(0) + ' '; n++; }
  t.diagnostic(`${(n / 60).toFixed(0)} ثانیه، غلت ${bank.toFixed(0)}°، سرعت غلت ${rate.toFixed(0)}، ارتفاع ${low.toFixed(0)}، ضدبرخورد ${gcas} | ${tr}`); assert.ok(p.alive && s.planes.length === 1 && gcas === 0 && bank < 45 && rate < 45 && low > 120);
});
