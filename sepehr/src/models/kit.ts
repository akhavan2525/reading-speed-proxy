import * as THREE from 'three';
import { wireMaterial, type WireMat } from '../render/wire';
import { realMaterial } from '../render/real';

export type P3 = [number, number, number];
export type Quad = [P3, P3, P3, P3];
export interface Section { z: number; w: number; h: number; x?: number; y?: number; hb?: number; n?: number; nb?: number; kz?: number; kx?: number }
export interface Station { x: number; y: number; z: number; c: number; t: number }

/** هر چهارضلعی = [a,b,c,d]؛ aQ مختصات داخل خانه است و قطر مثلث‌ها هیچ‌وقت کشیده نمی‌شود. نرمال رأس‌های مشترک نرم می‌شود. */
export function quadGeometry(quads: Quad[], crease = 0.62): THREE.BufferGeometry {
  const n = quads.length, pos = new Float32Array(n * 18), q = new Float32Array(n * 12), r = new Float32Array(n * 6), nor = new Float32Array(n * 18);
  const C = [0, 0, 1, 0, 1, 1, 0, 1], I = [0, 1, 2, 0, 2, 3], fn: P3[] = [], map = new Map<string, number[]>();
  const key = (p: P3) => Math.round(p[0] * 500) + ',' + Math.round(p[1] * 500) + ',' + Math.round(p[2] * 500);
  quads.forEach((f, k) => {
    const [a, b, c, d] = f, u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; const L = Math.hypot(x, y, z) || 1; fn.push([x / L, y / L, z / L]);
    for (const p of f) { const s = key(p); const e = map.get(s); if (e) e.push(k); else map.set(s, [k]); }
  });
  let o = 0;
  quads.forEach((f, k) => {
    const rnd = (Math.sin(k * 127.1 + 311.7) * 43758.5453) % 1, m = fn[k];
    const vn = f.map(p => { let x = 0, y = 0, z = 0; for (const j of map.get(key(p))!) { const g = fn[j], d = g[0] * m[0] + g[1] * m[1] + g[2] * m[2], s = Math.sign(d); if (Math.abs(d) > crease) { x += g[0] * s; y += g[1] * s; z += g[2] * s; } } const L = Math.hypot(x, y, z) || 1; return [x / L, y / L, z / L]; });
    for (const i of I) { pos.set(f[i], o * 3); nor.set(vn[i], o * 3); q[o * 2] = C[i * 2]; q[o * 2 + 1] = C[i * 2 + 1]; r[o] = Math.abs(rnd); o++; }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aQ', new THREE.BufferAttribute(q, 2)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1)); g.computeBoundingSphere();
  return g;
}

const KEYS = ['x', 'y', 'w', 'h', 'hb', 'n', 'nb', 'kz', 'kx'] as const;
/** بین مقطع‌های اصلی، حلقه‌های میانی نرم می‌سازد (هرمیت) تا فرم بدنه خمیده باشد نه شکسته */
export function resample(src: Section[], spacing: number): Required<Section>[] {
  const s = src.map(e => ({ x: 0, y: 0, n: 2, kz: 0, kx: 0, ...e, hb: e.hb ?? e.h, nb: e.nb ?? e.n ?? 2 })) as Required<Section>[], out: Required<Section>[] = [];
  const slope = (i: number, k: (typeof KEYS)[number]) => {
    if (i <= 0 || i >= s.length - 1) { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; return (b[k] - a[k]) / (b.z - a.z || 1); }
    const l = (s[i][k] - s[i - 1][k]) / (s[i].z - s[i - 1].z || 1e-6), r = (s[i + 1][k] - s[i][k]) / (s[i + 1].z - s[i].z || 1e-6);
    return l * r <= 0 ? 0 : 2 * l * r / (l + r);                               // یکنوا: بیرون نمی‌زند
  };
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1], L = b.z - a.z, m = Math.max(1, Math.round(Math.abs(L) / spacing));
    for (let j = 0; j < m; j++) {
      const t = j / m, t2 = t * t, t3 = t2 * t, e = { z: a.z + L * t } as Required<Section>;
      for (const k of KEYS) e[k] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * L * slope(i, k) + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * L * slope(i + 1, k);
      out.push(e);
    }
  }
  out.push(s[s.length - 1]); return out;
}
function ring(s: Required<Section>, seg: number, a0 = 0, a1 = Math.PI * 2): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), k = Math.sin(a), e = 2 / (k >= 0 ? s.n : s.nb), H = k >= 0 ? s.h : s.hb;
    const y = Math.sign(k) * Math.abs(k) ** e * H, x = Math.sign(c) * Math.abs(c) ** e * s.w;
    out.push([s.x + x, s.y + y, s.z + s.kz * y + s.kx * x]);
  }
  return out;
}
/** بدنه از مقطع‌ها. n=2 بیضی، n>2 جعبه‌ای‌تر، n<2 لوزی (پنهان‌کار). kz مقطع را مایل می‌کند (ورودی هوا). */
export function loft(sections: Section[], seg: number, spacing = 0.4, arc: [number, number] = [0, Math.PI * 2]): Quad[] {
  const R = resample(sections, spacing).map(s => ring(s, seg, ...arc)), out: Quad[] = [];
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < seg; i++) out.push([R[j][i], R[j][i + 1], R[j + 1][i + 1], R[j + 1][i]]);
  return out;
}
const foil = (u: number) => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
/** بال، دم و باله از پروفیل ایرفویل. s بازهٔ دهانه و u بازهٔ وتر است تا سطح متحرک جدا بریده شود. */
export function wing(st: Station[], ns: number, nc: number, s: [number, number] = [0, 1], u: [number, number] = [0, 1]): Quad[] {
  const at = (q: number): Station => { const f = q * (st.length - 1), i = Math.min(st.length - 2, Math.floor(f)), t = f - i, a = st[i], b = st[i + 1]; const m = (k: keyof Station) => a[k] + (b[k] - a[k]) * t; return { x: m('x'), y: m('y'), z: m('z'), c: m('c'), t: m('t') }; };
  const A = st[0], B = st[st.length - 1], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const pt = (S: number, U: number, sg: number): P3 => { const e = at(S), h = foil(U) * e.t * e.c * sg; return [e.x + nx * h, e.y + ny * h, e.z + U * e.c]; };
  const out: Quad[] = [], sv = (i: number) => s[0] + (s[1] - s[0]) * i / ns, uv = (j: number) => { const k = j / nc; return u[0] + (u[1] - u[0]) * (u[0] === 0 ? k ** 1.35 : k); };
  for (let i = 0; i < ns; i++) for (let j = 0; j < nc; j++) for (const g of [1, -1]) out.push([pt(sv(i), uv(j), g), pt(sv(i + 1), uv(j), g), pt(sv(i + 1), uv(j + 1), g), pt(sv(i), uv(j + 1), g)]);
  for (const S of [s[0], s[1]]) for (let j = 0; j < nc; j++) out.push([pt(S, uv(j), 1), pt(S, uv(j + 1), 1), pt(S, uv(j + 1), -1), pt(S, uv(j), -1)]);
  for (const U of u) if (U > 0 && U < 1) for (let i = 0; i < ns; i++) out.push([pt(sv(i), U, 1), pt(sv(i + 1), U, 1), pt(sv(i + 1), U, -1), pt(sv(i), U, -1)]);
  return out;
}
export const hinge = (st: Station[], s: [number, number], u: number): [P3, P3] => s.map(q => { const a = st[0], b = st[st.length - 1], m = (k: keyof Station) => a[k] + (b[k] - a[k]) * q; return [m('x'), m('y'), m('z') + u * m('c')] as P3; }) as [P3, P3];
export const mirror = (q: Quad[]): Quad[] => q.map(f => f.map(p => [-p[0], p[1], p[2]] as P3) as Quad);
export const mir = (p: P3): P3 => [-p[0], p[1], p[2]];
export const move = (q: Quad[], x: number, y: number, z: number): Quad[] => q.map(f => f.map(p => [p[0] + x, p[1] + y, p[2] + z] as P3) as Quad);
export const rotY = (q: Quad[], a: number): Quad[] => { const c = Math.cos(a), s = Math.sin(a); return q.map(f => f.map(p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c] as P3) as Quad); };
/** صفحهٔ خمیده از چهار گوشه، تقسیم‌شده به شبکه */
export function patch(a: P3, b: P3, c: P3, d: P3, nu: number, nv: number): Quad[] {
  const P = (u: number, v: number): P3 => [0, 1, 2].map(k => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v) as P3, out: Quad[] = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) out.push([P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv)]);
  return out;
}
export function box(cx: number, cy: number, cz: number, w: number, h: number, d: number, nx = 1, ny = 1, nz = 1, taper = 1): Quad[] {
  const x = w / 2, y = h / 2, z = d / 2, t = taper, V = (sx: number, sy: number, sz: number): P3 => { const k = sy > 0 ? t : 1; return [cx + sx * x * k, cy + sy * y, cz + sz * z * k]; };
  return [...patch(V(-1, -1, -1), V(1, -1, -1), V(1, 1, -1), V(-1, 1, -1), nx, ny), ...patch(V(-1, -1, 1), V(1, -1, 1), V(1, 1, 1), V(-1, 1, 1), nx, ny),
    ...patch(V(-1, -1, -1), V(-1, -1, 1), V(-1, 1, 1), V(-1, 1, -1), nz, ny), ...patch(V(1, -1, -1), V(1, -1, 1), V(1, 1, 1), V(1, 1, -1), nz, ny),
    ...patch(V(-1, 1, -1), V(1, 1, -1), V(1, 1, 1), V(-1, 1, 1), nx, nz), ...patch(V(-1, -1, -1), V(1, -1, -1), V(1, -1, 1), V(-1, -1, 1), nx, nz)];
}
/** استوانه یا مخروط بین دو نقطه */
export function tube(a: P3, b: P3, ra: number, rb: number, seg: number, rings = 1): Quad[] {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), n = D.clone().normalize(), u = new THREE.Vector3(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize(), v = n.clone().cross(u);
  const P = (i: number, j: number): P3 => { const t = j / rings, r = ra + (rb - ra) * t, an = i / seg * Math.PI * 2, c = Math.cos(an) * r, s = Math.sin(an) * r; return [A.x + n.x * L * t + u.x * c + v.x * s, A.y + n.y * L * t + u.y * c + v.y * s, A.z + n.z * L * t + u.z * c + v.z * s]; };
  const out: Quad[] = []; for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) out.push([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]); return out;
}
/** کره از شش وجه مکعب، تا همهٔ خانه‌ها چهارضلعی باشند و قطب نداشته باشد */
export function cubeSphere(r: number, n: number, sy = 1, sz = 1): Quad[] {
  return box(0, 0, 0, 2, 2, 2, n, n, n).map(q => q.map(p => { const e = p.map(v => Math.tan(v * Math.PI / 4)), L = Math.hypot(e[0], e[1], e[2]); return [e[0] / L * r, e[1] / L * r * sy, e[2] / L * r * sz] as P3; }) as Quad);
}

