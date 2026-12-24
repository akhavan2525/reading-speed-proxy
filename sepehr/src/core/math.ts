import { Vector3 } from 'three';
export const DEG = Math.PI / 180;
export const G0 = 9.81;
export const clamp = (v: number, a = 0, b = 1): number => v < a ? a : v > b ? b : v;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** میرایی نمایی مستقل از نرخ فریم */
export const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);
export const wrapPi = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const heading = (v: Vector3) => (Math.atan2(v.x, -v.z) / DEG + 360) % 360;

/** کمترین فاصلهٔ دو نقطهٔ متحرک در یک گام زمانی (برخورد پیوسته) */
export function closestApproach(rel: Vector3, relVel: Vector3, dt: number) {
  const vv = relVel.lengthSq();
  const t = vv > 1e-6 ? clamp(-rel.dot(relVel) / vv, 0, dt) : 0;
  const x = rel.x + relVel.x * t, y = rel.y + relVel.y * t, z = rel.z + relVel.z * t;
  return { t, d: Math.sqrt(x * x + y * y + z * z) };
}

/** زمان رسیدن پرتابه به هدف متحرک؛ null یعنی نمی‌رسد */
export function interceptTime(rel: Vector3, relVel: Vector3, speed: number): number | null {
  const a = relVel.lengthSq() - speed * speed, b = 2 * rel.dot(relVel), c = rel.lengthSq();
  if (Math.abs(a) < 1e-6) return b < 0 ? -c / b : null;
  const D = b * b - 4 * a * c;
  if (D < 0) return null;
  const s = Math.sqrt(D), t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
  const t = Math.min(t1 > 0 ? t1 : Infinity, t2 > 0 ? t2 : Infinity);
  return Number.isFinite(t) ? t : null;
}
