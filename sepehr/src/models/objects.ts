import { Blueprint, box, tube, patch, loft, move, cubeSphere, wing, type Quad, type P3 } from './kit';

export function missileQuads(len: number, r: number, k = 1): Quad[] {
  const s = Math.max(6, Math.round(8 * k)), q = [...tube([0, 0, -len / 2 + 0.35], [0, 0, len / 2], r, r, s, Math.round(6 * k)), ...loft([{ z: -len / 2, w: 0.01, h: 0.01 }, { z: -len / 2 + 0.15, w: r * 0.75, h: r * 0.75 }, { z: -len / 2 + 0.35, w: r, h: r }], s, 0.1)];
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), t = Math.sin(a); for (const [z, ch, sp] of [[len / 2 - 0.4, 0.38, 0.3], [-len / 2 + 0.7, 0.2, 0.17]]) q.push(...wing([{ x: c * r, y: t * r, z: z - ch * 0.3, c: ch * 1.3, t: 0.03 }, { x: c * (r + sp * len / 3), y: t * (r + sp * len / 3), z: z + ch * 0.2, c: ch * 0.7, t: 0.03 }], 2, 2)); }
  return q;
}
const wheels = (x: number[], y: number, z: number, r: number): Quad[] => x.flatMap(e => [...tube([e, y, z], [e, y, z + 0.5], r, r, 10), ...tube([e, y, z + 0.5], [e, y, z + 0.52], r, 0.1, 10)]);
/** کامیون پایه: کف، کابین، چرخ‌ها. رو به x */
const truck = (L: number): Quad[] => [...box(0, 1.35, 0, L, 0.35, 2.7, Math.round(L * 1.4), 1, 4), ...box(L / 2 - 1.1, 2.4, 0, 2.2, 1.8, 2.6, 4, 4, 5, 0.86), ...wheels([-L / 2 + 1, -L / 2 + 2.5, L / 2 - 1.6], 0.65, 1.1, 0.65), ...wheels([-L / 2 + 1, -L / 2 + 2.5, L / 2 - 1.6], 0.65, -1.6, 0.65)];

