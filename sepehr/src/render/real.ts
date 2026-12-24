import * as THREE from 'three';
import { G, type WireMat } from './wire';

/** ظاهر واقعی: نور خورشید و آسمان، سایه، و جنس‌ها (فلز، شیشه، سنگ، خاک، آب، گیاه). ظاهر خطی دست‌نخورده در wire.ts است. */
export const LOOK = { real: true };

const c3 = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
/** رنگ‌های خطی و HDR آسمان برای هر زمان پرواز */
export const AIR = {
  day: { zen: c3(0.085, 0.22, 0.56), hor: c3(0.44, 0.6, 0.8), gnd: c3(0.2, 0.165, 0.12), sun: c3(3.3, 3.0, 2.55), expo: 0.72, night: 0, cloud: 0.5 },
  dusk: { zen: c3(0.07, 0.1, 0.23), hor: c3(0.86, 0.4, 0.17), gnd: c3(0.13, 0.085, 0.06), sun: c3(3.4, 1.65, 0.62), expo: 0.95, night: 0.35, cloud: 0.6 },
  dawn: { zen: c3(0.1, 0.15, 0.32), hor: c3(0.8, 0.5, 0.46), gnd: c3(0.13, 0.1, 0.09), sun: c3(3.0, 1.8, 1.25), expo: 0.95, night: 0.25, cloud: 0.6 },
  night: { zen: c3(0.008, 0.017, 0.04), hor: c3(0.028, 0.05, 0.08), gnd: c3(0.01, 0.012, 0.014), sun: c3(0.2, 0.27, 0.4), expo: 2.5, night: 1, cloud: 0.4 },
};

// ---------- بافت‌های کاشی‌شونده، یک بار و بدون فایل ساخته می‌شوند
const N = 512; let texA: THREE.DataTexture | null = null, texB: THREE.DataTexture | null = null;
function perlin(seed: number) {
  let s = seed; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296, P = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256); for (let i = 0; i < 256; i++) { P[i] = i; const a = r() * 6.2832; gx[i] = Math.cos(a); gy[i] = Math.sin(a); } for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = P[i]; P[i] = P[j]; P[j] = t; } P.copyWithin(256, 0, 256);
  return (x: number, y: number, per: number) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, x0 = X % per, x1 = (X + 1) % per, y0 = Y % per, y1 = (Y + 1) % per, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10), g = (i: number, j: number, p: number, q: number) => { const k = P[P[i] + j]; return gx[k] * p + gy[k] * q; }; const m = g(x0, y0, a, b), n = g(x1, y0, a - 1, b), o = g(x0, y1, a, b - 1), p = g(x1, y1, a - 1, b - 1), e = m + u * (n - m), f = o + u * (p - o); return (e + v * (f - e)) * 1.45; };
}
function textures() {
  if (texA && texB) return { a: texA, b: texB }; const n = perlin(77), A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4), H = new Float32Array(N * N), K = 18, cx = new Float32Array(K * K), cy = new Float32Array(K * K); let s = 5; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; for (let i = 0; i < K * K; i++) { cx[i] = r(); cy[i] = r(); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let f = 0, g = 0, a = 0.5, p = 4, w = 1; for (let o = 0; o < 6; o++) { f += n(u * p, v * p, p) * a; const q = 1 - Math.abs(n(u * p + 0.37, v * p + 0.71, p)); g += q * q * q * a * w; w = Math.min(1, q * 1.3); a *= 0.5; p *= 2; }
    const fine = n(u * 48, v * 48, 48) * 0.5 + n(u * 96, v * 96, 96) * 0.3 + n(u * 192, v * 192, 192) * 0.2; let d = 9; const X = u * K, Y = v * K, ix = Math.floor(X), iy = Math.floor(Y); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = ((iy + j + K) % K) * K + (ix + i + K) % K; d = Math.min(d, Math.hypot(ix + i + cx[k] - X, iy + j + cy[k] - Y)); }
    const i = y * N + x, q = (e: number) => Math.max(0, Math.min(255, e * 255)); A[i * 4] = q(0.5 + f * 0.75); A[i * 4 + 1] = q(g * 1.15); A[i * 4 + 2] = q(1 - d * 1.15); A[i * 4 + 3] = q(0.5 + fine * 0.8); H[i] = g * 0.62 + f * 0.45 + fine * 0.05;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const at = (i: number, j: number) => H[((y + j + N) % N) * N + (x + i + N) % N], i = (y * N + x) * 4; B[i] = Math.max(0, Math.min(255, 128 + (at(-1, 0) - at(1, 0)) * 900)); B[i + 1] = Math.max(0, Math.min(255, 128 + (at(0, -1) - at(0, 1)) * 900)); B[i + 2] = Math.max(0, Math.min(255, at(0, 0) * 255)); B[i + 3] = 255; }
  const mk = (d: Uint8Array) => { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }; return { a: texA = mk(A), b: texB = mk(B) };
}

/** یونیفرم‌های مشترک نور؛ یک‌جا تغییر می‌کنند */
export const R = {
  tA: { value: null as THREE.Texture | null }, tB: { value: null as THREE.Texture | null }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: c3(3, 3, 3) }, uZen: { value: c3(0, 0, 0) }, uHorC: { value: c3(0, 0, 0) }, uGnd: { value: c3(0, 0, 0) }, uNight: { value: 0 }, uPower: { value: 1 }, uOrigin: { value: new THREE.Vector3() },
  tSh: { value: null as THREE.Texture | null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 },
};
export function setAir(id: keyof typeof AIR, sun: THREE.Vector3) { const a = AIR[id], t = textures(); R.tA.value = t.a; R.tB.value = t.b; R.uSunDir.value.copy(sun); R.uSunC.value.copy(a.sun); R.uZen.value.copy(a.zen); R.uHorC.value.copy(a.hor); R.uGnd.value.copy(a.gnd); R.uNight.value = a.night; }