export type Channel = 'body' | 'wing' | 'cockpit' | 'dark' | 'engine' | 'store';
interface Part { name: string; channel: Channel; quads: Quad[]; a: P3; b: P3 }
/** شرح یک مدل: کانال‌های رنگی ثابت + قطعه‌های متحرک با لولا */
export class Blueprint {
  fixed = new Map<Channel, Quad[]>(); parts: Part[] = []; private geo: { ch: Channel; g: THREE.BufferGeometry; name?: string; a?: P3; b?: P3 }[] | null = null;
  add(ch: Channel, ...q: Quad[][]) { const l = this.fixed.get(ch) ?? []; for (const e of q) for (const f of e) l.push(f); this.fixed.set(ch, l); return this; }
  part(name: string, channel: Channel, quads: Quad[], [a, b]: [P3, P3]) { this.parts.push({ name, channel, quads: move(quads, -a[0], -a[1], -a[2]), a, b }); return this; }
  /** قطعه و قرینه‌اش با پسوند L و R */
  pair(name: string, ch: Channel, q: Quad[], h: [P3, P3]) { this.part(name + 'R', ch, q, h); return this.part(name + 'L', ch, mirror(q), [mir(h[0]), mir(h[1])]); }
  build(mats: Record<Channel, THREE.Material>): Model {
    this.geo ??= [...[...this.fixed].map(([ch, q]) => ({ ch, g: quadGeometry(q) })), ...this.parts.map(p => ({ ch: p.channel, g: quadGeometry(p.quads), name: p.name, a: p.a, b: p.b }))];
    const group = new THREE.Group(), parts = new Map<string, MovingPart>();
    for (const e of this.geo) {
      const m = new THREE.Mesh(e.g, mats[e.ch]); m.userData.ch = e.ch; group.add(m);
      if (e.name) { m.position.set(...e.a!); parts.set(e.name, { mesh: m, axis: new THREE.Vector3(...e.b!).sub(m.position).normalize(), home: m.position.clone() }); }
    }
    return { group, parts };
  }
  private wreck: { ch: Channel; g: THREE.BufferGeometry; c: THREE.Vector3 }[] | null = null;
  /** تکه‌های خود هواپیما برای لحظهٔ متلاشی شدن: بال‌ها، دماغه، کمر، دم */
  debris() {
    if (this.wreck) return this.wreck; const b = new Map<string, Quad[]>();
    const put = (ch: Channel, q: Quad[]) => { for (const f of q) { const x = (f[0][0] + f[2][0]) / 2, z = (f[0][2] + f[2][2]) / 2; const k = ch + (Math.abs(x) > 1.7 ? (x > 0 ? 'R' : 'L') + (Math.abs(x) > 3.6 ? 'o' : 'i') : z < -4 ? 'n' : z < -0.5 ? 'c' : z < 3.2 ? 'm' : x > 0 ? 't' : 'u'); (b.get(k) ?? b.set(k, []).get(k)!).push(f); } };
    for (const [ch, q] of this.fixed) if (ch !== 'dark') put(ch, q); for (const p of this.parts) if (p.channel !== 'dark') put(p.channel, move(p.quads, ...p.a));
    this.wreck = [...b].map(([k, q]) => { const c = new THREE.Vector3(); for (const f of q) c.add(tv.set(...f[0])); c.divideScalar(q.length); return { ch: k.replace(/(Ro|Ri|Lo|Li|[ncmtu])$/, '') as Channel, g: quadGeometry(move(q, -c.x, -c.y, -c.z)), c }; });
    return this.wreck;
  }
  quadCount() { return [...this.fixed.values()].reduce((s, q) => s + q.length, 0) + this.parts.reduce((s, p) => s + p.quads.length, 0); }
}
const tv = new THREE.Vector3();
export interface MovingPart { mesh: THREE.Mesh; axis: THREE.Vector3; home: THREE.Vector3 }
export interface Model { group: THREE.Group; parts: Map<string, MovingPart> }
export function rotatePart(m: Model, name: string, angle: number) { const p = m.parts.get(name); if (p) p.mesh.quaternion.setFromAxisAngle(p.axis, angle); }
export type MatSet = Record<Channel, WireMat>;
/** جنس‌های واقعی هواپیما */
export function jetSet(p: { body: string; wing: string; tape: string; metal: number; rough: number; carbon: number }, id: string): MatSet {
  const jet = id === 'f35' ? 0 : 1, o = { tape: p.tape, metal: p.metal, rough: p.rough, carbon: p.carbon, jet, canopy: (jet ? [-5.2, -2.8, 0.36, 0.5] : [-5.1, -2.5, 0.42, 0.42]) as [number, number, number, number] };
  return { body: realMaterial('skin', p.body, { ...o, heat: 0.42 }), wing: realMaterial('skin', p.wing, { ...o, heat: 0.34 }), cockpit: realMaterial('glass', jet ? '#9fb4bd' : '#d79a3c', { metal: jet ? 0.3 : 0.5, heat: 0.5 }), dark: realMaterial('dark', '#141517', { heat: 0.45 }), engine: realMaterial('engine', '#000', { heat: 1 }), store: realMaterial('store', '#c3c6c8', { heat: 0.3 }) };
}
/** جنس‌های واقعی تجهیزات زمینی */
export function groundSet(): MatSet { return { body: realMaterial('truck', '#5c5f41', { tape: '#8a7750' }), wing: realMaterial('metal', '#6d7466', { emit: 1 }), cockpit: realMaterial('glass', '#7d959c', { metal: 0.85 }), dark: realMaterial('dark', '#1c1b19'), engine: realMaterial('sand', '#9c8560'), store: realMaterial('store', '#dcdcd4') }; }
export function materialSet(body: string, wingCol: string, cockpit: string): MatSet {
  return { body: wireMaterial(body, { heat: 0.42 }), wing: wireMaterial(wingCol, { heat: 0.34 }), cockpit: wireMaterial(cockpit, { heat: 0.5, gain: 1.05 }), dark: wireMaterial(body, { gain: 0.35, heat: 0.45 }), engine: wireMaterial('#7a8cff', { heat: 1, gain: 1 }), store: wireMaterial('#F4F0E6', { heat: 0.3, gain: 0.85 }) };
}
