import * as THREE from 'three';
import { Blueprint, quadGeometry, box, tube, patch, loft, move, cubeSphere, wing, type Quad, type P3 } from './kit';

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
/** درخت با تاج برگ (aLeaf=1) و تنه: ۰ بلوط، ۱ سرو، ۲ بوته */
export function realTree(kind: 0 | 1 | 2, n: number, far = false): THREE.BufferGeometry {
  const j = (q: Quad[], a: number, s: number): Quad[] => q.map(f => f.map(p => { const k = 1 + a * Math.sin(p[0] * 5.1 + s) * Math.sin(p[1] * 4.3 + s * 2) * Math.sin(p[2] * 4.7 + s * 3); return [p[0] * k, p[1] * k, p[2] * k] as P3; }) as Quad);
  const blob = (x: number, y: number, z: number, r: number, sy: number, s: number) => move(j(cubeSphere(r, n, sy), 0.5, s), x, y, z);
  const leaf = kind === 0 && far ? blob(0.05, 2.55, 0, 1.75, 0.8, 1) : kind === 0 ? [...blob(0, 2.75, 0, 1.55, 0.85, 1), ...blob(0.95, 2.2, 0.4, 0.95, 0.8, 4), ...blob(-0.8, 2.3, -0.6, 0.95, 0.85, 7)] : kind === 1 ? blob(0, 2.7, 0, 0.75, 3.1, 2) : blob(0, 0.42, 0, 0.85, 0.72, 3), trunk = kind === 2 || far ? [] : tube([0, 0, 0], [0.06, kind ? 0.7 : 2.0, 0.03], 0.2, 0.12, 5, 1), g = quadGeometry([...leaf, ...trunk]), a = new Float32Array(g.getAttribute('position').count); a.fill(1, 0, leaf.length * 6); g.setAttribute('aLeaf', new THREE.BufferAttribute(a, 1)); g.deleteAttribute('aQ'); g.deleteAttribute('aR'); return g;
}
export const treeQuads = (): Quad[] => [...tube([0, 0.4, 0], [0, 3.4, 0], 1.7, 0.15, 5), ...tube([0, 2, 0], [0, 5.2, 0], 1.25, 0.05, 5)];
export const buildingQuads = (): Quad[] => box(0, 0.5, 0, 1, 1, 1, 4, 6, 4);
export const domeQuads = (): Quad[] => [...box(0, 0.25, 0, 1, 0.5, 1, 5, 3, 5), ...cubeSphere(0.36, 5, 1.15).filter(q => q.some(p => p[1] > 0)).map(q => q.map(p => [p[0], p[1] + 0.5, p[2]] as P3) as Quad), ...tube([0.46, 0.5, 0.46], [0.46, 1.5, 0.46], 0.05, 0.035, 6, 5), ...tube([-0.46, 0.5, 0.46], [-0.46, 1.5, 0.46], 0.05, 0.035, 6, 5)];
