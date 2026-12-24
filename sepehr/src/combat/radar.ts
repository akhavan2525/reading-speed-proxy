import { Vector3 } from 'three';
import type { Plane } from './entities';
import type { Heightfield } from '../world/heightfield';

const d = new Vector3(), f = new Vector3();
/** سطح مقطع راداری: مهمات بیرونی، درِ باز محفظه، چرخ و زاویهٔ دید آن را بالا می‌برند */
export function crossSection(p: Plane, from: Vector3): number {
  const r = p.type.rcs;
  d.copy(from).sub(p.pos).normalize(); f.set(0, 0, -1).applyQuaternion(p.quat);
  const side = 1 - d.dot(f) ** 2;
  return (r.clean + r.perStore * p.external + r.bay * p.bay + r.gear * p.gear) * (1 + 1.6 * side);
}
/** برد کشف متناسب با ریشهٔ چهارم سطح مقطع است */
export const detectRange = (range1: number, rcs: number) => range1 * Math.sqrt(Math.sqrt(rcs));

export function radarSees(eye: Vector3, range1: number, p: Plane, hf: Heightfield): { inRange: boolean; visible: boolean; range: number } {
  const range = detectRange(range1, crossSection(p, eye)), inRange = eye.distanceTo(p.pos) < range;
  return { inRange, range, visible: inRange && hf.clear(eye.x, eye.y, eye.z, p.pos.x, p.pos.y, p.pos.z) };
}

/**
 * پوشش واقعی رادار در یک ارتفاع مشخص، برای نقشهٔ تاکتیکی. در هر سمت، تا جایی که کوه جلو دید را نگرفته
 * پیش می‌رود. چون سنگین است هر فریم فقط چند سمت حساب می‌شود.
 */
export class CoverageMap {
  readonly rays = 72; dist = new Float32Array(72); private i = 0;
  constructor(private hf: Heightfield, readonly eye: Vector3) {}
  update(alt: number, range: number, count = 3) {
    for (let n = 0; n < count; n++) {
      const k = this.i = (this.i + 1) % this.rays, a = k / this.rays * Math.PI * 2, sx = Math.sin(a), sz = -Math.cos(a), step = range / 40;
      let best = -1e9, out = range;
      for (let s = 1; s <= 40; s++) {                      // زاویهٔ مانع تا اینجا در برابر زاویهٔ هدف
        const r = s * step, g = this.hf.ground(this.eye.x + sx * r, this.eye.z + sz * r);
        const target = Math.max(alt, g + 30);
        if ((target - this.eye.y) / r < best) { out = r; break; }
        best = Math.max(best, (g - this.eye.y) / r);
      }
      this.dist[k] = out;
    }
  }
}
