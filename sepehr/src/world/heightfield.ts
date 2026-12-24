/**
 * تابع ارتفاع زمین. Web Worker (ساخت مش) و شبیه‌سازی (برخورد، دید رادار) هر دو همین را
 * صدا می‌زنند؛ پس زمینِ دیده‌شده و زمینِ برخورد همیشه یکی هستند.
 */
export interface TerrainParams {
  seed: number; coastZ: number; ridge: { wavelength: number; height: number; detail: number };
  valley?: number[][]; valleyWidth: number; pads?: { x: number; z: number; r: number; blend: number; h: number }[];
}
export type Heightfield = ReturnType<typeof createHeightfield>;
export function createHeightfield(P: TerrainParams) {
  const perm = new Uint8Array(512), gx = new Float32Array(256), gz = new Float32Array(256);
  let s = P.seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 256; i++) { perm[i] = i; const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gz[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  function noise(x: number, z: number) {                                  // نویز گرادیان، حدود ۱- تا ۱
    const X = Math.floor(x), Z = Math.floor(z), fx = x - X, fz = z - Z, xi = X & 255, zi = Z & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = perm[perm[xi] + zi], b = perm[perm[xi + 1] + zi], c = perm[perm[xi] + zi + 1], d = perm[perm[xi + 1] + zi + 1];
    const n00 = gx[a] * fx + gz[a] * fz, n10 = gx[b] * (fx - 1) + gz[b] * fz;
    const n01 = gx[c] * fx + gz[c] * (fz - 1), n11 = gx[d] * (fx - 1) + gz[d] * (fz - 1);
    const p = n00 + u * (n10 - n00), q = n01 + u * (n11 - n01);
    return (p + v * (q - p)) * 1.5;
  }
  const sm = (a: number, b: number, t: number) => { t = (t - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  const V = P.valley, R = P.ridge;

  function height(x: number, z: number) {
    // چین‌خوردگی زاگرس: رشته‌های موازی شمال‌غرب به جنوب‌شرق
    const wx = noise(x / 7000, z / 7000) * 1500 + noise(x / 2600 + 9, z / 2600) * 420;
    const u = (x - z) * 0.7071 + wx, v = (x + z) * 0.7071;
    let fold = 0.5 + 0.5 * Math.cos(u / R.wavelength * 6.28318);
    fold = Math.pow(fold, 1.5) * (0.72 + 0.5 * noise(v / 5200, u / 9000 + 4));
    let amp = 1, f = 1 / 1900, det = 0, sum = 0;
    for (let o = 0; o < 5; o++) {
      let n = 1 - Math.abs(noise(x * f + o * 17.3, z * f - o * 9.1)); n *= n;
      det += n * amp; sum += amp; amp *= 0.47; f *= 2.07;
    }
    det /= sum;
    let h = 110 + R.height * fold + R.detail * (det - 0.35) * (0.35 + fold) + 45 * noise(x / 900, z / 900);
    // ساحل: از رشته‌کوه به دشت و دریا
    const coast = P.coastZ + noise(x / 3300, 5) * 1300;
    const land = sm(-600, 4200, coast - z);
    h = h * (0.12 + 0.88 * sm(0.15, 1, land)) * land - 70 * (1 - land) + 22 * land;
    // درهٔ ورودی: مسیر چندضلعی با کف پهن و دیوارهٔ شیب‌دار
    if (V) {
      let best = 1e9, floor = 0;
      for (let i = 0; i < V.length - 1; i++) {
        const a = V[i], b = V[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
        let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, d = Math.sqrt(ex * ex + ez * ez);
        if (d < best) { best = d; floor = a[2] + (b[2] - a[2]) * t; }
      }
      const w = P.valleyWidth * (1 + 0.35 * noise(x / 1300, z / 1300)), m = sm(w * 0.55, w * 3.1, best);
      if (m < 1) { const fl = floor + 26 * noise(x / 330, z / 330) - 8; if (h > fl) h = fl + (h - fl) * m; }
    }
    if (P.pads) for (const p of P.pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r + p.blend) h = p.h + 5 * noise(x / 210, z / 210) + (h - p.h) * sm(p.r, p.r + p.blend, d);
    }
    return h;
  }
  /** ارتفاع سطح (دریا صفر است) */
  const ground = (x: number, z: number) => { const h = height(x, z); return h > 0 ? h : 0; };
  /** صفر: سبز، یک: بیابانی */
  const arid = (x: number, z: number) => { const n = 0.5 + 0.9 * noise(x / 5200 + 40, z / 5200) + (z < 2000 ? (2000 - z) / 24000 : 0); return n < 0 ? 0 : n > 1 ? 1 : n; };

  /** آیا دو نقطه همدیگر را می‌بینند؟ */
  function clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.sqrt(dx * dx + dz * dz), n = Math.min(140, Math.max(4, Math.ceil(L / 110)));
    for (let i = 1; i < n; i++) { const t = i / n; if (ground(ax + dx * t, az + dz * t) > ay + dy * t) return false; }
    return true;
  }
  /** برخورد پرتو با زمین؛ فاصله یا null */
  function ray(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, max: number) {
    let t = 0;
    for (let i = 0; i < 400 && t < max; i++) {
      const y = o.y + d.y * t, g = y - ground(o.x + d.x * t, o.z + d.z * t);
      if (g < 1) return t;
      t += Math.max(6, g * 0.45);
    }
    return null;
  }
  return { height, ground, arid, clear, ray, noise };
}