export const LIGHT = `
  uniform sampler2D tA, tB, tSh; uniform vec3 uSunDir, uSunC, uZen, uHorC, uGnd, uOrigin; uniform float uNight, uShOn, uPower; uniform mat4 uShM;
  // rough پهنای افق در بازتاب است؛ صفر برای خود آسمان
  vec3 airCol(vec3 d) { float e = max(d.y, 0.0), s = max(dot(d, uSunDir), 0.0); return mix(uHorC, uZen, 1.0 - exp(-e * 4.2)) + uSunC * (pow(s, 5.0) * 0.035 + pow(s, 40.0) * 0.07); }
  vec3 skyCol(vec3 d, float rough) {
    float e = d.y, w = 0.015 + rough * 0.55; vec3 c = mix(uHorC, uZen, 1.0 - exp(-max(e, 0.0) * 4.2)); float s = max(dot(d, uSunDir), 0.0);
    c += uSunC * (pow(s, 5.0) * 0.035 + pow(s, 40.0) * 0.07); return mix(uGnd * 1.15, c, smoothstep(-w, w, e)); }
  vec3 irr(vec3 n) { vec3 c = uZen * 0.7 + uHorC * 0.4; c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), 0.5); return mix(uGnd * 0.9, c, n.y * 0.5 + 0.5); }
  vec3 shade(vec3 alb, float metal, float rough, vec3 n, vec3 v, float sh, float ao) {
    vec3 h = normalize(uSunDir + v), F0 = mix(vec3(0.04), alb, metal); float nl = max(dot(n, uSunDir), 0.0), nv = max(dot(n, v), 0.03), nh = max(dot(n, h), 0.0), a = max(rough * rough, 0.004), a2 = a * a, dd = nh * nh * (a2 - 1.0) + 1.0;
    float D = min(a2 / (3.14159 * dd * dd), 90.0), k = (rough + 1.0) * (rough + 1.0) * 0.125, vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)); vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(h, v), 0.0), 5.0), diff = alb * (1.0 - metal);
    vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float q = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 ab = vec2(-1.04, 1.04) * q + r.zw;
    vec3 rf = skyCol(reflect(-v, n), rough); rf = mix(rf, vec3(dot(rf, vec3(0.3, 0.55, 0.15))), 0.72 * (1.0 - metal * 0.3)); return (diff + D * vis * F) * uSunC * nl * sh + diff * irr(n) * ao + rf * (F0 * ab.x + ab.y) * mix(ao, 1.0, 0.3); }
  float shadowAt(vec3 s, float bias, float blur) { if (uShOn < 0.5) return 1.0; vec2 u = s.xy * 0.5 + 0.5; if (u.x < 0.01 || u.y < 0.01 || u.x > 0.99 || u.y > 0.99) return 1.0; float z = min(s.z * 0.5 + 0.5, 0.9995) - bias, r = 0.0; for (int i = 0; i < 9; i++) { vec2 o = vec2(float(i % 3) - 1.0, float(i / 3) - 1.0) * blur; r += step(z, texture2D(tSh, u + o).r); } return r / 9.0; }
  vec3 haze(vec3 c, vec3 toP, float D, float fog) { vec3 d = toP; d.y = max(d.y, 0.0) * 0.6 + 0.01; return mix(airCol(normalize(d)), c, exp(-fog * D * 0.62 - pow(fog * D * 0.62, 2.0))); }`;
export const lights = (o: object = {}) => ({ ...G, ...R, ...o });

