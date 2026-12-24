import * as THREE from 'three';
import { Blueprint, quadGeometry, box, tube, patch, loft, move, cubeSphere, wing, rotY, type Quad, type P3 } from './kit';

export function missileQuads(len: number, r: number, k = 1): Quad[] {
  const s = Math.max(6, Math.round(8 * k)), q = [...tube([0, 0, -len / 2 + 0.35], [0, 0, len / 2], r, r, s, Math.round(6 * k)), ...loft([{ z: -len / 2, w: 0.01, h: 0.01 }, { z: -len / 2 + 0.15, w: r * 0.75, h: r * 0.75 }, { z: -len / 2 + 0.35, w: r, h: r }], s, 0.1)];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), t = Math.sin(a); for (const [z, ch, sp] of [[len / 2 - 0.4, 0.38, 0.3], [-len / 2 + 0.7, 0.2, 0.17]]) q.push(...wing([{ x: c * r, y: t * r, z: z - ch * 0.3, c: ch * 1.3, t: 0.03 }, { x: c * (r + sp * len / 3), y: t * (r + sp * len / 3), z: z + ch * 0.2, c: ch * 0.7, t: 0.03 }], 2, 2)); }
  return q;
}
const wheels = (x: number[], y: number, z: number, r: number): Quad[] => x.flatMap(e => [...tube([e, y, z], [e, y, z + 0.5], r, r, 10), ...tube([e, y, z + 0.5], [e, y, z + 0.52], r, 0.1, 10)]);
/** کامیون پایه: کف، کابین، چرخ‌ها. رو به x */
const truck = (L: number): Quad[] => [...box(0, 1.35, 0, L, 0.35, 2.7, Math.round(L * 1.4), 1, 4), ...box(L / 2 - 1.1, 2.4, 0, 2.2, 1.8, 2.6, 4, 4, 5, 0.86), ...box(L / 2 + 0.12, 1.15, 0, 0.2, 0.35, 2.7, 1, 1, 4), ...box(L / 2 - 2.6, 1.95, 0, 0.7, 0.9, 2.4, 2, 2, 4)];
const tyres = (L: number): Quad[] => [...wheels([-L / 2 + 1, -L / 2 + 2.5, L / 2 - 1.6], 0.65, 1.1, 0.65), ...wheels([-L / 2 + 1, -L / 2 + 2.5, L / 2 - 1.6], 0.65, -1.6, 0.65), ...box(-L / 2 + 1.75, 1.05, 0, 3.4, 0.1, 2.5, 3, 1, 3), ...tube([L / 2 - 2.3, 1.6, 1.5], [L / 2 - 2.3, 4.0, 1.42], 0.07, 0.07, 6, 2)];
/** شیشهٔ جلو و پنجره‌های کابین کامیون */
const cab = (L: number): Quad[] => [...patch([L / 2 + 0.005, 2.35, -1.05], [L / 2 + 0.005, 2.35, 1.05], [L / 2 - 0.1, 3.1, 0.98], [L / 2 - 0.1, 3.1, -0.98], 4, 2), ...[-1, 1].flatMap(s => patch([L / 2 - 1.5, 2.35, s * 1.27], [L / 2 - 0.35, 2.35, s * 1.27], [L / 2 - 0.45, 3.1, s * 1.2], [L / 2 - 1.5, 3.1, s * 1.2], 2, 2))];
/** سنگر کیسه‌شنی دور سامانه، با یک ورودی */
const berm = (r: number, h: number, gap = 0.5): Quad[] => { const o: Quad[] = [], n = 44, P = (i: number, k: number): P3 => { const a = gap + (i / n) * (6.2832 - gap * 2), [d, y] = [[0.9, 0], [0.55, h * 0.6], [0.3, h], [-0.3, h], [-0.55, h * 0.6], [-0.9, 0]][k]; return [Math.cos(a) * (r + d), y - 0.15, Math.sin(a) * (r + d)]; }; for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) o.push([P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)]); return o; };
/** جعبهٔ مهمات و بشکه */
const crates = (l: [number, number, number][]): Quad[] => l.flatMap(([x, z, s]) => [...box(x, s * 0.4, z, s * 1.7, s * 0.8, s, 3, 2, 2), ...box(x, s * 0.4, z, s * 1.8, s * 0.14, s * 1.08, 3, 1, 2)]);