export function radarBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', truck(9), box(-1.4, 2.9, 0, 5, 2.7, 2.5, 8, 4, 4), tube([-1.4, 4.2, 0], [-1.4, 7, 0], 0.55, 0.4, 10, 5));
  for (const s of [-1, 1]) B.add('dark', tube([-1.4 + s * 2, 1.2, 2.6], [-1.4 + s * 2, 0, 3.4], 0.12, 0.12, 5), tube([-1.4 + s * 2, 1.2, -2.6], [-1.4 + s * 2, 0, -3.4], 0.12, 0.12, 5));
  // آنتن سهمی چرخان با داربست پشت
  const dish: Quad[] = [], N = 20, M = 8, P = (u: number, v: number): P3 => { const x = (u - 0.5) * 9, y = (v - 0.5) * 3.6; return [x, 8.6 + y, -1.1 + 0.055 * x * x + 0.16 * y * y]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) dish.push([P(i / N, j / M), P((i + 1) / N, j / M), P((i + 1) / N, (j + 1) / M), P(i / N, (j + 1) / M)]);
  dish.push(...tube([0, 8.6, -1], [0, 8.6, -3.4], 0.09, 0.06, 5, 3), ...box(0, 8.6, -3.5, 0.7, 0.5, 0.5), ...tube([0, 7, 0], [0, 8.6, -0.9], 0.3, 0.3, 6, 2)); for (const x of [-3, 3]) dish.push(...tube([x, 8.6, -0.5], [0, 7.2, 0.4], 0.07, 0.07, 4));
  B.part('antenna', 'wing', move(dish, -1.4, 0, 0), [[-1.4, 7, 0], [-1.4, 8, 0]]);
  return B;
}
export function commandBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', truck(9), box(-1.4, 3.1, 0, 5.8, 3.1, 2.7, 10, 5, 5), box(-9, 1.5, 2, 5, 3, 3, 8, 5, 5));
  B.add('wing', tube([-3.6, 4.6, 0.8], [-3.6, 11, 0.8], 0.09, 0.03, 5, 6), tube([-0.4, 4.6, -0.8], [-0.4, 9, -0.8], 0.09, 0.03, 5, 4), move(cubeSphere(0.9, 4), -2, 5.3, 0)); return B;
}
/** پرتابگر: سکوی سه‌ریل چرخان */
export function launcherBlueprint(): Blueprint {
  const B = new Blueprint(); B.add('body', box(0, 0.8, 0, 5, 0.6, 3.4, 8, 1, 6), wheels([-1.6, 1.6], 0.55, 1.6, 0.55), wheels([-1.6, 1.6], 0.55, -2.1, 0.55), tube([0, 1.1, 0], [0, 2.1, 0], 1.3, 0.9, 14, 2));
  const rails: Quad[] = []; for (const x of [-1.1, 0, 1.1]) rails.push(...box(x, 3, -0.4, 0.22, 0.3, 5, 1, 1, 8)); rails.push(...box(0, 2.75, 0.8, 2.8, 0.3, 0.4, 5), ...box(0, 2.75, -1.6, 2.8, 0.3, 0.4, 5));
  B.part('rails', 'wing', rails, [[0, 2.1, 0], [1, 2.1, 0]]); return B;
}
export function depotBlueprint(): Blueprint {
  const B = new Blueprint(), S = 16, half = (z0: number, z1: number, r: number, n: number) => { const o: Quad[] = []; for (let i = 0; i < S; i++) for (let j = 0; j < n; j++) { const a = i / S * Math.PI, b = (i + 1) / S * Math.PI, u = z0 + (z1 - z0) * j / n, v = z0 + (z1 - z0) * (j + 1) / n; o.push([[Math.cos(a) * r, Math.sin(a) * r * 0.62, u], [Math.cos(b) * r, Math.sin(b) * r * 0.62, u], [Math.cos(b) * r, Math.sin(b) * r * 0.62, v], [Math.cos(a) * r, Math.sin(a) * r * 0.62, v]]); } return o; };
  B.add('body', half(-14, 14, 9, 16), patch([-9, 0, -14], [9, 0, -14], [6, 5.4, -14], [-6, 5.4, -14], 8, 4), patch([-9, 0, 14], [9, 0, 14], [6, 5.4, 14], [-6, 5.4, 14], 8, 4));
  for (let i = 0; i < 5; i++) B.add('dark', box(13.5 + (i % 2) * 3.2, 0.9, -8 + i * 4, 2.6, 1.8, 2.6, 3, 2, 3)); return B;
}
export function tankBlueprint(): Blueprint { return new Blueprint().add('body', tube([0, 0, 0], [0, 8, 0], 6.5, 6.5, 24, 6), tube([0, 8, 0], [0, 9.4, 0], 6.5, 0.1, 24, 4)).add('dark', tube([6.6, 0, 0], [6.6, 8.6, 0], 0.15, 0.15, 4, 6)); }
export const treeQuads = (): Quad[] => [...tube([0, 0.4, 0], [0, 3.4, 0], 1.7, 0.15, 5), ...tube([0, 2, 0], [0, 5.2, 0], 1.25, 0.05, 5)];
export const buildingQuads = (): Quad[] => box(0, 0.5, 0, 1, 1, 1, 4, 6, 4);
export const domeQuads = (): Quad[] => [...box(0, 0.25, 0, 1, 0.5, 1, 5, 3, 5), ...cubeSphere(0.36, 5, 1.15).filter(q => q.some(p => p[1] > 0)).map(q => q.map(p => [p[0], p[1] + 0.5, p[2]] as P3) as Quad), ...tube([0.46, 0.5, 0.46], [0.46, 1.5, 0.46], 0.05, 0.035, 6, 5), ...tube([-0.46, 0.5, 0.46], [-0.46, 1.5, 0.46], 0.05, 0.035, 6, 5)];
