import test from 'node:test'; import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createPlane } from '../src/combat/entities'; import { stepPlane } from '../src/flight/physics'; import { steer } from '../src/flight/autopilot';
const fly = (p, sec, mode = 'easy', f = (_t: number) => {}) => { for (let i = 0; i < sec * 60; i++) { f(i / 60); stepPlane(p, 1 / 60, mode, () => 0.3); } };
const jet = (v = 250, h = 2000) => createPlane('f35', 'own', new Vector3(0, h, 0), 0, v);

test('دستهٔ آزاد: پرواز تقریباً تراز و پایدار', t => {
  const p = jet(); p.ctrl.throttle = 0.6; fly(p, 20); t.diagnostic(`h ${p.pos.y.toFixed(0)} V ${p.speed.toFixed(0)} g ${p.g.toFixed(2)}`);
  assert.ok(Math.abs(p.pos.y - 2000) < 250); assert.ok(Math.abs(p.g - 1) < 0.2);
});
test('گردش تند با پس‌سوز هم سرعت را کم می‌کند', t => {
  const p = jet(290); p.ctrl.throttle = 1; let gm = 0; const turn = () => { const h = Math.atan2(p.vel.x, -p.vel.z) + 1.2; steer(p, new Vector3(Math.sin(h), 0, -Math.cos(h)), 4); gm = Math.max(gm, p.g); };
  fly(p, 10, 'easy', turn); t.diagnostic(`V ${p.speed.toFixed(0)} gmax ${gm.toFixed(1)} h ${p.pos.y.toFixed(0)}`);
  assert.ok(gm > 7); assert.ok(p.speed < 250);
});
test('شبیه‌ساز: کشیدن کامل در سرعت کم واماندگی می‌دهد؛ حالت آسان نه', t => {
  const run = m => { const p = jet(120, 4000); p.ctrl.throttle = 0.2; let st = false; p.ctrl.pitch = 1; fly(p, 6, m, () => { st ||= p.stalled; }); return [st, p.speed, 4000 - p.pos.y] as const; };
  const s = run('sim'), e = run('easy'); t.diagnostic(`sim ${s} | easy ${e}`); assert.ok(s[0]); assert.ok(!e[0]);
});
test('سرعت بیشینه و شتاب منطقی است', t => {
  const lo = jet(250, 500); lo.ctrl.throttle = 1; fly(lo, 60); const hi = jet(250, 9000); hi.ctrl.throttle = 1; fly(hi, 120); const mil = jet(200, 1500); mil.ctrl.throttle = 0.8; fly(mil, 60);
  t.diagnostic(`پست M${lo.mach.toFixed(2)} بلند M${hi.mach.toFixed(2)} بدون پس‌سوز M${mil.mach.toFixed(2)}`); assert.ok(hi.mach > 1.3 && hi.mach < 1.9); assert.ok(mil.mach < 1.05);
});
test('غلت کامل زیر ۳ ثانیه و دستهٔ رها نوسان ندارد', () => {
  const p = jet(260); p.ctrl.roll = 1; let a = 0; for (let i = 0; i < 180; i++) { stepPlane(p, 1 / 60); a += Math.abs(p.rate.z) / 60; } assert.ok(a > 2 * Math.PI);
  p.ctrl.roll = 0; fly(p, 1.5); assert.ok(Math.abs(p.rate.z) < 0.05);
});
test('هدایت با نشانه به جهت خواسته می‌رسد', t => {
  for (const d of [[1, 0, 0], [-1, 0.2, 0.5], [0, -0.3, -1], [0.05, 0, 1]]) { const p = jet(260, 6000), dir = new Vector3(...d).normalize(); p.ctrl.throttle = 1; let ang = 9; fly(p, d[2] === 1 ? 23 : 14, 'easy', () => { ang = steer(p, dir); }); t.diagnostic(`${d} → ${(ang * 57.3).toFixed(1)}°`); assert.ok(ang < 0.09); }
});
