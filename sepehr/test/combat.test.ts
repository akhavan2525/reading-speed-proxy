import test from 'node:test'; import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Sim } from '../src/combat/sim'; import { DIFFICULTY } from '../src/data/difficulty'; import { createMissile } from '../src/combat/missile'; import { steer } from '../src/flight/autopilot'; import { radarSees, detectRange } from '../src/combat/radar'; import { createPlane } from '../src/combat/entities';

/** موشک دشمن از ۳ کیلومتری پشت یا جلو؛ واکنش بازیکن: هیچ / فلر / مانور / هر دو */
function duel(kind: string, react: string, n = 60) {
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const s = new Sim({ ...DIFFICULTY.normal, damage: 0.01, enemies: 1 }, 100 + i), p = s.player; s.planes.length = 1; s.sams.forEach(q => { q.radar.alive = false; }); s.flak.off = true;
    p.pos.set(i * 20, 4500, 12000); p.vel.set(0, 0, -270); p.ctrl.throttle = 0.7;
    const from = p.pos.clone().add(new Vector3(((i * 37) % 11 - 5) * 220, -100 + i * 5, 2600 * (i % 3 ? 1 : -1))), dir = p.pos.clone().sub(from).normalize();
    const e = createPlane('mig29', 'enemy', from, 0, 250); const m = createMissile(kind, 'enemy', e, p, from, dir.clone().multiplyScalar(260), dir, s.rng); s.launch(m);
    let hit = false; s.bus.on('damage', d => { if (d.p === p) hit = true; });
    for (let k = 0; k < 14 * 60 && m.alive; k++) {
      const los = m.pos.clone().sub(p.pos), tti = los.length() / Math.max(100, m.closing || 500);
      p.ctrl.pitch = p.ctrl.roll = 0;
      if (react !== 'none' && react !== 'flare' && tti < 3.5) { const side = new Vector3().crossVectors(los.normalize(), new Vector3(0, 1, 0)); if (side.dot(p.vel) < 0) side.negate(); if (tti < 1.3) side.addScaledVector(los, 1.2); side.y -= 0.3; steer(p, side.normalize(), 4); p.ctrl.throttle = 0.6; }
      if ((react === 'flare' || react === 'both') && tti < 2.6) s.dropFlares(p);
      s.step(1 / 60);
    }
    if (hit) hits++;
  }
  return hits / n;
}
test('فرار از موشک حرارتی: فلر و مانور هر دو اثر دارند و موشک گاهی خطا می‌رود', t => {
  const r = Object.fromEntries(['none', 'flare', 'break', 'both'].map(k => [k, duel('r73', k)])); t.diagnostic(JSON.stringify(r));
  assert.ok(r.none > 0.7 && r.none < 1); assert.ok(r.flare < r.none - 0.25); assert.ok(r.break < r.none); assert.ok(r.both < 0.4);
});
test('رادار: پشت کوه دیده نمی‌شود، بالای کوه دیده می‌شود، محفظهٔ باز برد را زیاد می‌کند', t => {
  const s = new Sim(DIFFICULTY.normal), p = s.player; let hid = 0, vis = 0, n = 0;
  for (let z = 5000; z > -4000; z -= 300) { const V = [[900, 5200], [-600, 2200], [1300, -700], [200, -3600], [1500, -6400]]; let i = 0; while (i < 3 && z < V[i + 1][1]) i++; const k = (z - V[i][1]) / (V[i + 1][1] - V[i][1]), x = V[i][0] + (V[i + 1][0] - V[i][0]) * k;
    n++; p.pos.set(x, s.hf.ground(x, z) + 130, z); if (!radarSees(s.sam.eye, 60000, p, s.hf).visible) hid++; p.pos.y = 3500; if (radarSees(s.sam.eye, 60000, p, s.hf).visible) vis++; }
  t.diagnostic(`کف دره پنهان ${hid}/${n}، ارتفاع بالا دیده‌شده ${vis}/${n}، برد تمیز ${detectRange(21000, 0.05).toFixed(0)} محفظهٔ باز ${detectRange(21000, 0.6).toFixed(0)}`);
  assert.ok(hid / n > 0.7); assert.ok(vis / n > 0.85);
});
/** بازیکن بی‌هدف بالای کوه‌ها می‌چرخد؛ دشمن باید زنده بماند و حمله کند */
test('هوش مصنوعی به کوه نمی‌خورد، شلیک می‌کند و از خود دفاع می‌کند', t => {
  const agg: any = {}; let crashed = 0, total = 0;
  for (const lv of ['easy', 'normal', 'hard', 'nightmare']) {
    let dmg = 0, launches = 0, decoys = 0; const states = new Set<string>();
    for (let seed = 0; seed < 5; seed++) {
      const s = new Sim({ ...DIFFICULTY[lv], limited: false, damage: 0.0001 }, seed + 1), p = s.player; s.sams.forEach(q => { q.radar.alive = false; }); s.flak.off = true; s.alerted = true; p.pos.set(500, 2600, -3000); p.missiles = 0;
      s.bus.on('kill', k => { if (k.by === 'terrain' && k.p !== p) crashed++; }); s.bus.on('launch', d => { if (d.m.side === 'enemy') launches++; }); s.bus.on('decoy', d => { if (d.d.side === 'enemy') decoys++; }); total += s.enemies().length + 1;
      let shots = 0; for (let k = 0; k < 110 * 60; k++) { const a = k / 60 * 0.09; steer(p, new Vector3(Math.sin(a), k % 1200 < 600 ? 0.12 : -0.1, -Math.cos(a)), 2); p.ctrl.throttle = 0.8; if (k % 900 === 899) { const e = s.enemies()[0]; if (e) { p.missiles = p.external = 1; s.fireMissile(p, e); } } s.step(1 / 60); for (const q of s.pilots.values()) states.add(q.state); shots += s.bullets.filter(b => b.alive && b.side === 'enemy').length ? 1 : 0; }
      dmg += s.stats.damageTaken / 0.0001;
    }
    agg[lv] = { dmg: Math.round(dmg / 5), launches: launches / 5, decoys: decoys / 5, states: [...states].join(',') };
  }
  t.diagnostic(JSON.stringify(agg)); t.diagnostic(`برخورد با زمین ${crashed}/${total}`);
  assert.ok(crashed / total <= 0.05); assert.ok(agg.nightmare.dmg > agg.easy.dmg); assert.ok(agg.normal.launches > 0);
});

