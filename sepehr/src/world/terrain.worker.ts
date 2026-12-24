import { createHeightfield, type Heightfield } from './heightfield';
let hf: Heightfield;
/** یک تکه زمین: شبکهٔ n×n به‌علاوهٔ دامن دور لبه که شکاف بین سطح جزئیات‌ها را می‌پوشاند */
onmessage = (e: MessageEvent) => {
  const m = e.data; if (m.init) { hf = createHeightfield(m.init); return; }
  const { id, x, z, size, n } = m, s = size / n, w = n + 1, W = n + 3, H = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = Math.max(0, hf.height(x + (i - 1) * s, z + (j - 1) * s));
  const total = w * w + 4 * w, pos = new Float32Array(total * 3), nor = new Int8Array(total * 4), ar = new Float32Array(total); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, c = (j + 1) * W + i + 1, h = H[c]; lo = Math.min(lo, h); hi = Math.max(hi, h);
    pos[k * 3] = i * s; pos[k * 3 + 1] = h; pos[k * 3 + 2] = j * s;
    const nx = H[c - 1] - H[c + 1], nz = H[c - W] - H[c + W], ny = 2 * s, L = Math.hypot(nx, ny, nz) || 1; nor[k * 4] = nx / L * 127; nor[k * 4 + 1] = ny / L * 127; nor[k * 4 + 2] = nz / L * 127; ar[k] = hf.arid(x + i * s, z + j * s);
  }
  const drop = 12 + s * 1.2;
  for (let e = 0; e < 4; e++) for (let i = 0; i < w; i++) {
    const src = e === 0 ? i : e === 1 ? (w - 1) * w + i : e === 2 ? i * w : i * w + w - 1, k = w * w + e * w + i;
    pos[k * 3] = pos[src * 3]; pos[k * 3 + 1] = pos[src * 3 + 1] - drop; pos[k * 3 + 2] = pos[src * 3 + 2]; nor.set(nor.subarray(src * 4, src * 4 + 4), k * 4); ar[k] = -9;
  }
  (postMessage as any)({ id, pos, nor, ar, lo: lo - drop, hi }, [pos.buffer, nor.buffer, ar.buffer]);
};
