/**
 * تابع ارتفاع زمین. Web Worker (ساخت مش) و شبیه‌سازی (برخورد، دید رادار) هر دو همین را
 * صدا می‌زنند؛ پس زمینِ دیده‌شده و زمینِ برخورد همیشه یکی هستند.
 */
export interface TerrainParams {
  seed: number; coastZ: number; ridge: { wavelength: number; height: number; detail: number };
  valley?: number[][]; valleyWidth: number; pads?: { x: number; z: number; r: number; blend: number; h: number }[];
  /** ۱: دریا در جنوب، ۱-: دریا در شمال */
  coastDir?: 1 | -1;
  /** کوتاه شدن کوه‌ها: زیر z0 فقط k برابر، بالای z1 کامل */
  fade?: [number, number, number];
  /** رودخانه کف دره: نیم‌پهنا، دامنهٔ پیچ، و z سرچشمه (بالاتر از آن باریک می‌شود) */
  river?: { w: number; amp: number; source: number; dir: 1 | -1 };
  /** جادهٔ کنار رودخانه: فاصله و دامنهٔ پیچ */
  road?: { off: number; amp: number };
  biome?: 'dry' | 'forest'; town?: { x: number; z: number; r: number; block: number; rot: number; count: number };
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

  // نزدیک‌ترین نقطهٔ دره: فاصله، فاصلهٔ علامت‌دار (چپ و راست) و ارتفاع کف
  let vd = 1e9, vs = 1e9, vf = 0;
  function along(x: number, z: number) {
    vd = 1e9; if (!V) { vs = 1e9; return; }
    for (let i = 0; i < V.length - 1; i++) {
      const a = V[i], b = V[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
      let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, d = Math.sqrt(ex * ex + ez * ez);
      if (d < vd) { vd = d; vs = ex * -dz + ez * dx > 0 ? d : -d; vf = a[2] + (b[2] - a[2]) * t; }
    }
  }
  const W = P.river, D = P.road;
  const rw = (z: number) => W ? W.w * (0.8 + 0.35 * noise(z / 700, 51)) * Math.max(0.12, Math.min(1, (z - W.source) * W.dir / 2600)) : 1;
  /** بعد از along: فاصلهٔ علامت‌دار از رود، تقسیم بر نیم‌پهنای رود در همان‌جا */
  const riverQ = (z: number) => W ? (vs + W.amp * (noise(z / 900, 3.3) + 0.5 * noise(z / 380, 8.1))) / rw(z) : 99;
  const roadD = (z: number) => D ? vs - D.off + D.amp * noise(z / 1500, 21.7) : 999;
  const river = (x: number, z: number) => { along(x, z); return riverQ(z); }, road = (x: number, z: number) => { along(x, z); return roadD(z); };
  /** x جاده در یک z مشخص */
  function roadX(z: number) {
    if (!V) return 0; let i = 1; while (i < V.length - 1 && z < V[i][1]) i++; const a = V[i - 1], b = V[i], m = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); let lo = m - 1100, hi = m + 1100; const s0 = road(lo, z) > 0;
    for (let k = 0; k < 24; k++) { const c = (lo + hi) / 2; if ((road(c, z) > 0) === s0) lo = c; else hi = c; } return (lo + hi) / 2;
  }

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
    const fk = P.fade ? P.fade[2] + (1 - P.fade[2]) * sm(P.fade[0], P.fade[1], z) : 1;
    let h = (110 + R.height * fold + R.detail * (det - 0.35) * (0.35 + fold) + 45 * noise(x / 900, z / 900)) * fk;
    // ساحل: از رشته‌کوه به دشت و دریا
    const coast = P.coastZ + noise(x / 3300, 5) * 1300;
    const land = sm(-600, 4200, (coast - z) * (P.coastDir ?? 1));
    h = h * (0.12 + 0.88 * sm(0.15, 1, land)) * land - 70 * (1 - land) + 22 * land;
    // درهٔ ورودی: مسیر چندضلعی با کف پهن و دیوارهٔ شیب‌دار
    if (V) {
      along(x, z); const near = vd < 900, q = near && W ? Math.abs(riverQ(z)) : 99, w = P.valleyWidth * (1 + 0.35 * noise(x / 1300, z / 1300)), m = sm(w * 0.55, w * 3.1, vd);
      if (m < 1) { const fl = vf + (26 * noise(x / 330, z / 330) - 8) * (q < 5 ? sm(1, 5, q) : 1); if (h > fl) h = fl + (h - fl) * m; if (q < 2.4 && h > 0) h -= 9 * (1 - sm(0.6, 2.4, q)); }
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
  const arid = (x: number, z: number) => { const n = 0.5 + 0.9 * noise(x / 5200 + 40, z / 5200) + (z < 2000 ? (2000 - z) / 24000 : 0) - (P.biome === 'forest' ? 0.62 : 0); return n < 0 ? 0 : n > 1 ? 1 : n; };

  /** جای نقطه در شبکهٔ خیابان شهر: فاصله تا وسط نزدیک‌ترین خیابان و اینکه بلوک، پارک است یا نه */
  const T = P.town, tc = T ? Math.cos(T.rot) : 1, ts = T ? Math.sin(T.rot) : 0;
  function town(x: number, z: number) {
    if (!T) return null; const dx = x - T.x, dz = z - T.z; if (dx * dx + dz * dz > T.r * T.r * 1.04) return null; const u = (dx * tc + dz * ts) / T.block, v = (-dx * ts + dz * tc) / T.block, gu = Math.round(u), gv = Math.round(v);
    return { street: (0.5 - Math.max(Math.abs(u - gu), Math.abs(v - gv))) * T.block, park: ((gu % 5) + 5) % 5 === 2 && ((gv % 4) + 4) % 4 === 1 && T.count > 300 };
  }
  /**
   * پوشش زمین: مثبت یعنی تراکم درخت (۰ تا ۱)، منفی یعنی کشتزار. هم کاشت درخت و هم رنگ زمین از همین می‌آید
   * تا جنگلِ دور و درختِ نزدیک روی هم بیفتند. h ارتفاع و sl شیب است.
   */
  function cover(x: number, z: number, h: number, sl: number) {
    if (h < 3) return 0; const tw = town(x, z); if (tw) { along(x, z); return Math.abs(riverQ(z)) < 1.4 || Math.abs(roadD(z)) < 11 ? 0 : tw.park && tw.street > 10 ? 0.62 : tw.street > 8.5 && tw.street < 12.5 ? 0.42 : 0; }
    let k = 1; for (const p of P.pads ?? []) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r) k = Math.min(k, sm(p.r * 0.62, p.r, d)); }
    along(x, z); const q = Math.abs(riverQ(z)), rd = Math.abs(roadD(z)); if (q < 1.25 || rd < 11) return 0;
    const wet = W ? (1 - sm(1.3, 5.5, q)) : 0, n = noise(x / 640, z / 640) + 0.5 * noise(x / 190, z / 190), a = arid(x, z), flat = 1 - sm(0.1, 0.24, sl);
    const farm = flat * (P.biome === 'forest' ? sm(0.02, 0.2, noise(x / 1500 + 5, z / 1500) - Math.max(0, z + 1500) / 9000) * (1 - sm(180, 320, h)) : (1 - sm(420, 760, vd)) * sm(-0.12, 0.08, noise(x / 1300 + 5, z / 1300)));
    let f = P.biome === 'forest' ? 0.35 + 0.65 * sm(-0.62, -0.12, n) - sm(0.42, 0.7, noise(x / 520 + 31, z / 520)) : sm(0.06, 0.62, n + 0.12 - a * 0.3) * 0.62;
    f = Math.max(f, wet * (0.55 + 0.7 * noise(x / 120, z / 120))); f *= (1 - sm(0.5, 0.95, sl)) * (P.biome === 'forest' ? 1 - sm(1150, 1650, h) : 1 - sm(820, 1250, h));
    if (farm > 0.5 && wet < 0.45) return -farm * k; return Math.max(0, Math.min(1, f)) * k;
  }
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
  return { height, ground, arid, clear, ray, noise, river, road, roadX, cover, town, params: P };
}