export type Kind = 'skin' | 'glass' | 'dark' | 'engine' | 'store' | 'truck' | 'metal' | 'sand' | 'house' | 'pit' | 'cloth';
export interface RealOpts { metal?: number; rough?: number; tape?: THREE.ColorRepresentation; carbon?: number; jet?: number; heat?: number; base?: { value: THREE.Matrix3 }; canopy?: [number, number, number, number]; emit?: number }
const KINDS: Record<Kind, string> = {
  // پوست هواپیما: خط ورق‌ها، نوار جاذب رادار روی درزها، لک و ساییدگی
  skin: `float lod = 1.0 - smoothstep(0.008, 0.05, fw); vec3 o = vP; float ax = abs(o.x), flat_ = smoothstep(0.35, 0.75, abs(vO.y)); float s = o.z + ax * mix(0.62, 0.35, uJet); float zig = abs(fract(ax / 0.3) - 0.5) * 0.3 * step(0.62, h1(floor(s / 1.9 + 0.5) + 3.0)) * step(ax, 1.25) * flat_ * (1.0 - uJet);
    float maj = seam(s + zig, 1.9, fw), row = floor(s / 0.95), col = floor(mix(o.y, ax, flat_) / 0.86); float mn = seam(s, 0.95, fw) * step(0.45, h1(row * 7.3 + col * 3.1 + 11.0)); float ln = seam(mix(o.y + 0.2, ax + 0.31, flat_), 0.86, fw) * step(0.35, h1(floor(s / 1.9) * 5.1 + col * 1.7));
    float line = max(max(maj, mn * 0.8), ln * 0.9) * lod, tp = (band(s + zig, 1.9, 0.055) * 0.9 + band(mix(o.y + 0.2, ax + 0.31, flat_), 1.72, 0.045) * 0.6) * (1.0 - uJet) * (1.0 - smoothstep(0.03, 0.2, fw));
    float id = h1(floor(s / 0.95) * 3.7 + col * 9.1 + sign(o.x) * 2.0); vec4 a = texture2D(tA, vec2(s * 0.09, mix(o.y, ax, flat_) * 0.23)), g = texture2D(tA, o.xz * vec2(0.7, 0.16) + o.y * 0.3);
    alb *= 0.93 + 0.12 * id; alb *= 0.84 + 0.3 * a.r; alb = mix(alb, uTape, clamp(tp, 0.0, 1.0) * 0.42); alb *= 1.0 - 0.13 * smoothstep(0.55, 0.85, g.r) - 0.62 * line; rough += (a.r - 0.5) * 0.22 + (id - 0.5) * 0.06 + line * 0.25; ao *= 1.0 - 0.5 * line;
    if (uJet > 0.5) { vec2 rv = vec2(fract(s / 0.075), fract((s - 0.06) / 0.95)); float riv = smoothstep(0.35, 0.2, length(vec2(rv.x - 0.5, (rv.y - 0.03) * 12.0))); alb *= 1.0 - riv * 0.2 * lod; alb *= 1.0 - 0.3 * smoothstep(3.0, 7.0, o.z) * g.g; }
    if (uCarbon > 0.0) { vec2 t = mix(o.zy, o.xz, flat_) * 42.0; vec2 cell = floor(t); float tw = mod(cell.x + cell.y, 4.0) < 2.0 ? 1.0 : 0.0, th = tw > 0.5 ? sin(fract(t.x) * 3.1416) : sin(fract(t.y) * 3.1416); float cl = 1.0 - smoothstep(0.002, 0.014, fw); alb *= mix(1.0, 0.55 + 0.75 * th * (0.7 + 0.3 * tw), uCarbon * cl); rough -= 0.08 * uCarbon; n = normalize(n + mat3(modelMatrixF) * vec3(tw - 0.5, 0.0, 0.5 - tw) * 0.13 * uCarbon * cl); }
    if (o.z > uCan.x && o.z < uCan.y && ax < uCan.z * (1.0 - 0.9 * pow(abs((o.z - uCan.x) / (uCan.y - uCan.x) * 2.0 - 1.0), 4.0)) && o.y > uCan.w && vO.y > 0.2) { alb = vec3(0.012); metal = 0.0; rough = 0.8; }`,
  glass: ``, dark: `alb *= 0.8 + 0.4 * texture2D(tA, vP.xz * 0.8 + vP.y).r;`,
  engine: `vec4 a = texture2D(tA, vec2(atan(vP.y, vP.x) * 0.9, vP.z * 0.5)); alb = mix(vec3(0.26, 0.2, 0.16), vec3(0.12, 0.13, 0.19), a.r); rough += a.g * 0.2; emit = uColor;`,
  store: `alb *= 0.9 + 0.2 * texture2D(tA, vP.xz * 1.3 + vP.y).r; float b1 = step(abs(vP.z + 0.72), 0.03) + step(abs(vP.z - 0.35), 0.02); alb = mix(alb, vec3(0.42, 0.3, 0.05), clamp(b1, 0.0, 1.0)); if (vP.z < -1.33 && vP.z > -1.8) alb = vec3(0.06, 0.07, 0.08);`,
  // رنگ نظامی با لکه‌های استتار، درز ورق، خاک پای بدنه
  truck: `vec3 q = vP; vec2 uv = abs(vO.y) > 0.6 ? q.xz : abs(vO.x) > 0.6 ? q.zy : q.xy; float cam = texture2D(tA, uv * 0.055 + 0.13).r, cam2 = texture2D(tA, uv * 0.04 + 0.6).r; alb = mix(alb, uTape, smoothstep(0.5, 0.54, cam)); alb = mix(alb, vec3(0.075, 0.07, 0.05), smoothstep(0.58, 0.62, cam2)); vec4 a = texture2D(tA, uv * 0.37); alb *= 0.75 + 0.5 * a.r;
    float ln = max(seam(uv.x, 1.25, fw), seam(uv.y, 0.92, fw)) * (1.0 - smoothstep(0.01, 0.08, fw)); alb *= 1.0 - 0.5 * ln; ao *= 0.55 + 0.45 * smoothstep(0.0, 2.2, q.y); alb = mix(alb, vec3(0.36, 0.28, 0.18), (1.0 - smoothstep(0.2, 2.6, q.y + a.r * 1.4)) * 0.65); alb = mix(alb, vec3(0.17, 0.075, 0.035), smoothstep(0.66, 0.8, a.g * a.a * 1.7) * 0.5); rough += a.r * 0.2;`,
  metal: `vec4 a = texture2D(tA, vP.xy * 0.4 + vP.z * 0.3); alb *= 0.75 + 0.45 * a.r; rough += (a.r - 0.5) * 0.3; vec2 m = abs(fract(vP.xy / 0.3) - 0.5); if (uEmit > 0.5) alb *= 0.55 + 0.45 * smoothstep(0.12, 0.2, max(m.x, m.y)) ;`,
  sand: `float ang = atan(vP.z, vP.x), row = floor(vP.y / 0.28), k = fract(ang * 17.0 + row * 0.5 + (h1(row) - 0.5) * 0.3); n = normalize(n + vec3(-sin(ang), 0.0, cos(ang)) * (k - 0.5) * 1.1 + vec3(0.0, 1.0, 0.0) * (fract(vP.y / 0.28) - 0.5) * 1.3); float gap = smoothstep(-0.05, 0.16, min(k, 1.0 - k)) * smoothstep(-0.1, 0.3, min(fract(vP.y / 0.28), 1.0 - fract(vP.y / 0.28))); alb *= (0.45 + 0.55 * gap) * (0.75 + 0.5 * texture2D(tA, vec2(ang * 3.0, vP.y)).r) * (0.85 + 0.3 * h1(floor(ang * 17.0 + row * 0.5) + row * 13.0)); ao *= 0.5 + 0.5 * gap;`,
  // برگ: لبه‌ها با بافت سوراخ می‌شوند تا مثل توپ دیده نشود
  // ساختمان: vM جنس سطح را می‌گوید. پنجره‌ها قاب، پرده و تورفتگی دارند
  house: `vec3 q = vP; vec2 uv = abs(vO.x) > 0.5 ? q.zy : q.xy; bool wall = abs(vO.y) < 0.5; vec4 a = texture2D(tA, (wall ? uv : q.xz) * 0.07), b = texture2D(tA, (wall ? uv : q.xz) * 0.61); float seed = floor(vC.x * 64.0 + 0.5) * 7.0 + floor(vC.z * 64.0 + 0.5) * 3.0; float grime = wall ? smoothstep(0.35, 0.8, texture2D(tA, vec2(uv.x * 0.21, uv.y * 0.018)).r) : 0.0;
    if (vM < 0.5 && wall) { alb = vC * (0.8 + 0.35 * a.r) * (0.93 + 0.14 * b.a) * (1.0 - 0.28 * grime); vec2 g = vec2(uv.x / 3.1, (uv.y - 0.4) / 3.3), f = fract(g), k = floor(g); float id = h1(k.x * 3.1 + k.y * 17.7 + seed), shop = step(k.y, 0.5) * step(0.5, h1(seed + 2.0)); vec2 lo = mix(vec2(0.25, 0.27), vec2(0.06, 0.05), shop), hi = mix(vec2(0.75, 0.76), vec2(0.94, 0.8), shop); vec2 w = smoothstep(lo - fw * 0.2, lo + 0.02, f) * smoothstep(hi + fw * 0.2, hi - 0.02, f); float win = w.x * w.y * step(0.0, k.y), nearw = 1.0 - smoothstep(0.35, 1.6, fw); vec2 fr = min(f - lo, hi - f); float frame = win * (1.0 - smoothstep(0.018, 0.03, min(min(fr.x, fr.y), abs(f.x - 0.5)))) * (1.0 - smoothstep(0.03, 0.15, fw)); vec3 gl = mix(vec3(0.018, 0.026, 0.032), vec3(0.36, 0.33, 0.28), step(0.62, id) * step(1.0 - fract(id * 9.7) * 0.8, f.y) * 0.8);
      float av = 0.22; alb = mix(alb, gl, mix(av, win, nearw)); alb = mix(alb, vec3(0.42, 0.4, 0.37), frame); rough = mix(rough, 0.1, win * nearw * (1.0 - frame)); n = normalize(n + (vec3(h1(id * 91.0), h1(id * 53.0), h1(id * 17.0)) - 0.5) * 0.05 * win * nearw); ao *= mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.18, hi.y - f.y), win * nearw); emit = mix(vec3(1.0, 0.5, 0.17), vec3(0.8, 0.75, 0.6), step(0.8, h1(id * 7.0))) * mix(0.1, win * (0.35 + 0.65 * f.y), nearw) * step(0.68, h1(id * 31.0)) * uNight * uPower * 0.13; ao *= 0.55 + 0.45 * smoothstep(0.0, 7.0, q.y); alb *= 1.0 - 0.3 * smoothstep(0.945, 0.965, f.y) * nearw; }
    else if (vM < 1.5) { alb = mix(vec3(0.3, 0.29, 0.275), vC * 0.62, 0.35) * (0.7 + 0.55 * a.r) * (0.9 + 0.2 * b.a); alb = mix(alb, vec3(0.14), smoothstep(0.6, 0.7, a.g) * 0.4); }
    else if (vM < 2.5) { vec2 g = vec2(uv.x / 1.7, uv.y / 3.5), f = fract(g), k = floor(g); float nearw = 1.0 - smoothstep(0.3, 1.5, fw), id = h1(k.x * 5.3 + k.y * 11.9 + seed), sp = smoothstep(0.76, 0.79, f.y), mu = max(1.0 - smoothstep(0.03, 0.045 + fw * 0.3, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.015, 0.03 + fw * 0.2, min(f.y, 1.0 - f.y))); alb = vC * mix(0.16, 0.42, sp * 0.8) * (0.85 + 0.3 * id); alb = mix(alb, vec3(0.3, 0.31, 0.32), mu * 0.7 * nearw); metal = 0.55; rough = mix(0.16, mix(0.07, 0.35, max(sp, mu)), nearw); n = normalize(n + (vec3(h1(id * 91.0), h1(id * 53.0), h1(id * 17.0)) - 0.5) * 0.045 * nearw); emit = vec3(1.0, 0.66, 0.32) * (0.4 + 0.6 * id) * step(0.7, h1(k.y * 3.7 + floor(k.x / 4.0) * 7.1 + seed)) * (1.0 - max(sp, mu) * nearw) * uNight * uPower * 0.11; ao *= 0.7 + 0.3 * smoothstep(0.0, 20.0, q.y); }
    else if (vM < 3.5) { alb = mix(vec3(0.56, 0.54, 0.5), vC, 0.3) * (0.75 + 0.4 * a.r) * (1.0 - 0.2 * grime); }
    else if (vM < 4.5) { alb = mix(vec3(0.36, 0.38, 0.4), vec3(0.62, 0.63, 0.62), step(0.4, h1(seed))) * (0.7 + 0.5 * b.r); metal = 0.35; rough = 0.45; }
    else if (vM < 5.5) { float rw = fract(q.y / 0.21), cl = fract(q.x / 0.24); alb = mix(vec3(0.33, 0.115, 0.06), vec3(0.42, 0.19, 0.1), h1(seed)) * (0.65 + 0.6 * a.r) * (0.85 + 0.3 * b.r); float nr = 1.0 - smoothstep(0.03, 0.14, fw); alb *= mix(1.0, (0.55 + 0.45 * smoothstep(0.0, 0.3, rw)) * (0.7 + 0.3 * sin(cl * 3.1416)), nr); rough = 0.8; }
    else { alb = mix(vec3(0.02, 0.24, 0.27), vec3(0.03, 0.35, 0.33), a.r); rough = 0.28; vec2 t = abs(fract(vec2(atan(vL.z, vL.x) * 5.0, vL.y * 26.0)) - 0.5); alb = mix(alb, vec3(0.6, 0.5, 0.2), smoothstep(0.4, 0.46, max(t.x, t.y)) * 0.6); }`,
  pit: `vec4 a = texture2D(tA, vP.xz * 5.0 + vP.y * 3.0); alb *= 0.8 + 0.4 * a.a; rough += (a.a - 0.5) * 0.2; n = normalize(n + (a.rgb - 0.5) * 0.07);`,
  cloth: `vec2 t = fract((abs(vO.y) > 0.6 ? vP.xz : vP.xy) * 260.0) - 0.5; float k = 1.0 - smoothstep(0.0005, 0.003, fw); alb *= 1.0 - 0.35 * k * max(abs(t.x), abs(t.y)) * 2.0; alb *= 0.8 + 0.4 * texture2D(tA, vP.xy * 2.0).r;`,
};
const DEF: Record<Kind, [number, number]> = { skin: [0.55, 0.42], glass: [0, 0.05], dark: [0.1, 0.72], engine: [0.9, 0.42], store: [0.05, 0.4], truck: [0.05, 0.72], metal: [0.6, 0.5], sand: [0, 0.95], house: [0, 0.88], pit: [0.05, 0.62], cloth: [0, 0.95] };