export function radarBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', truck(9), box(-1.4, 2.9, 0, 5, 2.7, 2.5, 8, 4, 4), tube([-1.4, 4.2, 0], [-1.4, 7, 0], 0.55, 0.4, 14, 5), box(-1.4, 4.35, 0.7, 1.4, 0.35, 0.8, 3, 1, 2), box(-3.98, 2.9, 0.2, 0.2, 1.5, 1.3, 1, 4, 3), crates([[5.5, 4.6, 1], [7.4, 4.9, 0.8], [-7.5, -3.5, 1.1]]), box(-8.2, 1.1, 3.2, 2.6, 1.5, 1.6, 4, 3, 3)).add('dark', tyres(9), tube([-7, 1.0, 3.2], [-3.9, 2, 1.1], 0.06, 0.06, 6, 5), tube([-8.8, 1.8, 3.2], [-8.8, 2.6, 3.2], 0.1, 0.1, 8, 1)).add('cockpit', cab(9)).add('engine', berm(12.5, 1.5));
  for (const s of [-1, 1]) B.add('dark', tube([-1.4 + s * 2, 1.2, 2.6], [-1.4 + s * 2, 0, 3.4], 0.12, 0.12, 5), tube([-1.4 + s * 2, 1.2, -2.6], [-1.4 + s * 2, 0, -3.4], 0.12, 0.12, 5));
  // آنتن سهمی چرخان با داربست پشت
  const dish: Quad[] = [], N = 20, M = 8, P = (u: number, v: number): P3 => { const x = (u - 0.5) * 9, y = (v - 0.5) * 3.6; return [x, 8.6 + y, -1.1 + 0.055 * x * x + 0.16 * y * y]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) dish.push([P(i / N, j / M), P((i + 1) / N, j / M), P((i + 1) / N, (j + 1) / M), P(i / N, (j + 1) / M)]);
  dish.push(...tube([0, 8.6, -1], [0, 8.6, -3.4], 0.09, 0.06, 5, 3), ...box(0, 8.6, -3.5, 0.7, 0.5, 0.5), ...tube([0, 7, 0], [0, 8.6, -0.9], 0.3, 0.3, 6, 2)); for (const x of [-3, 3]) dish.push(...tube([x, 8.6, -0.5], [0, 7.2, 0.4], 0.07, 0.07, 4));
  B.part('antenna', 'wing', move(dish, -1.4, 0, 0), [[-1.4, 7, 0], [-1.4, 8, 0]]);
  return B;
}
export function commandBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', truck(9), box(-1.4, 3.1, 0, 5.8, 3.1, 2.7, 10, 5, 5), box(-9, 1.5, 2, 5, 3, 3, 8, 5, 5), box(-9, 3.2, 2, 1.6, 0.5, 1.4, 3, 1, 3), box(-1.4, 4.85, -0.4, 1.5, 0.45, 1.2, 3, 1, 3), crates([[4.5, 5, 1], [-6, 6.5, 0.9]])).add('dark', tyres(9), tube([-6.4, 1.6, 2], [-4.4, 2.2, 0.8], 0.07, 0.07, 6, 4), box(-9, 1.35, 3.53, 1.0, 2.2, 0.06, 2, 4, 1)).add('cockpit', cab(9)).add('engine', berm(14, 1.6));
  B.add('wing', tube([-3.6, 4.6, 0.8], [-3.6, 11, 0.8], 0.09, 0.03, 5, 6), tube([-0.4, 4.6, -0.8], [-0.4, 9, -0.8], 0.09, 0.03, 5, 4), move(cubeSphere(0.9, 4), -2, 5.3, 0)); return B;
}
/** پرتابگر: سکوی سه‌ریل چرخان */
export function launcherBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', box(0, 0.8, 0, 5, 0.6, 3.4, 8, 1, 6), tube([0, 1.1, 0], [0, 2.1, 0], 1.3, 0.9, 20, 2), box(1.9, 1.5, 1.1, 0.9, 0.8, 0.7, 2, 2, 2), crates([[5, 3, 1], [5.4, -2.6, 0.9]])).add('dark', wheels([-1.6, 1.6], 0.55, 1.6, 0.55), wheels([-1.6, 1.6], 0.55, -2.1, 0.55)).add('engine', berm(8.5, 1.5)); for (const [x, z] of [[-3.4, 2.6], [3.4, 2.6], [-3.4, -2.6], [3.4, -2.6]]) B.add('dark', tube([x * 0.62, 0.85, z * 0.6], [x, 0.1, z], 0.11, 0.09, 8, 2), tube([x, 0, z], [x, 0.12, z], 0.35, 0.3, 10, 1));
  const rails: Quad[] = []; for (const x of [-1.1, 0, 1.1]) rails.push(...box(x, 3, -0.4, 0.22, 0.3, 5, 1, 1, 8)); rails.push(...box(0, 2.75, 0.8, 2.8, 0.3, 0.4, 5), ...box(0, 2.75, -1.6, 2.8, 0.3, 0.4, 5));
  B.part('rails', 'wing', rails, [[0, 2.1, 0], [1, 2.1, 0]]); return B;
}
export function depotBlueprint(): Blueprint {
  const B = new Blueprint(), S = 16, half = (z0: number, z1: number, r: number, n: number) => { const o: Quad[] = []; for (let i = 0; i < S; i++) for (let j = 0; j < n; j++) { const a = i / S * Math.PI, b = (i + 1) / S * Math.PI, u = z0 + (z1 - z0) * j / n, v = z0 + (z1 - z0) * (j + 1) / n; o.push([[Math.cos(a) * r, Math.sin(a) * r * 0.62, u], [Math.cos(b) * r, Math.sin(b) * r * 0.62, u], [Math.cos(b) * r, Math.sin(b) * r * 0.62, v], [Math.cos(a) * r, Math.sin(a) * r * 0.62, v]]); } return o; };
  B.add('body', half(-14, 14, 9, 16), patch([-9, 0, -14], [9, 0, -14], [6, 5.4, -14], [-6, 5.4, -14], 8, 4), patch([-9, 0, 14], [9, 0, 14], [6, 5.4, 14], [-6, 5.4, 14], 8, 4));
  for (let i = 0; i < 5; i++) B.add('body', box(13.5 + (i % 2) * 3.2, 0.9, -8 + i * 4, 2.6, 1.8, 2.6, 3, 2, 3)).add('dark', box(13.5 + (i % 2) * 3.2, 1.0, -8 + i * 4, 2.7, 0.12, 2.7, 1, 1, 1), box(13.5 + (i % 2) * 3.2, 0.05, -8 + i * 4, 2.9, 0.2, 2.9, 1, 1, 1));
  B.add('dark', patch([-4, 0, 14.06], [4, 0, 14.06], [3.6, 4.2, 14.06], [-3.6, 4.2, 14.06], 6, 3)); return B;
}
export function tankBlueprint(): Blueprint { return new Blueprint().add('body', tube([0, 0, 0], [0, 8, 0], 6.5, 6.5, 24, 6), tube([0, 8, 0], [0, 9.4, 0], 6.5, 0.1, 24, 4)).add('dark', tube([6.6, 0, 0], [6.6, 8.6, 0], 0.15, 0.15, 4, 6)); }
export const treeQuads = (): Quad[] => [...tube([0, 0.4, 0], [0, 3.4, 0], 1.7, 0.15, 5), ...tube([0, 2, 0], [0, 5.2, 0], 1.25, 0.05, 5)];

