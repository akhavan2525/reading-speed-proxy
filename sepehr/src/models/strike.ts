import { Blueprint, quadGeometry, box, tube, patch, loft, wing, mirror, type Quad, type P3 } from './kit';
import { missileQuads } from './objects';

const wheel = (x: number, z: number, r: number): Quad[] => [...tube([x, r, z], [x, r, z + 0.55], r, r, 14), ...tube([x, r, z + 0.55], [x, r, z + 0.57], r, r * 0.35, 14), ...tube([x, r, z], [x, r, z - 0.02], r, r * 0.35, 14)];
/** خودروی سنگین چهارمحور، کابین رو به x */
function chassis(B: Blueprint, L: number) {
  B.add('body', box(0, 1.45, 0, L, 0.45, 2.6, 16, 1, 4), box(L / 2 - 1.2, 2.55, 0, 2.4, 1.9, 2.9, 5, 4, 6, 0.9), box(L / 2 - 3.1, 2.2, 0, 1.2, 1.1, 2.7, 3, 2, 5), box(L / 2 + 0.1, 1.15, 0, 0.25, 0.5, 2.9, 1, 1, 5));
  for (const x of [-L / 2 + 1.1, -L / 2 + 2.8, L / 2 - 4.6, L / 2 - 1.6]) B.add('dark', wheel(x, 0.95, 0.72), wheel(x, -1.5, 0.72)); B.add('dark', box(0, 0.95, 0, L - 1, 0.3, 1.2, 10, 1, 2)); for (const s of [-1, 1]) for (const x of [-L / 2 + 0.6, L / 2 - 3.6]) B.add('dark', tube([x, 1.4, s * 1.3], [x, 0.05, s * 1.75], 0.12, 0.16, 8, 2), tube([x, 0, s * 1.75], [x, 0.12, s * 1.75], 0.42, 0.36, 10));
  B.add('cockpit', patch([L / 2 + 0.01, 2.45, -1.2], [L / 2 + 0.01, 2.45, 1.2], [L / 2 - 0.1, 3.25, 1.12], [L / 2 - 0.1, 3.25, -1.12], 5, 2), ...[-1, 1].map(s => patch([L / 2 - 1.7, 2.45, s * 1.42], [L / 2 - 0.4, 2.45, s * 1.42], [L / 2 - 0.5, 3.2, s * 1.36], [L / 2 - 1.7, 3.2, s * 1.36], 2, 2)));
}
/** سکوی خودرویی موشک: محفظه از پشت بلند می‌شود. arm زاویهٔ ایستادن */
export function telBlueprint(r: number, len: number): Blueprint {
  const B = new Blueprint(), L = 13, y = 1.9 + r; chassis(B, L); const q: Quad[] = [...tube([-L / 2 - 0.2, y, 0], [-L / 2 + len, y, 0], r, r, 22, 14), ...tube([-L / 2 + len, y, 0], [-L / 2 + len + 0.35, y, 0], r, r * 0.55, 22), ...tube([-L / 2 - 0.2, y, 0], [-L / 2 - 0.25, y, 0], r, 0.05, 22)]; for (const x of [0.6, len * 0.35, len * 0.7]) q.push(...tube([-L / 2 + x, y, 0], [-L / 2 + x + 0.35, y, 0], r * 1.09, r * 1.09, 22));
  B.part('arm', 'body', q, [[-L / 2 + 0.3, 1.9, 0], [-L / 2 + 0.3, 1.9, 1]]); B.add('dark', tube([-1, 1.7, 0.7], [-1, 2.2, 0.7], 0.2, 0.16, 8), tube([-1, 1.7, -0.7], [-1, 2.2, -0.7], 0.2, 0.16, 8)); return B;
}
/** کامیون پهپاد: پنج ردیف خانهٔ پرتاب مایل */
export function droneTruckBlueprint(): Blueprint {
  const B = new Blueprint(), L = 11; chassis(B, L); const q: Quad[] = []; for (let i = 0; i < 5; i++) { q.push(...box(-1.9, 2.35 + i * 0.72, 0, 5.6, 0.08, 2.7, 8, 1, 5)); for (const z of [-1.35, 1.35]) q.push(...tube([-4.6, 2.35 + i * 0.72, z], [-4.6, 3.07 + i * 0.72, z], 0.07, 0.07, 6), ...tube([0.8, 2.35 + i * 0.72, z], [0.8, 3.07 + i * 0.72, z], 0.07, 0.07, 6)); } q.push(...box(-1.9, 5.98, 0, 5.8, 0.12, 2.9, 8, 1, 5));
  B.part('arm', 'body', q, [[-4.6, 1.9, 0], [-4.6, 1.9, 1]]); return B;
}
/** پهپاد بال‌مثلثی با ملخ عقب، دماغه رو به z- */
export function droneQuads(): Quad[] {
  const half = wing([{ x: 0.12, y: 0, z: -1.0, c: 2.5, t: 0.1 }, { x: 1.35, y: 0, z: 0.75, c: 0.95, t: 0.06 }], 5, 5), fin = wing([{ x: 1.35, y: -0.32, z: 1.0, c: 0.75, t: 0.05 }, { x: 1.36, y: 0.42, z: 1.15, c: 0.55, t: 0.05 }], 2, 2);
  return [...loft([{ z: -1.75, w: 0.02, h: 0.02 }, { z: -1.45, w: 0.17, h: 0.17 }, { z: -0.6, w: 0.24, h: 0.24 }, { z: 1.2, w: 0.2, h: 0.2 }, { z: 1.55, w: 0.1, h: 0.1 }], 12, 0.25), ...half, ...mirror(half), ...fin, ...mirror(fin), ...box(0, 0, 1.63, 1.24, 0.11, 0.03, 6, 1, 1), ...tube([0, 0, 1.55], [0, 0, 1.75], 0.09, 0.03, 10)];
}
/** کروز: بدنهٔ استوانه‌ای، بال باز، ورودی هوای زیر شکم */
export function cruiseQuads(open = true): Quad[] {
  const w = wing([{ x: 0.26, y: 0, z: -0.45, c: 0.75, t: 0.09 }, { x: 1.7, y: 0.03, z: -0.05, c: 0.5, t: 0.08 }], 5, 3), o: Quad[] = [...loft([{ z: -3.2, w: 0.02, h: 0.02 }, { z: -2.95, w: 0.17, h: 0.17 }, { z: -2.4, w: 0.29, h: 0.29 }, { z: 2.2, w: 0.29, h: 0.29 }, { z: 3.0, w: 0.2, h: 0.2 }], 16, 0.3), ...(open ? [...w, ...mirror(w)] : []), ...box(0, -0.38, 1.0, 0.3, 0.24, 1.2, 2, 1, 4, 0.8)];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); o.push(...wing([{ x: c * 0.24, y: s * 0.24, z: 2.25, c: 0.55, t: 0.06 }, { x: c * 0.72, y: s * 0.72, z: 2.5, c: 0.36, t: 0.05 }], 2, 2)); } return o;
}
/** بالستیک: بدنهٔ دو پله و دماغهٔ چندسرجنگی */
export function ballisticQuads(): Quad[] {
  const o: Quad[] = [...loft([{ z: -5.6, w: 0.03, h: 0.03 }, { z: -5.2, w: 0.3, h: 0.3 }, { z: -4.0, w: 0.62, h: 0.62 }, { z: -2.7, w: 0.75, h: 0.75 }, { z: 4.9, w: 0.75, h: 0.75 }], 22, 0.45), ...tube([0, 0, 4.9], [0, 0, 5.5], 0.4, 0.62, 18, 2), ...tube([0, 0, -2.7], [0, 0, -2.5], 0.8, 0.8, 22), ...tube([0, 0, 1.2], [0, 0, 1.4], 0.79, 0.79, 22)];
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); o.push(...wing([{ x: c * 0.72, y: s * 0.72, z: 3.7, c: 1.2, t: 0.05 }, { x: c * 1.35, y: s * 1.35, z: 4.5, c: 0.6, t: 0.04 }], 2, 2)); } return o;
}
export const warheadQuads = (): Quad[] => loft([{ z: -4.2, w: 0.05, h: 0.05 }, { z: -2.8, w: 0.55, h: 0.55 }, { z: 1.6, w: 1.5, h: 1.5 }, { z: 2.1, w: 1.35, h: 1.35 }], 16, 0.7);
export const GEO = { drone: () => quadGeometry(droneQuads()), cruise: () => quadGeometry(cruiseQuads()), graphite: () => quadGeometry(cruiseQuads()), folded: () => quadGeometry(cruiseQuads(false)), multi: () => quadGeometry(ballisticQuads()), warhead: () => quadGeometry(warheadQuads()), sam: () => quadGeometry(missileQuads(5, 0.18)) };