export function realMaterial(kind: Kind, color: THREE.ColorRepresentation, o: RealOpts = {}): WireMat {
  const glass = kind === 'glass';
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: glass, ...(glass ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation } : {}),
    uniforms: lights({ uColor: { value: new THREE.Color(color) }, uTape: { value: new THREE.Color(o.tape ?? color) }, uMetal: { value: o.metal ?? DEF[kind][0] }, uRough: { value: o.rough ?? DEF[kind][1] }, uCarbon: { value: o.carbon ?? 0 }, uJet: { value: o.jet ?? 0 }, uEmit: { value: o.emit ?? 0 }, uGain: { value: 1 }, uHeat: { value: o.heat ?? 0.35 }, uDamage: { value: 0 }, uGhost: { value: 0 }, uCan: { value: new THREE.Vector4(...(o.canopy ?? [1, 0, 0, 0])) }, uBase: o.base ?? { value: new THREE.Matrix3() } }),
    vertexShader: `
      ${kind === 'house' ? 'attribute float aM; varying float vM;' : ''} uniform mat4 uShM; uniform mat3 uBase; uniform float uTime; varying vec3 vP, vL, vO, vN, vNv, vV, vS, vC; varying mat3 modelMatrixF;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal; vL = position; vP = position; vC = vec3(1.0); vO = normal; modelMatrixF = uBase * mat3(modelMatrix);
        #ifdef USE_INSTANCING
          vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = position * sc; p = instanceMatrix * p; n = normalize(mat3(instanceMatrix) * (n / (sc * sc)));
          vC = fract(instanceMatrix[3].xzx * vec3(0.137, 0.173, 0.0931));
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        ${kind === 'house' ? 'vM = aM;' : ''} vec4 w = modelMatrix * p, mv = viewMatrix * w; vN = uBase * mat3(modelMatrix) * n; vNv = mat3(viewMatrix) * mat3(modelMatrix) * n; vV = mv.xyz; vS = (uShM * w).xyz; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor, uTape; uniform float uMetal, uRough, uCarbon, uJet, uEmit, uGain, uHeat, uDamage, uGhost, uTime, uFog, uThermal; uniform vec4 uCan, uLights[6]; uniform mat3 uBase;
      varying vec3 vP, vL, vO, vN, vNv, vV, vS, vC; varying mat3 modelMatrixF; ${kind === 'house' ? 'varying float vM;' : ''} ${LIGHT}
      float h1(float x) { return fract(sin(x * 12.9898) * 43758.5453); }
      float seam(float x, float per, float fw) { float f = abs(fract(x / per + 0.5) - 0.5) * per; return 1.0 - smoothstep(0.005, 0.005 + max(fw, 0.004), f); }
      float band(float x, float per, float w) { return 1.0 - smoothstep(w, w + 0.012, abs(fract(x / per + 0.5) - 0.5) * per); }
      void main() {
        float D = length(vV); vec3 vv = -vV / D, g = cross(dFdx(vV), dFdy(vV)); if (dot(g, vv) < 0.0) g = -g; vec3 V = uBase * (vv * mat3(viewMatrix)), n = normalize(vN + vec3(0.0, 1e-5, 0.0)); if (dot(vNv, g) < 0.0) n = -n;
        if (uGhost > 0.0 && mod(gl_FragCoord.x + gl_FragCoord.y, 4.0) > 0.5) discard;
        float fw = length(fwidth(vP)), metal = uMetal, rough = uRough, ao = 1.0, wrap = 0.0; vec3 alb = uColor, emit = vec3(0.0);
        { ${KINDS[kind]} }
        if (uDamage > 0.0) { vec2 uv = vP.xz * 0.21 + vP.y * 0.13; vec4 a = texture2D(tA, uv); float k = a.r * 0.75 + a.g * 0.35, th = 1.0 - uDamage * 0.62, burn = smoothstep(th - 0.12, th + 0.02, k); if (k > th + 0.2) discard; alb = mix(alb, vec3(0.015), burn); metal *= 1.0 - burn; rough = mix(rough, 0.95, burn); emit += vec3(3.0, 0.75, 0.12) * smoothstep(0.05, 0.0, abs(k - th - 0.13)) * (0.6 + 0.4 * sin(uTime * 9.0 + k * 60.0)) * burn * step(uDamage, 2.0); }
        alb *= min(uGain, 1.0); rough = clamp(rough, 0.05, 1.0); float sh = ${kind === 'skin' || kind === 'store' || kind === 'dark' || kind === 'engine' ? 'shadowAt(vS, 0.0011, 0.0011)' : '1.0'};
        ${glass ? `vec3 r = reflect(-V, n); float f = 0.05 + 0.95 * pow(1.0 - max(dot(n, V), 0.0), 5.0); vec3 rc = skyCol(r, 0.03); rc += uSunC * smoothstep(0.5, 0.8, texture2D(tA, r.xz / (abs(r.y) + 0.25) * 0.12).r) * 0.18 * step(0.0, r.y); vec3 h = normalize(uSunDir + V); vec3 col = rc * (f + uColor * 0.42) + uSunC * pow(max(dot(n, h), 0.0), 900.0) * 14.0; float al = clamp(uMetal + f, 0.0, 1.0); emit = vec3(0.0);`
          : `vec3 col = shade(alb, metal, rough, n, V, sh, ao) + emit; col += alb * uSunC * wrap * 0.35 * max(0.0, 0.5 + 0.5 * dot(n, uSunDir)); float al = 1.0;`}
        for (int i = 0; i < 6; i++) { vec3 q = uLights[i].xyz - (vV * mat3(viewMatrix) + cameraPosition); col += alb * vec3(2.4, 1.0, 0.3) * uLights[i].w / (1.0 + dot(q, q) * 0.0004); }
        ${kind === 'pit' || kind === 'cloth' ? '' : 'col = haze(col, -V, D, uFog) * (al < 1.0 ? al : 1.0) + (al < 1.0 ? col * (1.0 - al) : vec3(0.0));'}
        if (uThermal > 0.5) { float h = uHeat * (0.55 + 0.45 * abs(dot(n, V))); col = vec3(h * h) * mix(0.6, 1.0, exp(-uFog * D)); al = 1.0; }
        gl_FragColor = vec4(col, al);
      }`,
  }) as WireMat;
}

