import { Vector3 } from 'three';
import type { Sim } from '../combat/sim';
import { MISSION } from '../data/mission';
import { clamp, lerp } from '../core/math';
import { steer } from './autopilot';

/** پرواز نمایشی منو: گشت آرام بالای دره، با غلت محدود و بدون نیاز به سامانهٔ ضدبرخورد */
const V = MISSION.terrain.valley, d = new Vector3(), LOOK = 3200, HIGH = 420;
const mid = (z: number) => { const i = Math.max(1, V.findIndex(w => w[1] < z)), a = V[i - 1], b = V[i]; return lerp(a[0], b[0], clamp((z - a[1]) / (b[1] - a[1]))); };
/** بلندترین زمین جلوی مسیر؛ نقطه‌های دورتر کم‌اثرترند چون برای بالا رفتن وقت هست */
const topAhead = (s: Sim, x: number, z: number, vx: number, vz: number) => { let t = -1e9; for (let k = 0; k <= 8; k++) { const r = k / 8 * LOOK; t = Math.max(t, s.hf.ground(x + vx * r, z + vz * r) - r * 0.06); } return t; };

export function demoStart(s: Sim) { const p = s.player, z = 7600, x = mid(z); p.pos.set(x, topAhead(s, x, z, 0, -1) + HIGH, z); p.ppos.copy(p.pos); }
/** یک گام؛ true یعنی مسیر تمام شد و باید از اول شروع شود */
export function demoFly(s: Sim, dir: Vector3, dt: number) {
  const p = s.player, h = Math.hypot(p.vel.x, p.vel.z) || 1; if (p.pos.z < -4500) return true;
  let x = 0; for (let k = 1; k <= 8; k++) x += mid(p.pos.z - k / 8 * LOOK) / 8;
  d.set((x - p.pos.x) * 0.3, clamp(topAhead(s, p.pos.x, p.pos.z, p.vel.x / h, p.vel.z / h) + HIGH - p.pos.y, -260, 700), -LOOK * 0.6).normalize();
  dir.lerp(d, 1 - Math.exp(-dt * 0.6)).normalize(); steer(p, dir, 0.6, 0.4); p.ctrl.throttle = 0.7; s.step(dt); return false;
}
