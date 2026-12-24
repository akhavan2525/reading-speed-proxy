import { Vector3, Quaternion } from 'three';
import type { Plane } from '../combat/entities';
import type { Heightfield } from '../world/heightfield';
import { clamp, G0 } from '../core/math';

const l = new Vector3(), up = new Vector3(), q = new Quaternion(), probe = new Vector3();
/**
 * چرخاندن دماغه به سمت یک جهت جهانی. هم خلبان دشمن و هم «هدایت با نشانه» بازیکن از آن استفاده می‌کنند.
 * شتاب لازم برای چرخش با شتاب جبران وزن جمع برداری می‌شود؛ بردار حاصل هم زاویهٔ غلت را می‌دهد هم مقدار جی را.
 * نتیجه: نزدیک هدف بال‌ها خودبه‌خود تراز می‌شوند.
 */
export function steer(p: Plane, dir: Vector3, gain = 2.2, gScale = 1) {
  q.copy(p.quat).invert(); l.copy(dir).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q);
  const ang = Math.acos(clamp(-l.z, -1, 1)), h = Math.hypot(l.x, l.y) || 1e-6;
  const turn = Math.min(p.speed * ang * gain, Math.max(2, p.nAvail * gScale) * G0);
  // نزدیک هدف، تصحیح جانبی نرم‌تر می‌شود. غلت زدن زمان می‌برد و بهرهٔ زیاد باعث می‌شد هواپیما مدام به چپ و راست بغلتد.
  const soft = 0.25 + 0.75 * clamp(ang / 0.12);
  let ax = l.x / h * turn * soft, ay = l.y / h * turn;
  if (ang > 2.6) { ax += turn * 0.3; }                      // هدف درست پشت سر: یک طرف را انتخاب کن
  ax += up.x * G0; ay += up.y * G0;
  // نزدیک صفر جی زاویهٔ غلت تعریف نمی‌شود و فرمان می‌لرزد؛ در اصلاح‌های کوچک، بال‌ها تراز می‌مانند و فقط دماغه پایین می‌رود
  const err = Math.atan2(ax, ang < 0.3 && up.y > 0.4 ? Math.max(ay, 0.45 * G0) : ay), n = Math.max(-1, ay / G0);
  const c = p.ctrl;
  c.roll = clamp(err * 1.7 + p.rate.z * 0.32, -1, 1);
  const d = n - p.nTrim;
  c.pitch = clamp(d >= 0 ? d / Math.max(0.5, p.nAvail * 1.02 - p.nTrim) : d / Math.max(1, p.nTrim + 3), -1, 1) * clamp(1.35 - Math.abs(err) * 0.62, 0.05, 1);
  c.yaw = ang < 0.3 ? clamp(l.x * 2, -1, 1) : 0;
  return ang;
}

/** پیش‌بینی برخورد با زمین در چند ثانیهٔ آینده. ۰ یعنی امن، ۱ یعنی همین حالا بکش بالا */
export function terrainDanger(p: Plane, hf: Heightfield, horizon = 5, margin = 70) {
  let worst = 0;
  for (let t = 0.5; t <= horizon; t += 0.5) {
    probe.copy(p.pos).addScaledVector(p.vel, t);
    const clearance = probe.y - hf.ground(probe.x, probe.z);
    if (clearance < margin) worst = Math.max(worst, 1 - (t - 0.5) / horizon);
  }
  return worst;
}
/**
 * جلوگیری از برخورد با زمین: مانور فرار (چرخاندن بال‌ها، بعد کشیدن با بیشترین جی) را جلوجلو شبیه‌سازی می‌کند
 * و کمترین فاصله از زمین را برمی‌گرداند. فقط وقتی دخالت لازم است که همین حالا آخرین فرصت باشد.
 */
export function escapeClearance(p: Plane, hf: Heightfield, gMax = 9): number {
  up.set(0, 1, 0).applyQuaternion(p.quat);
  const bank = Math.acos(clamp(up.y, -1, 1)), delay = 0.35 + bank / (p.type.aero.rollMax * 0.6 * Math.PI / 180);
  const V = p.speed, g = Math.min(gMax, p.nAvail) * 0.8, hx = p.vel.x, hz = p.vel.z, hl = Math.hypot(hx, hz) || 1;
  let gam = Math.asin(clamp(p.vel.y / Math.max(1, V), -1, 1)), x = p.pos.x, y = p.pos.y, z = p.pos.z, min = 1e9; const dt = 0.25;
  for (let t = 0; t < 8.5; t += dt) {
    if (t > delay) gam = Math.min(1.05, gam + Math.max(0.2, g - Math.cos(gam)) * G0 / V * dt);
    else gam += Math.min(0, p.g * up.y - Math.cos(gam)) * G0 / V * dt;              // تا بال‌ها بچرخند، کشیدن فعلی ادامه دارد
    const c = Math.cos(gam) * V * dt; x += hx / hl * c; z += hz / hl * c; y += Math.sin(gam) * V * dt;
    min = Math.min(min, y - hf.ground(x, z));
  }
  return min;
}
const e = new Vector3();
/** جهت فرار از زمین: مسیر افقی فعلی به‌علاوهٔ بالا */
export function escapeDir(p: Plane, out: Vector3) {
  e.set(p.vel.x, 0, p.vel.z).normalize();
  return out.set(e.x, 1.4, e.z).normalize();
}