// ---------- زمین
export const TERRAIN_REAL = `
  uniform float uFog, uTime, uThermal; uniform vec4 uLights[6]; uniform float uTreeR, uForest; uniform vec4 uTown; uniform vec2 uBlk; varying vec2 vP; varying vec3 vN, vW, vV; varying float vH, vB; varying vec4 vK; ${LIGHT}
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 nm(vec2 u) { vec3 t = texture2D(tB, u).xyz; return vec3(t.xy * 2.0 - 1.0, t.z); }
  void main() {
    float D = length(vV); vec3 V = normalize(-vV) * mat3(viewMatrix), wp = vW + uOrigin, n = normalize(vN), col; float thermal; float rq = abs(vK.y); bool riv = rq < 1.0 && vH > 0.4, sea = riv || (vH < 0.05 + fwidth(vH) && !(vK.x < -1.1 && vH > -8.0));
    if (sea) {
      vec2 p = riv ? wp.xz * vec2(2.6, 1.6) + vec2(0.0, uTime * 5.0 * (1.0 - rq * 0.6)) : wp.xz; vec3 a = nm(p / 61.0 + uTime * vec2(0.011, 0.007)), b = nm(p / 23.0 - uTime * vec2(0.013, 0.021)), c = nm(p / 340.0 + uTime * 0.002); float k = 0.17 / (1.0 + D * 0.00035); n = normalize(vec3(a.x * k + b.x * k * 0.7 + c.x * k, 1.0, a.y * k + b.y * k * 0.7 + c.y * k));
      float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0); vec3 r = reflect(-V, n); r.y = abs(r.y), col = mix((riv ? mix(vec3(0.022, 0.06, 0.05), vec3(0.075, 0.085, 0.05), rq * rq) : vec3(0.006, 0.05, 0.07)) * (uZen + uHorC + uSunC * 0.35), skyCol(r, 0.06), f); float s = max(dot(normalize(uSunDir + V), n), 0.0); col += uSunC * (pow(s, 420.0) * 5.0 + pow(s, 60.0) * 0.12) * step(0.0, uSunDir.y);
      col = mix(col, vec3(0.75) * (uHorC + uSunC * 0.3), smoothstep(riv ? 0.66 : 0.72, 0.9, a.z * 0.6 + b.z * 0.6 + (riv ? rq * rq * 0.12 : 0.0)) * (riv ? 0.4 : 0.25) * (1.0 - smoothstep(600.0, 4000.0, D))); thermal = 0.03;
    } else {
      vec4 mac = texture2D(tA, wp.xz / 2900.0), mid = texture2D(tA, wp.xz / 330.0), det = texture2D(tA, wp.xz / 37.0), fin = vec4(0.5); float fd = 1.0 - smoothstep(150.0, 800.0, D), md = 1.0 - smoothstep(1200.0, 5000.0, D); if (fd > 0.0) fin = texture2D(tA, wp.xz / 7.3);
      // هر بافت فقط جایی خوانده می‌شود که وزنش صفر نیست؛ وزن‌ها نرم به صفر می‌رسند و مرزی دیده نمی‌شود
      float sl = n.y + (det.r - 0.5) * 0.16 + (mid.r - 0.5) * 0.14, rk = 1.0 - smoothstep(0.76, 0.9, sl); rk = max(rk, smoothstep(0.62, 1.0, det.g * mid.g * 1.6) * 0.55);
      // سنگ لایه‌لایه روی شیب؛ دو تصویر عمودی به‌جای کشیدگی
      vec3 g0 = nm(wp.xz / 1150.0 + 0.21); vec2 w = pow(abs(n.xz), vec2(3.0)); w /= w.x + w.y + 1e-4; w = max(w - 0.08, 0.0); w /= w.x + w.y + 1e-4; vec2 ux = wp.zy, uz = wp.xy; vec4 r1 = vec4(0.5), r2 = vec4(0.45); vec3 a1 = vec3(0.0, 0.0, 0.5), a2 = a1, a3 = vec3(0.0), a4 = a3, rock = vec3(0.0);
      if (rk > 0.0) { r1 = vec4(0.0); if (w.x > 0.0) { r1 += texture2D(tA, ux / 71.0) * w.x; a1 = nm(ux / 71.0); } if (w.y > 0.0) { r1 += texture2D(tA, uz / 71.0) * w.y; a2 = nm(uz / 71.0); }
      if (md > 0.0) { r2 = vec4(0.0); if (w.x > 0.0) { r2 += texture2D(tA, ux / 13.0) * w.x; a3 = nm(ux / 13.0); } if (w.y > 0.0) { r2 += texture2D(tA, uz / 13.0) * w.y; a4 = nm(uz / 13.0); } }
      float bed = wp.y * 0.0075 + mac.r * 1.6 + mid.r * 0.32 + (wp.x - wp.z) * 0.00035; vec4 st = texture2D(tA, vec2(bed, 0.31)); float st2 = texture2D(tA, vec2(bed * 5.0, 0.77)).r;
      rock = mix(vec3(0.15, 0.13, 0.11), vec3(0.4, 0.345, 0.275), smoothstep(0.25, 0.75, st.r * 0.55 + st2 * 0.22 + r1.r * 0.3)); rock = mix(rock, vec3(0.33, 0.2, 0.135), smoothstep(0.52, 0.72, st.g) * 0.5); rock *= 0.35 + 0.8 * r1.r + 0.55 * (r2.g - 0.4) * md + 0.35 * (g0.z - 0.35); rock *= 1.0 - 0.55 * smoothstep(0.38, 0.16, r1.g); }
      float dry = clamp(vB * 0.75 + (mac.r - 0.5) * 0.9 + smoothstep(350.0, 1300.0, vH) * 0.45, 0.0, 1.0); vec3 soil = mix(vec3(0.235, 0.175, 0.11), vec3(0.37, 0.285, 0.18), det.r), grass = mix(vec3(0.06, 0.085, 0.026), vec3(0.17, 0.17, 0.062), mid.r * 0.7 + det.r * 0.4 - 0.05), gr = mix(grass, soil, smoothstep(0.3, 0.72, dry + (det.r - 0.5) * 0.5 + (mid.g - 0.5) * 0.4)); gr *= 0.78 + 0.44 * mix(0.5, fin.a, fd);
      // بوته‌های دور: لکه‌های تیره روی دامنه، جایی که درخت مشی کشیده نمی‌شود
      float b1 = texture2D(tA, wp.xz / 155.0 + 0.37).b, b2 = texture2D(tA, wp.xz / 420.0).b, far = smoothstep(300.0, 1400.0, D), veg = smoothstep(0.62, 0.78, b1) * (0.35 + 0.65 * far) * smoothstep(0.42, 0.62, mid.r + (1.0 - dry) * 0.28) + smoothstep(0.66, 0.85, b2) * 0.45 * far * (1.0 - dry); veg *= smoothstep(0.6, 0.8, sl) * (1.0 - smoothstep(900.0, 1500.0, vH)); gr = mix(gr, vec3(0.055, 0.075, 0.028) * (0.7 + 0.6 * det.r), clamp(veg, 0.0, 1.0) * 0.85);
      vec3 alb = mix(gr, rock, rk); alb = mix(alb, vec3(0.55, 0.47, 0.34) * (0.85 + 0.3 * det.a), 1.0 - smoothstep(3.0, 12.0, vH + mid.r * 6.0)); float snow = smoothstep(1250.0, 1700.0, vH + (mid.r - 0.5) * 700.0 + (det.r - 0.5) * 160.0) * smoothstep(0.55, 0.78, sl); alb = mix(alb, vec3(0.62, 0.65, 0.7), snow * 0.92);
      // ---- پوشش: کف جنگل، تاج جنگل در دوردست، کشتزار، ساحل رود، جاده، شهر
      float F = clamp(vK.w, 0.0, 1.0), farm = clamp(-vK.w, 0.0, 1.0), flatn = 0.0, occ = 1.0; vec3 glow = vec3(0.0);
      if (F > 0.01) { float tc = smoothstep(uTreeR * 0.5, uTreeR * 0.96, D); alb = mix(alb, vec3(0.06, 0.06, 0.028) * (0.6 + 0.8 * det.r), F * 0.8 * (1.0 - tc) * (1.0 - rk * 0.5)); if (tc > 0.0) { float w = texture2D(tA, wp.xz / 165.0).b, w2 = texture2D(tA, wp.xz / 95.0 + 0.4).b, cr = max(w, w2 * 0.92); vec3 cn = mix(vec3(0.018, 0.032, 0.01), mix(vec3(0.075, 0.075, 0.03), vec3(0.075, 0.105, 0.026), uForest), smoothstep(0.1, 0.78, cr) * 0.85 + (mid.r - 0.5) * 0.45 + (mac.r - 0.5) * 0.3); cn = mix(cn, cn * vec3(0.55, 0.62, 0.75), smoothstep(380.0, 700.0, vH) * uForest); float m = smoothstep(0.0, 0.22, cr - (1.0 - F) * 0.82) * tc * (1.0 - rk * 0.7); alb = mix(alb, cn, m); occ = mix(1.0, 0.55 + 0.6 * cr, m); } }
      if (farm > 0.02) { vec2 q = mat2(0.9, -0.436, 0.436, 0.9) * wp.xz; float row = floor(q.y / 86.0); q.x += h2(vec2(row, 3.0)) * 170.0; float W = 95.0 + 85.0 * h2(vec2(row, 9.0)), cl = floor(q.x / W), id = h2(vec2(cl, row)), i2 = h2(vec2(row + 7.0, cl)); vec2 e = vec2(min(fract(q.x / W), 1.0 - fract(q.x / W)) * W, min(fract(q.y / 86.0), 1.0 - fract(q.y / 86.0)) * 86.0);
        vec3 fc = id < 0.28 ? vec3(0.1, 0.15, 0.03) : id < 0.5 ? vec3(0.34, 0.27, 0.1) : id < 0.68 ? vec3(0.155, 0.11, 0.07) : id < 0.86 ? vec3(0.16, 0.2, 0.055) : vec3(0.27, 0.235, 0.1); float u = (i2 < 0.5 ? q.x : q.y), fq = fwidth(u); fc *= (0.8 + 0.4 * det.r) * (1.0 + 0.22 * sin(u * 2.1) * (1.0 - smoothstep(0.3, 1.4, fq)) + 0.12 * sin(u * 0.42) * (1.0 - smoothstep(2.0, 7.0, fq))) * (0.86 + 0.28 * fin.a); float hd = 1.0 - smoothstep(1.2 + mid.r * 3.0, 3.2 + mid.r * 3.0 + fwidth(e.x) + fwidth(e.y), min(e.x, e.y)); fc = mix(fc, vec3(0.045, 0.062, 0.02), hd * 0.85); float k = smoothstep(0.35, 0.6, farm) * (1.0 - rk); alb = mix(alb, fc, k); flatn = k * 0.6; }
      if (rq < 2.3) { float b = 1.0 - smoothstep(1.15, 1.75 + (det.r - 0.5), rq); vec3 gv = mix(vec3(0.36, 0.32, 0.25), vec3(0.22, 0.2, 0.165), det.r) * (0.7 + 0.6 * fin.a); alb = mix(alb, mix(vec3(0.085, 0.075, 0.055), gv, smoothstep(1.02, 1.28, rq)), b * 0.92); }
      float rd = abs(vK.z), fr = fwidth(vK.z); if (rd < 14.0 + fr * 2.0) { float w = 4.4, r = 1.0 - smoothstep(w, w + max(fr, 0.5), rd), cov = min(1.0, w * 2.0 / max(fr, 0.01)), sh = 1.0 - smoothstep(6.0, 10.0 + fr, rd + mid.r * 3.0); vec3 rc = uForest > 0.5 ? vec3(0.05, 0.05, 0.052) * (0.8 + 0.4 * det.a) : mix(vec3(0.4, 0.33, 0.235), vec3(0.27, 0.21, 0.145), smoothstep(0.7, 1.4, abs(rd - 1.9)) * 0.5 + det.r * 0.4); if (uForest > 0.5) rc = mix(rc, vec3(0.5), (1.0 - smoothstep(0.1, 0.2 + fr, rd)) * step(0.45, fract(wp.z / 9.0)) * 0.7 * (1.0 - smoothstep(0.2, 1.2, fr))); alb = mix(alb, vec3(0.33, 0.28, 0.2) * (0.7 + 0.6 * det.r), sh * 0.55 * cov); alb = mix(alb, rc, r * cov); flatn = max(flatn, r); }
      vec2 td = wp.xz - uTown.xy; float tr = length(td); if (tr < uTown.z * 1.03 && rq > 1.25) { float c = cos(uTown.w), s = sin(uTown.w), B = uBlk.x; vec2 g = vec2(td.x * c + td.y * s, -td.x * s + td.y * c) / B, gi = floor(g + 0.5), gf = g - gi, st = (0.5 - abs(gf)) * B; float d = min(st.x, st.y), dw = fwidth(d) + 0.05, al = st.x < st.y ? g.y * B : g.x * B, cr = max(st.x, st.y), pk = uBlk.y * step(abs(mod(gi.x, 5.0) - 2.0), 0.1) * step(abs(mod(gi.y, 4.0) - 1.0), 0.1), id = h2(gi), k = 1.0 - smoothstep(uTown.z * 0.96, uTown.z * 1.02, tr);
        vec3 yard = mix(mix(vec3(0.34, 0.32, 0.285), vec3(0.24, 0.225, 0.2), id), vec3(0.1, 0.125, 0.045), step(0.5, fract(id * 7.7)) * smoothstep(0.42, 0.6, mid.r + det.r * 0.3)); yard = mix(yard, vec3(0.095, 0.135, 0.04) * (0.8 + 0.4 * det.r), pk); float pth = pk * (1.0 - smoothstep(1.5, 1.8 + dw, min(abs(gf.x - gf.y), abs(gf.x + gf.y)) * B * 0.7)); yard = mix(yard, vec3(0.45, 0.4, 0.3), pth); yard *= 0.8 + 0.4 * det.a;
        vec3 as = vec3(0.058, 0.058, 0.062) * (0.75 + 0.5 * det.r) * (0.9 + 0.2 * fin.a), sw = vec3(0.4, 0.385, 0.355) * (0.85 + 0.3 * fin.a); as = mix(as, vec3(0.62), (1.0 - smoothstep(0.09, 0.14 + dw * 0.5, d)) * step(0.5, fract(al / 7.0)) * step(9.0, cr) * min(1.0, 0.25 / dw)); as = mix(as, vec3(0.6), step(7.0, cr) * step(cr, 10.0) * step(0.5, fract(d / 0.9)) * step(d, 4.8) * (1.0 - smoothstep(0.2, 0.5, dw)));
        vec3 tc = mix(as, sw, smoothstep(5.0, 5.2 + dw, d)); tc = mix(tc, yard, smoothstep(8.2, 8.5 + dw, d)); alb = mix(alb, tc, k); flatn = max(flatn, k); float ls = (abs(fract(al / 34.0) - 0.5) - 0.0) * 34.0, l2 = ls * ls + (d - 5.6) * (d - 5.6); glow = vec3(1.0, 0.58, 0.22) * (exp(-l2 * 0.012) * 0.05 + exp(-l2 * 0.5) * 0.6) * k * uNight * uPower; }
      vec3 g1 = vec3(0.0, 0.0, 0.5), g2 = nm(wp.xz / 330.0), g3 = vec3(0.0); if (md > 0.0) g1 = nm(wp.xz / 37.0); if (fd > 0.0) g3 = nm(wp.xz / 7.3);
      vec3 pr = vec3(0.0, a1.y + a3.y * 0.6 * md, a1.x + a3.x * 0.6 * md) * w.x + vec3(a2.x + a4.x * 0.6 * md, a2.y + a4.y * 0.6 * md, 0.0) * w.y, pg = vec3(g1.x * md + g2.x * 0.8 + g3.x * fd * 0.8, 0.0, g1.y * md + g2.y * 0.8 + g3.y * fd * 0.8); n = normalize(n + mix(pg * 0.42, pr * 1.0, rk) * (1.0 - 0.5 * snow) * (1.0 - 0.8 * flatn) + vec3(g0.x, 0.0, g0.y) * (0.35 + 0.75 * rk) * (1.0 - 0.9 * flatn) + vec3(g2.x, 0.0, g2.y) * 0.7 * rk);
      float ao = clamp(0.45 + 0.75 * mix(g2.z * 0.5 + g1.z * 0.5, a1.z, rk), 0.35, 1.0) * occ, sh = shadowAt((uShM * vec4(vW, 1.0)).xyz, 0.0, 0.004); vec3 h = normalize(uSunDir + V); float nl = max(dot(n, uSunDir), 0.0);
      col = alb * (uSunC * nl * sh * (0.75 + 0.25 * ao) + irr(n) * ao) + uSunC * nl * sh * pow(max(dot(n, h), 0.0), 24.0) * (0.02 + 0.15 * snow) + glow; thermal = 0.09 + 0.1 * nl * dot(alb, vec3(0.7)) + 0.05 * rk;
      for (int i = 0; i < 6; i++) { float d = distance(vW, uLights[i].xyz); col += alb * vec3(2.6, 1.1, 0.34) * uLights[i].w / (1.0 + d * d * 0.00006 * 2.0) * max(0.0, 0.4 + 0.6 * n.y); }
    }
    col = haze(col, -V, D, uFog); if (uThermal > 0.5) col = vec3(max(0.0, thermal)) * mix(0.5, 1.0, exp(-uFog * D)); gl_FragColor = vec4(col, 1.0);
  }`;

