import { createHeightfield, type Heightfield } from './heightfield';
let hf: Heightfield;
/** یک تکه زمین: شبکهٔ n×n به‌علاوهٔ دامن دور لبه که شکاف بین سطح جزئیات‌ها را می‌پوشاند */
onmessage = (e: MessageEvent) => {
  const m = e.data; if (m.init) { hf = createHeightfield(m.init); return; } if (m.plants) { plant(m); return; }
  const { id, x, z, size, n } = m, s = size / n, w = n + 1, W = n + 3, H = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = Math.max(0, hf.height(x + (i - 1) * s, z + (j - 1) * s));
  const total = w * w + 4 * w, pos = new Float32Array(total * 3), nor = new Int8Array(total * 4), ar = new Float32Array(total * 4); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, c = (j + 1) * W + i + 1, h = H[c]; lo = Math.min(lo, h); hi = Math.max(hi, h);
    pos[k * 3] = i * s; pos[k * 3 + 1] = h; pos[k * 3 + 2] = j * s;
    const nx = H[c - 1] - H[c + 1], nz = H[c - W] - H[c + W], ny = 2 * s, L = Math.hypot(nx, ny, nz) || 1; nor[k * 4] = nx / L * 127; nor[k * 4 + 1] = ny / L * 127; nor[k * 4 + 2] = nz / L * 127; const wx = x + i * s, wz = z + j * s; ar[k * 4] = hf.arid(wx, wz); ar[k * 4 + 3] = hf.cover(wx, wz, h, Math.hypot(nx, nz) / ny); ar[k * 4 + 1] = Math.max(-60, Math.min(60, hf.river(wx, wz))); ar[k * 4 + 2] = Math.max(-900, Math.min(900, hf.road(wx, wz)));
  }
  const drop = 12 + s * 1.2;
  for (let e = 0; e < 4; e++) for (let i = 0; i < w; i++) {
    const src = e === 0 ? i : e === 1 ? (w - 1) * w + i : e === 2 ? i * w : i * w + w - 1, k = w * w + e * w + i;
    pos[k * 3] = pos[src * 3]; pos[k * 3 + 1] = pos[src * 3 + 1] - drop; pos[k * 3 + 2] = pos[src * 3 + 2]; nor.set(nor.subarray(src * 4, src * 4 + 4), k * 4); ar[k * 4] = -9; ar[k * 4 + 1] = ar[src * 4 + 1]; ar[k * 4 + 2] = ar[src * 4 + 2]; ar[k * 4 + 3] = ar[src * 4 + 3];
  }
  (postMessage as any)({ id, pos, nor, ar, lo: lo - drop, hi }, [pos.buffer, nor.buffer, ar.buffer]);
};

/** کاشت یک خانه: xyz و اندازه در p، شیب زمین و گونه و رتبه در q. ترتیب تصادفی است تا دورها بتوان فقط بخشی را کشید */
function plant({ plants, x, z, size }: { plants: string; x: number; z: number; size: number }) {
  let s = (Math.imul(x | 0, 73856093) ^ Math.imul(z | 0, 19349663) ^ 0x5bd1) >>> 0; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const wet = hf.params.biome === 'forest', L: number[][] = [], step = wet ? 12.5 : 14, n = Math.floor(size / step); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = (i + 0.08 + r() * 0.84) * step, pz = (j + 0.08 + r() * 0.84) * step, u = r(), k = r(), q = r(), wx = x + px, wz = z + pz; const h = hf.height(wx, wz); if (h < 2.5) continue;
    const sx = (hf.height(wx + 6, wz) - h) / 6, sz = (hf.height(wx, wz + 6) - h) / 6, sl = Math.hypot(sx, sz), c = hf.cover(wx, wz, h, sl); lo = Math.min(lo, h); hi = Math.max(hi, h);
    if (u < c) { const high = h > 420 + k * 260, kind = wet ? (high ? 2 : k < 0.5 ? 0 : k < 0.86 ? 1 : 2) : k < 0.74 ? 0 : k < 0.88 ? 1 : 2, S = (wet ? 2.0 + 1.35 * q : 1.35 + 0.95 * q) * (kind === 2 ? 1.08 : 1) * (0.75 + 0.25 * c); L.push([px, h - 0.25, pz, S, -sx, -sz, kind]); }
    else if (u > 0.4 && sl < 0.95 && h < 1500 && c >= -0.2 && c < 0.5 && Math.abs(hf.river(wx, wz)) > 1.5 && Math.abs(hf.road(wx, wz)) > 7 && !hf.town(wx, wz) && hf.noise(wx / 150 + 7, wz / 150) > -0.05 + sl * 0.3) L.push([px, h - 0.1, pz, 0.8 + 1.15 * q, -sx, -sz, 3]);
  }
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = L[i]; L[i] = L[j]; L[j] = t; }
  const p = new Float32Array(L.length * 4), q = new Float32Array(L.length * 4); L.forEach((e, i) => { p.set(e.slice(0, 4), i * 4); q.set([e[4], e[5], e[6], i / L.length], i * 4); }); (postMessage as any)({ plants, p, q, lo: lo > 1e8 ? 0 : lo, hi: hi < -1e8 ? 1 : hi }, [p.buffer, q.buffer]);
}