/** آشیانهٔ هلالی با درِ باز؛ دهانه رو به z- (سمت باند) */
export function hangarBlueprint(): Blueprint {
  const B = new Blueprint(), S = 20, W = 19, H = 12, D = 17, P = (i: number, r: number, z: number): P3 => { const a = i / S * Math.PI; return [Math.cos(a) * W * r, Math.sin(a) * H * r, z]; }, sh: Quad[] = [], ribs: Quad[] = [], back: Quad[] = [];
  for (let i = 0; i < S; i++) { for (let j = 0; j < 12; j++) sh.push([P(i, 1, -D + j * D / 6), P(i + 1, 1, -D + j * D / 6), P(i + 1, 1, -D + (j + 1) * D / 6), P(i, 1, -D + (j + 1) * D / 6)]); for (let j = 0; j <= 6; j++) { const z = -D + j * D / 3; ribs.push([P(i, 1.025, z - 0.35), P(i + 1, 1.025, z - 0.35), P(i + 1, 1.025, z + 0.35), P(i, 1.025, z + 0.35)]); } back.push([P(i, 1, D), P(i + 1, 1, D), [P(i + 1, 1, D)[0], 0, D], [P(i, 1, D)[0], 0, D]]); }
  B.add('body', sh).add('wing', ribs).add('dark', back, box(0, 0.06, 0, W * 1.9, 0.12, D * 2, 10, 1, 10)); for (const s of [-1, 1]) B.add('body', box(s * 24, 4.5, -D - 0.6, 12, 9, 0.5, 6, 5, 1), box(s * 24, 1.2, 3, 5, 2.4, 7, 4, 2, 5)); B.add('engine', box(-9, 1, 8, 3, 2, 2.4, 3, 2, 2), box(9, 1.3, 9, 2.6, 2.6, 5, 2, 2, 4));
  // نیم‌رخ یک جنگنده داخل آشیانه
  const w = wing([{ x: 1, y: 2.2, z: -2, c: 5.5, t: 0.05 }, { x: 5.6, y: 2.2, z: 1.8, c: 1.6, t: 0.04 }], 4, 3), f = wing([{ x: 1.4, y: 2.4, z: 3.2, c: 2.8, t: 0.05 }, { x: 1.8, y: 5.2, z: 5, c: 1.3, t: 0.04 }], 3, 2); B.add('store', loft([{ z: -9.5, w: 0.05, h: 0.05, y: 2.2 }, { z: -7, w: 0.6, h: 0.65, y: 2.3 }, { z: -3, w: 1.0, h: 1.1, y: 2.4 }, { z: 2, w: 1.9, h: 0.8, y: 2.2 }, { z: 7, w: 1.4, h: 0.6, y: 2.2 }], 12, 0.8), w, mirror(w), f, mirror(f)); return B;
}
/** نیروگاه: سالن توربین، دودکش‌ها، ترانس‌ها و دکل‌های برق */
export function powerBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('store', box(0, 8, 0, 46, 16, 24, 20, 7, 10), box(0, 17.2, 0, 40, 2.4, 9, 16, 1, 4), box(31, 5, 2, 15, 10, 18, 6, 4, 8), box(-32, 4, -4, 14, 8, 12, 6, 3, 5)).add('cockpit', ...[-1, 1].map(s => patch([-21, 10, s * 12.03], [21, 10, s * 12.03], [21, 13.4, s * 12.03], [-21, 13.4, s * 12.03], 24, 2)));
  for (const x of [-13, 5, 23]) B.add('wing', tube([x, 0, 24], [x, 44, 24], 2.6, 1.9, 22, 14), tube([x, 38, 24], [x, 40, 24], 2.3, 2.25, 22), tube([x, 9, 12], [x, 9, 23], 1.1, 1.1, 12, 4)); for (const x of [-34, -24]) B.add('store', tube([x, 0, 22], [x, 10, 22], 5, 5, 24, 5), tube([x, 10, 22], [x, 11.4, 22], 5, 0.1, 24, 2));
  for (let i = 0; i < 5; i++) { const x = -26 + i * 12, z = -26; B.add('engine', box(x, 2.4, z, 5.6, 4, 3.6, 6, 4, 4), box(x, 2.2, z + 2.4, 5, 3, 0.7, 10, 1, 1)); for (const d of [-1.7, 0, 1.7]) B.add('store', tube([x + d, 4.4, z], [x + d, 7, z], 0.32, 0.2, 10, 6)); B.add('dark', box(x, 0.2, z, 8, 0.4, 6, 3, 1, 3)); }
  // جزئیات سالن: ستونک‌ها، سقف فلزی، درها، دریچه‌ها، نوار دودکش‌ها و کمربند مخزن‌ها
  for (const g of [-1, 1]) { for (let x = -22; x <= 22; x += 4) B.add('wing', box(x, 5, g * 12.2, 0.5, 9.6, 0.5, 1, 4, 1), box(x, 14.8, g * 12.2, 0.5, 2.4, 0.5)); for (const x of [-15, -3, 11]) B.add('dark', box(x + 1, 2.6, g * 12.1, 3, 5.2, 0.3, 3, 5, 1)); B.add('wing', box(0, 16.1, g * 11.4, 47, 0.5, 1.8, 20, 1, 1), box(31, 10.1, 2 + g * 8.6, 16, 0.4, 1.2, 6, 1, 1)); for (let x = -17; x <= 17; x += 4.8) B.add('dark', box(x, 17.2, g * 4.55, 3, 1.3, 0.2, 3, 2, 1)); }
  B.add('wing', box(0, 16.15, 0, 44, 0.3, 21, 22, 1, 6), box(31, 10.2, 2, 13, 0.3, 15, 6, 1, 6), box(-32, 8.2, -4, 13, 0.3, 11, 6, 1, 4), ...[-14, 0, 14].map(x => tube([x, 18.4, 0], [x, 20.6, 0], 1.7, 1.7, 14, 2)), ...[26, 31, 36].map(x => box(x, 11.2, 2, 3, 1.8, 6, 3, 2, 4)));
  for (const x of [-13, 5, 23]) for (const y of [31, 36, 41]) { const r = 2.62 - 0.7 * y / 44; B.add('store', tube([x, y, 24], [x, y + 2.4, 24], r + 0.06, r + 0.02, 22, 1)); }
  for (const x of [-34, -24]) { for (const y of [0.3, 3.4, 6.6, 9.6]) B.add('wing', tube([x, y, 22], [x, y + 0.35, 22], 5.12, 5.12, 24)); B.add('dark', box(x + 0.4, 5, 16.9, 0.9, 10, 0.12, 2, 14, 1)); } B.add('engine', box(-29, 0.6, 14.6, 24, 1.2, 0.8, 14, 2, 1), box(-41.4, 0.6, 22, 0.8, 1.2, 15, 1, 2, 9));
  const L: Quad[] = [], pyl = (px: number, pz: number) => { const H = 34, w = (y: number) => 2.8 - 2.2 * y / H, S = [[1, 1], [1, -1], [-1, -1], [-1, 1]], p = (k: number, y: number): P3 => [px + S[k % 4][0] * w(y), y, pz + S[k % 4][1] * w(y)]; for (let y = 0; y < H - 1; y += H / 8) { const n = y + H / 8; for (let k = 0; k < 4; k++) L.push(...tube(p(k, y), p(k, n), 0.17, 0.15, 5), ...tube(p(k, y), p(k + 1, n), 0.08, 0.08, 4), ...tube(p(k + 1, y), p(k, n), 0.08, 0.08, 4)); } for (const y of [22, 27, 32]) L.push(...box(px, y, pz, 0.5, 0.5, 15 - (y - 22) * 0.5, 1, 1, 8)); };
  for (const x of [-40, 0, 40]) pyl(x, -44); for (const s of [-1, 1]) for (const y of [22, 27]) for (const a of [-40, 0]) { let q: P3 = [a, y, -44 + s * 6.5]; for (let i = 1; i <= 8; i++) { const u = i / 8, n: P3 = [a + 40 * u, y - 3.4 * 4 * u * (1 - u), -44 + s * 6.5]; L.push(...tube(q, n, 0.06, 0.06, 4)); q = n; } } B.add('dark', L); return B;
}