// ---------- آسمان
export const skyMaterial = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: lights({ uDisc: { value: 1 } }),
  vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }`,
  fragmentShader: `uniform float uThermal, uTime, uDisc; varying vec3 vD; ${LIGHT} float h3(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
    void main() { vec3 d = normalize(vD), c = airCol(d); float e = d.y, sd = dot(d, uSunDir), up = smoothstep(0.0, 0.25, e);
      if (uNight > 0.2) { vec3 q = d * 230.0, k = floor(q); float r = h3(k); if (r > 0.9945) { vec3 o = fract(q) - 0.5; float m = fract(r * 9173.0); c += mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.85, 0.65), fract(m * 7.0)) * smoothstep(0.28, 0.0, length(o)) * (0.05 + 1.4 * m * m * m * m) * up * smoothstep(0.2, 1.0, uNight) * (0.8 + 0.2 * sin(uTime * 3.0 + m * 90.0)); } float mw = abs(dot(d, normalize(vec3(0.6, 0.35, 0.72)))); c += vec3(0.02, 0.022, 0.032) * exp(-mw * mw * 26.0) * texture2D(tA, d.xz * 0.8).r * up * smoothstep(0.5, 1.0, uNight); }
      // ابرهای نازک بلند
      vec2 u = d.xz / (max(e, 0.0) + 0.16); float ci = texture2D(tA, u * vec2(0.05, 0.13) + uTime * 0.0004).r * 0.6 + texture2D(tA, u * vec2(0.17, 0.4)).r * 0.4; ci = smoothstep(0.5, 0.78, ci) * smoothstep(0.02, 0.22, e) * 0.5; c = mix(c, uHorC * 0.75 + uSunC * (0.12 + 0.14 * pow(max(sd, 0.0), 4.0)), ci);
      float r = acos(clamp(sd, -1.0, 1.0)) * uDisc; if (uNight > 0.9) { if (r < 0.021) { vec3 a = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), b = cross(a, uSunDir); vec2 m = vec2(dot(d, a), dot(d, b)); c = mix(c, vec3(0.95, 0.96, 0.9) * (0.45 + 0.6 * texture2D(tA, m * 9.0 + 0.2).r), smoothstep(0.021, 0.0195, r)); } c += vec3(0.05, 0.065, 0.09) * exp(-r * 16.0); }
      else c += uSunC * (smoothstep(0.0125, 0.009, r) * 14.0 + exp(-r * 42.0) * 0.8) * smoothstep(-0.02, 0.01, e);
      if (uThermal > 0.5) c = vec3(0.004); gl_FragColor = vec4(c, 1.0); }` });
/** ابر پفی: دسته‌ای تکهٔ نرم رو به دوربین */
export const cloudMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: lights(),
  vertexShader: `attribute vec4 aC; attribute vec4 aD; varying vec2 vU; varying vec4 vI; varying vec3 vV; void main() { vec4 m = viewMatrix * modelMatrix * vec4(aC.xyz, 1.0); m.xy += position.xy * aC.w * vec2(1.0, aD.w); vU = position.xy; vI = aD; vV = m.xyz; gl_Position = projectionMatrix * m; }`,
  fragmentShader: `uniform float uFog, uThermal; varying vec2 vU; varying vec4 vI; varying vec3 vV; ${LIGHT} void main() { float r = length(vU), D = length(vV); vec2 u = vU * 0.16 + vI.xy; float a = texture2D(tA, u).r * 0.65 + texture2D(tA, u * 3.1).r * 0.35, al = smoothstep(0.18, 0.62, (1.0 - r) * 0.85 + (a - 0.5) * 1.25) * smoothstep(1.0, 0.75, r); al *= 0.8 * smoothstep(80.0, 700.0, D); if (al < 0.004 || uThermal > 0.5) discard;
    vec3 n = normalize(vec3(vU + (a - 0.5) * 0.9, 0.75)) * mat3(viewMatrix); vec3 V = -normalize(vV) * mat3(viewMatrix); float lit = 0.5 + 0.5 * dot(n, uSunDir), th = 0.45 + 0.55 * smoothstep(-0.8, 0.5, vU.y + vI.z); vec3 c = uSunC * (0.1 + 0.24 * lit) * th + (uZen * 0.55 + uHorC * 0.45) * (0.5 + 0.35 * th); c += uSunC * pow(max(dot(-V, uSunDir), 0.0), 12.0) * (1.0 - al) * 0.5; c = haze(c, -V, D, uFog * 0.75); gl_FragColor = vec4(c * al, al); }` });

/** نقشهٔ سایهٔ جنگندهٔ خودی؛ هم روی بدنه می‌افتد هم روی زمین */
export class PlaneShadow {
  rt = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); private cam = new THREE.OrthographicCamera(-11, 11, 11, -11, 1, 61); private mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  constructor() { this.cam.layers.set(2); R.tSh.value = this.rt.depthTexture; }
  render(r: THREE.WebGLRenderer, world: THREE.Scene, pos: THREE.Vector3, on: boolean) {
    R.uShOn.value = on ? 1 : 0; if (!on) return; const c = this.cam; c.position.copy(pos).addScaledVector(R.uSunDir.value, 30); c.up.set(0, 0, 1); c.lookAt(pos); c.updateMatrixWorld(); R.uShM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const o = r.getRenderTarget(); world.overrideMaterial = this.mat; r.setRenderTarget(this.rt); r.clear(); r.render(world, c); r.setRenderTarget(o); world.overrideMaterial = null;
  }
  dispose() { this.rt.depthTexture?.dispose(); this.rt.dispose(); this.mat.dispose(); R.tSh.value = null; R.uShOn.value = 0; }
}