// ---------- تجهیزات مرحله‌های بعد. خودروها رو به x هستند؛ قطعهٔ guns و rails رو به z- نشانه می‌روند
/** توپ ضدهوایی دولول یدک‌کش در سنگر کیسه‌شنی */
export function aaaBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', tube([0, 0.35, 0], [0, 1.15, 0], 1.25, 0.95, 18, 2), box(0, 0.45, 0, 0.7, 0.35, 5.4, 2, 1, 8), box(0, 0.45, 0, 5.4, 0.35, 0.7, 8, 1, 2), crates([[3.9, 2.7, 0.9], [4.3, -2.2, 0.8], [-3.6, 3.3, 0.8]])).add('dark', wheels([-0.4], 0.55, 2.3, 0.5), wheels([-0.4], 0.55, -2.8, 0.5)).add('engine', berm(6.6, 1.35, 0.35));
  for (const [x, z] of [[2.6, 0], [-2.6, 0], [0, 2.7], [0, -2.7]]) B.add('dark', tube([x, 0, z], [x, 0.5, z], 0.34, 0.12, 10));
  B.part('turret', 'body', [...box(0, 1.55, 0.25, 2.3, 0.75, 2.2, 5, 2, 5, 0.9), ...box(-0.95, 2.05, 0.75, 0.55, 0.6, 0.6, 2, 2, 2), ...box(0.95, 2.05, 0.75, 0.55, 0.6, 0.6, 2, 2, 2), ...box(0, 2.35, 0.95, 0.5, 0.5, 0.35, 2, 2, 1)], [[0, 1.15, 0], [0, 2, 0]]);
  const g: Quad[] = []; for (const x of [-0.62, 0.62]) g.push(...tube([x, 2.05, 0.9], [x, 2.05, -1.0], 0.2, 0.17, 10, 4), ...tube([x, 2.05, -1.0], [x, 2.05, -4.2], 0.085, 0.07, 8, 8), ...tube([x, 2.05, -4.15], [x, 2.05, -4.6], 0.13, 0.13, 8, 1), ...box(x, 2.05, 0.4, 0.42, 0.5, 0.9, 2, 2, 3)); g.push(...box(0, 2.05, -0.1, 1.1, 0.24, 0.3, 4, 1, 1));
  B.part('guns', 'dark', g, [[0, 2.05, 0], [1, 2.05, 0]]); return B;
}
const track = (z: number): Quad[] => { const o: Quad[] = []; for (let i = 0; i < 6; i++) o.push(...tube([-2.5 + i, 0.5, z - 0.24], [-2.5 + i, 0.5, z + 0.24], 0.42, 0.42, 12), ...tube([-2.5 + i, 0.5, z + 0.24], [-2.5 + i, 0.5, z + 0.26], 0.42, 0.08, 12)); return [...o, ...loft([{ z: -3.4, w: 0.27, h: 0.3, y: 0.62 }, { z: -2.8, w: 0.27, h: 0.56, y: 0.56 }, { z: 2.8, w: 0.27, h: 0.56, y: 0.56 }, { z: 3.4, w: 0.27, h: 0.3, y: 0.62 }], 12, 0.35).map(q => q.map(p => [p[2], p[1], z + p[0]] as P3) as Quad)]; };
/** ضدهوایی خودکششی شنی‌دار */
export function spaagBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', box(0, 1.2, 0, 6.6, 0.75, 2.7, 12, 2, 6), box(2.6, 1.5, 0, 1.6, 0.5, 2.6, 3, 1, 5, 0.8), box(-2.2, 1.7, 0, 1.8, 0.25, 2.4, 4, 1, 5), box(-3.35, 1.3, 0.8, 0.2, 0.5, 0.6, 1, 1, 1)).add('dark', track(1.35), track(-1.35), box(-2.2, 1.85, 0, 1.4, 0.06, 1.8, 7, 1, 1));
  B.part('turret', 'body', [...box(0, 2.2, 0.2, 2.5, 1.15, 2.9, 6, 3, 7, 0.82), ...tube([0, 2.8, 1.3], [0, 3.5, 1.3], 0.09, 0.09, 8, 2)], [[0, 1.6, 0], [0, 2.6, 0]]);
  B.part('antenna', 'wing', [...tube([0, 3.5, 1.3], [0, 3.62, 1.3], 0.62, 0.62, 18), ...tube([0, 3.62, 1.3], [0, 3.62, 1.3], 0.62, 0.02, 18), ...box(0, 3.95, 1.3, 1.5, 0.62, 0.16, 6, 3, 1)], [[0, 3.5, 1.3], [0, 4, 1.3]]);
  const g: Quad[] = []; for (const x of [-1.32, 1.32]) g.push(...box(x, 2.3, 0.2, 0.42, 0.5, 1.7, 2, 2, 4), ...tube([x, 2.3, -0.6], [x, 2.3, -3.3], 0.09, 0.07, 8, 7), ...tube([x, 2.3, -3.3], [x, 2.3, -3.65], 0.12, 0.12, 8)); B.part('guns', 'dark', g, [[0, 2.3, 0], [1, 2.3, 0]]); return B;
}
/** کامیون باری با چادر برزنتی */
export function cargoBlueprint(): Blueprint {
  const B = new Blueprint(), hoops: Quad[] = []; B.add('body', truck(8), box(-1.3, 1.95, 1.28, 5.2, 0.8, 0.08, 10, 2, 1), box(-1.3, 1.95, -1.28, 5.2, 0.8, 0.08, 10, 2, 1), box(-3.9, 1.95, 0, 0.08, 0.8, 2.6, 1, 2, 5)).add('dark', tyres(8)).add('cockpit', cab(8));
  const n = 10, P = (i: number, a: number): P3 => { const t = a * Math.PI, sag = 0.05 * Math.sin(i / n * Math.PI * 5) ** 2; return [-3.85 + i / n * 5.1, 2.3 + Math.sin(t) ** 0.55 * (1.35 - sag), Math.cos(t) * 1.3]; }; for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) hoops.push([P(i, j / 9), P(i + 1, j / 9), P(i + 1, (j + 1) / 9), P(i, (j + 1) / 9)]); for (const i of [0, n]) for (let j = 0; j < 9; j++) hoops.push([P(i, j / 9), P(i, (j + 1) / 9), [P(i, 0)[0], 2.3, 0], [P(i, 0)[0], 2.3, 0]]);
  B.add('engine', hoops); return B;
}
const carrier = (): [Quad[], Quad[], Quad[]] => [[...box(0, 1.35, 0, 7, 1.15, 2.8, 12, 3, 6, 0.9), ...box(3.0, 1.75, 0, 1.4, 0.8, 2.5, 3, 2, 5, 0.75), ...box(-0.6, 2.0, 0, 4.2, 0.25, 2.3, 8, 1, 5)], [...wheels([-2.5, 0, 2.5], 0.72, 1.05, 0.72), ...wheels([-2.5, 0, 2.5], 0.72, -1.57, 0.72), ...box(3.52, 1.25, 0, 0.1, 0.3, 2.3, 1, 1, 6)], [...patch([3.72, 1.62, -0.95], [3.72, 1.62, 0.95], [3.5, 2.05, 0.85], [3.5, 2.05, -0.85], 5, 2)]];
/** خودروی رادار کوتاه‌برد: آنتن چرخان و بشقاب رهگیر */
export function srRadarBlueprint(): Blueprint {
  const B = new Blueprint(), [b, d, c] = carrier(); B.add('body', b, box(-1.6, 2.6, 0, 1.8, 1.0, 1.9, 4, 2, 4, 0.9), crates([[5.6, 3.2, 0.9], [-5.4, -3, 1]])).add('dark', d, tube([-1.6, 3.1, 0], [-1.6, 4.3, 0], 0.28, 0.2, 12, 3)).add('cockpit', c).add('engine', berm(8.6, 1.4));
  const q: Quad[] = [], N = 12, M = 5, P = (u: number, v: number): P3 => { const x = (u - 0.5) * 4.2, y = (v - 0.5) * 1.5; return [x, 4.9 + y, -0.35 + 0.1 * x * x + 0.18 * y * y]; }; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) q.push([P(i / N, j / M), P((i + 1) / N, j / M), P((i + 1) / N, (j + 1) / M), P(i / N, (j + 1) / M)]); q.push(...tube([0, 4.3, 0], [0, 4.9, -0.2], 0.16, 0.12, 8, 2), ...tube([0, 4.9, -0.3], [0, 4.6, -1.5], 0.05, 0.05, 6), ...box(0, 4.6, -1.55, 0.35, 0.25, 0.25));
  B.part('antenna', 'wing', move(q, -1.6, 0, 0), [[-1.6, 4.3, 0], [-1.6, 5, 0]]); return B;
}
/** پرتابگر کوتاه‌برد: برجک با چهار لولهٔ موشک */
export function srLauncherBlueprint(): Blueprint {
  const B = new Blueprint(), [b, d, c] = carrier(); B.add('body', b, tube([-0.8, 2.1, 0], [-0.8, 2.6, 0], 1.0, 0.85, 18, 1), crates([[5.2, -3, 0.9]])).add('dark', d).add('cockpit', c).add('engine', berm(7.4, 1.4));
  const r: Quad[] = [...box(0, 3.1, 0.2, 0.9, 1.1, 1.5, 3, 3, 4, 0.85), ...tube([0, 3.35, -0.5], [0, 3.35, -0.9], 0.42, 0.5, 16, 2), ...tube([0, 3.35, -0.9], [0, 3.35, -0.88], 0.5, 0.04, 16)]; for (const x of [-1, 1]) for (const y of [2.85, 3.5]) r.push(...tube([x, y, 1.6], [x, y, -1.9], 0.27, 0.27, 14, 7), ...tube([x, y, -1.9], [x, y, -1.92], 0.27, 0.03, 14), ...tube([x, y, 1.6], [x, y, 1.62], 0.27, 0.03, 14)); for (const y of [2.85, 3.5]) r.push(...box(0, y, 0.2, 2, 0.14, 0.4, 5, 1, 1));
  B.part('rails', 'wing', move(r, -0.8, 0, 0), [[-0.8, 2.6, 0], [0.2, 2.6, 0]]); return B;
}
/** برج فرمان: ساختمان بتنی، دکل مشبک و بشقاب‌ها */
export function towerBlueprint(): Blueprint {
  const B = new Blueprint(), L: Quad[] = [], H = 46, w = (y: number) => 3.4 - 2.5 * (y / H), S = [[1, 1], [1, -1], [-1, -1], [-1, 1]], p = (k: number, y: number): P3 => [S[k % 4][0] * w(y), 9 + y, S[k % 4][1] * w(y)];
  B.add('body', box(0, 4.5, 0, 22, 9, 15, 14, 5, 10), box(0, 9.25, 0, 22.8, 0.5, 15.8, 8, 1, 6), box(8, 10.6, 4, 3.4, 2.2, 3.4, 3, 2, 3), box(-8, 10.2, -4, 2.6, 1.5, 4, 3, 2, 4), box(-15, 1.6, 0, 6, 3.2, 5, 6, 3, 5)).add('cockpit', ...[-1, 1].flatMap(s => [2.9, 6.3].map(y => patch([-10, y, s * 7.53], [10, y, s * 7.53], [10, y + 1.5, s * 7.53], [-10, y + 1.5, s * 7.53], 12, 1))));
  for (let y = 0; y < H; y += H / 12) { const n = y + H / 12; for (let k = 0; k < 4; k++) L.push(...tube(p(k, y), p(k, n), 0.2, 0.18, 6), ...tube(p(k, y), p(k + 1, n), 0.09, 0.09, 4), ...tube(p(k + 1, y), p(k, n), 0.09, 0.09, 4), ...tube(p(k, n), p(k + 1, n), 0.1, 0.1, 4)); } L.push(...tube([0, 9 + H, 0], [0, 9 + H + 9, 0], 0.16, 0.05, 6, 4)); B.add('dark', L);
  const dish = (x: number, y: number, z: number, r: number, a: number) => move(rotY([...loft([{ z: 0, w: 0.1, h: 0.1 }, { z: 0.12 * r, w: r * 0.5, h: r * 0.5 }, { z: 0.42 * r, w: r, h: r }], 20, 0.25), ...tube([0, 0, 0], [0, 0, r * 0.8], 0.06, 0.06, 5)], a), x, y, z); B.add('wing', dish(0, 30, 2.6, 1.9, 0.4), dish(1.6, 38, -1, 1.5, 2.4), dish(-2, 34, 0, 1.7, -1.4), dish(6, 13.4, -4, 2.8, 1.1), dish(-1, 12.6, 5, 2.2, -0.3), move(cubeSphere(2.3, 6), -8.5, 12.4, 4)); B.add('engine', berm(27, 1.6, 0.3)); return B;
}
/** پل بتنی روی رود: طول ۱ در راستای x */
export const bridgeQuads = (L: number, W: number): Quad[] => { const o: Quad[] = [...box(0, 0, 0, L, 1.1, W, 20, 1, 4), ...box(0, 1.1, W / 2 - 0.3, L, 1.1, 0.35, 30, 1, 1), ...box(0, 1.1, -W / 2 + 0.3, L, 1.1, 0.35, 30, 1, 1)]; for (let x = -L / 2 + 14; x < L / 2 - 8; x += 24) o.push(...box(x, -7, 0, 2.4, 13, W * 0.8, 1, 6, 4)); return o; };