test('قفل خودکار: با رسیدن دماغه به هدف، خودش انتخاب و قفل می‌کند و خبر می‌دهد', () => {
  const s = new Sim({ ...DIFFICULTY.normal, enemies: 1 }, 5), p = s.player, r = s.sam.radar; s.autoLock = true; s.flak.off = true; let said = 0; s.bus.on('locked', () => said++);
  p.pos.set(r.pos.x, r.pos.y + 3200, r.pos.z + 6000); const at = (v: Vector3) => { const d = v.clone().sub(p.pos).normalize(); p.quat.setFromUnitVectors(new Vector3(0, 0, -1), d); p.vel.copy(d).multiplyScalar(240); };
  p.target = null; at(p.pos.clone().add(new Vector3(9000, 500, 0))); for (let i = 0; i < 20; i++) s.step(1 / 60); assert.equal(p.target, null);
  at(r.pos); for (let i = 0; i < 130; i++) { at(r.pos); s.step(1 / 60); }
  assert.ok(p.target && (p.target as any).kind === 'ground'); assert.ok(p.lock >= 1); assert.equal(said, 1); assert.equal(s.weaponFor(p, p.target).id, 'spear3'); const n = p.agm; assert.ok(s.fireMissile(p, p.target)); for (let i = 0; i < 40; i++) s.step(1 / 60); assert.equal(p.agm, n - 1);
});
