import * as THREE from 'three';
import { G, LINE_GLSL, ghostMaterial, type WireMat } from './wire';
import { cubeSphere, quadGeometry, tube, patch, type Quad, type P3 } from '../models/kit';
import type { Quality } from '../data/quality';
import type { Heightfield } from '../world/heightfield';
import { clamp } from '../core/math';
import { LOOK, R, realMaterial } from './real';

const WIND = new THREE.Vector3(7, 0.6, 3);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const dirIn = (v: THREE.Vector3) => { do v.set(rnd(), rnd(), rnd()); while (v.lengthSq() > 1 || v.lengthSq() < 0.01); return v.normalize(); };

/** پایهٔ بافر حلقوی نمونه‌ها: فقط بخش تازه به کارت گرافیک فرستاده می‌شود */
class Ring {
  geo = new THREE.InstancedBufferGeometry(); attrs: THREE.InstancedBufferAttribute[] = []; head = 0; count = 0; private full = new Set<THREE.BufferAttribute>(); mesh!: THREE.Mesh;
  constructor(readonly max: number, spec: [string, number][]) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, s] of spec) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); a.onUpload(() => { this.full.delete(a); });   // محدوده‌ها تا بارگذاری واقعی نگه داشته می‌شوند
      this.geo.setAttribute(n, a); this.attrs.push(a); } this.geo.instanceCount = 0;
  }
  next() { const i = this.head; this.head = (i + 1) % this.max; this.count++; this.geo.instanceCount = Math.min(this.max, Math.max(this.geo.instanceCount, i + 1)); return i; }
  flush() {
    if (!this.count) return; const n = Math.min(this.count, this.max), s = (this.head - n + this.max) % this.max;
    for (const a of this.attrs) { if (n >= this.max) this.full.add(a); if (this.full.has(a)) a.clearUpdateRanges(); else { if (s + n <= this.max) a.addUpdateRange(s * a.itemSize, n * a.itemSize); else { a.addUpdateRange(s * a.itemSize, (this.max - s) * a.itemSize); a.addUpdateRange(0, (s + n - this.max) * a.itemSize); } } a.needsUpdate = true; }
    this.count = 0;
  }
  shift(d: THREE.Vector3, names: string[]) { for (const n of names) { const a = this.geo.getAttribute(n) as THREE.InstancedBufferAttribute; for (let i = 0; i < this.max; i++) a.setXYZ(i, a.getX(i) - d.x, a.getY(i) - d.y, a.getZ(i) - d.z); this.full.add(a); a.clearUpdateRanges(); a.needsUpdate = true; } }
}
const base = (o: Partial<THREE.ShaderMaterialParameters>) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, ...o });      // آلفای صفر یعنی جمع‌شونده (آتش)، آلفای بالا یعنی پوشاننده (دود واقعی)
const FIRE = `vec3 fire(float a) { vec3 c = mix(vec3(1.6, 1.5, 1.3), vec3(1.5, 0.95, 0.25), smoothstep(0.0, 0.14, a)); c = mix(c, vec3(1.25, 0.38, 0.06), smoothstep(0.1, 0.38, a)); c = mix(c, vec3(0.6, 0.06, 0.02), smoothstep(0.35, 0.7, a)); return mix(c, vec3(0.05, 0.05, 0.06), smoothstep(0.65, 1.0, a)); }`;

/** ذرهٔ خطی: حرکت کاملاً در شیدر حساب می‌شود (سرعت اولیه، پسا، وزن، باد). مود ۰ آتش، ۱ رنگ ثابت، ۲ گردوخاک */
class Particles extends Ring {
  mat = base({ uniforms: { ...G, ...R, uWind: { value: WIND } },
    vertexShader: `attribute vec3 aP, aV, aC; attribute vec4 aT; attribute vec3 aS; uniform float uTime, uPx, uReal; uniform vec3 uWind; varying vec3 vC; varying float vA, vX, vS, vR; varying vec2 vU;
      vec3 at(float t) { float k = max(aT.z, 0.01); return aP + aV * (1.0 - exp(-k * t)) / k + vec3(0.0, -0.5 * aT.w * t * t, 0.0) + uWind * t * min(1.0, t * 0.3) * step(1.5, aS.z); }
      ${FIRE}
      void main() { float t = uTime - aT.x, a = t / aT.y; if (a < 0.0 || a >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 q0 = at(max(0.0, t - aS.y)), q1 = at(t); vec4 A = modelViewMatrix * vec4(q0, 1.0), B = modelViewMatrix * vec4(q1, 1.0); vec4 m = mix(A, B, position.y); vS = 0.0; vR = fract(aT.x * 7.13 + aP.x * 0.37 + aV.x); vU = vec2(position.x, position.y * 2.0 - 1.0);
        if (uReal > 0.5 && aS.z > 1.5) { vS = 1.0; float w = (0.6 + aS.x * 5.0) * (0.6 + 3.4 * sqrt(a)); B.xy += vU * w; gl_Position = projectionMatrix * B; vX = 0.0; vC = aC; vA = smoothstep(0.0, 0.06, a) * (1.0 - a) * (1.0 - a) * 0.75 * smoothstep(1.0, 12.0, -B.z); return; }
        vec3 d = B.xyz - A.xyz; vec3 s = normalize(cross(d + vec3(1e-4), m.xyz)); float w = max(aS.x * (aS.z > 1.5 ? 1.0 + a * 2.0 : 1.0 - a * 0.6), -m.z * 0.00075 * uPx); m.xyz += s * w * position.x;
        gl_Position = projectionMatrix * m; vX = position.x; vC = aS.z < 0.5 ? fire(a) * aC : aC; vA = (aS.z > 1.5 ? 0.5 : 1.0) * (1.0 - a) * (0.25 + 0.75 * position.y); }`,
    fragmentShader: `varying vec3 vC; varying float vA, vX, vS, vR; varying vec2 vU; uniform float uThermal, uReal; uniform sampler2D tA; uniform vec3 uSunC, uZen, uHorC; void main() { if (vS > 0.5) { float r = length(vU), n = texture2D(tA, vU * 0.13 + vR).r, al = smoothstep(0.1, 0.75, (1.0 - r) + (n - 0.5) * 1.3) * vA * smoothstep(1.0, 0.8, r); vec3 c = vC * (uSunC * (0.32 + 0.2 * vU.y) + uZen + uHorC * 0.5) * (0.6 + 0.6 * n); if (uThermal > 0.5) c = vec3(0.15); gl_FragColor = vec4(c * al, al); return; } float e = 1.0 - abs(vX); vec3 c = vC * vA * (0.35 + e) * (1.0 + uReal * 1.8); if (uThermal > 0.5) c = vec3(dot(c, vec3(0.5))); gl_FragColor = vec4(c, 0.0); }` });
  constructor(max: number) { super(max, [['aP', 3], ['aV', 3], ['aC', 3], ['aT', 4], ['aS', 3]]); this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; }
  /** len: طول رد بر حسب ثانیه */
  add(p: THREE.Vector3, v: THREE.Vector3, life: number, drag: number, grav: number, width: number, len: number, mode: number, r: number, g: number, b: number) {
    const i = this.next(), [P, V, C, T, S] = this.attrs; P.setXYZ(i, p.x, p.y, p.z); V.setXYZ(i, v.x, v.y, v.z); C.setXYZ(i, r, g, b); T.setXYZW(i, G.uTime.value, life, drag, grav); S.setXYZ(i, width, len, mode);
  }
}
/** دود نواری: هر تکه بین دو نمونهٔ مسیر؛ با زمان پهن می‌شود، با باد می‌رود و با خطوط مشی دیده می‌شود */
class Trails extends Ring {
  mat = base({ uniforms: { ...G, ...R, uWind: { value: WIND } },
    vertexShader: `attribute vec3 aA, aB, aC; attribute vec2 aT; attribute vec4 aS; uniform float uTime, uPx; uniform vec3 uWind; varying vec2 vQ, vL; varying float vA, vK, vLap; varying vec3 vC, vH;
      vec3 wob(vec3 p, float a) { return p + uWind * a * min(1.0, a * 0.4) + vec3(sin(p.y * 0.11 + p.z * 0.05 + a * 0.7), sin(p.x * 0.09 + a * 0.6), cos(p.x * 0.07 + p.y * 0.1 + a * 0.8)) * a * aS.y * 0.35; }
      void main() { float a0 = uTime - aT.x, a1 = uTime - aT.y; if (a0 > aS.z || a0 < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } a1 = max(a1, 0.0);
        vec4 A = modelViewMatrix * vec4(wob(aA, a0), 1.0), B = modelViewMatrix * vec4(wob(aB, a1), 1.0), m = mix(A, B, position.y); float age = mix(a0, a1, position.y);
        vec3 s = normalize(cross(B.xyz - A.xyz + vec3(1e-4), m.xyz)); float w = aS.x + aS.y * sqrt(age); w = max(w, -m.z * 0.0006 * uPx); m.xyz += s * w * position.x; gl_Position = projectionMatrix * m;
        vQ = vec2(position.x * 0.5 + 0.5, position.y); float k = age / aS.z; vK = k; vH = aC * step(1.0, aC.x); vL = vec2(age * 0.9, aT.x * 0.61); vA = (1.0 - k) * (1.0 - k) * (aS.w - 2.0 * step(1.5, aS.w)) * smoothstep(5.0, 26.0, -m.z); vLap = step(1.5, aS.w); vC = mix(aC, vec3(0.24, 0.3, 0.36), smoothstep(0.0, 0.22, k)); }`,
    fragmentShader: `uniform float uPx, uThermal, uReal; uniform sampler2D tA; uniform vec3 uSunC, uZen, uHorC; varying vec2 vQ, vL; varying float vA, vK, vLap; varying vec3 vC, vH; ${LINE_GLSL}
      void main() { if (uReal > 0.5) { float x = vQ.x * 2.0 - 1.0, n = texture2D(tA, vec2(vL.x * 0.35 + vL.y, x * 0.16 + vL.y)).r, al = smoothstep(0.0, 0.7, (1.0 - x * x) + (n - 0.55) * 1.6) * vA * 0.85 * mix(1.0, smoothstep(0.0, 0.33, vQ.y) * smoothstep(1.0, 0.67, vQ.y), vLap); float dk = step(1.1, vH.x) * step(vH.y, 0.5); vec3 c = mix(vec3(0.62), vec3(0.09), dk) * (uSunC * (0.3 + 0.1 * x) + uZen + uHorC * 0.5) * al + vH * 1.6 * exp(-vK * 45.0) * vA * pow(1.0 - x * x, 5.0); if (uThermal > 0.5) c = vec3(al * 0.25); gl_FragColor = vec4(c, al); return; } vec2 q = vec2(fract(vQ.x * 4.0), vQ.y), w = max(fwidth(vec2(vQ.x * 4.0, vQ.y)), vec2(1e-5)); vec2 l = edge(q, w, uPx); float soft = 1.0 - pow(abs(vQ.x * 2.0 - 1.0), 2.0);
        vec3 c = vC * vA * (max(l.x, l.y * 0.7) * 0.7 + soft * 0.16); if (uThermal > 0.5) c = vec3(dot(c, vec3(0.2))); gl_FragColor = vec4(c, 0.0); }` });
  constructor(max: number) { super(max, [['aA', 3], ['aB', 3], ['aC', 3], ['aT', 2], ['aS', 4]]); this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; }
  add(a: THREE.Vector3, b: THREE.Vector3, t0: number, t1: number, s: TrailStyle) { const i = this.next(), [A, B, C, T, S] = this.attrs; A.setXYZ(i, a.x, a.y, a.z); B.setXYZ(i, b.x, b.y, b.z); C.setXYZ(i, ...s.color); T.setXY(i, t0, t1); S.setXYZW(i, s.width, s.grow, s.life, s.alpha + (s.lap ? 2 : 0)); }
}
export interface TrailStyle { width: number; grow: number; life: number; alpha: number; color: P3; step: number; /** هم‌پوشانی تکه‌ها تا در پیچ درز نیفتد */ lap?: number }
export const TRAIL: Record<string, TrailStyle> = {
  missile: { width: 0.35, grow: 1.9, life: 9, alpha: 1, color: [1.5, 0.95, 0.55], step: 24 }, damage: { width: 0.7, grow: 3, life: 6, alpha: 0.8, color: [1.2, 0.35, 0.1], step: 12 },
  debris: { width: 0.4, grow: 2, life: 3.4, alpha: 0.85, color: [1.6, 0.6, 0.15], step: 7 }, flare: { width: 0.2, grow: 1.5, life: 2.6, alpha: 0.7, color: [1.6, 1.1, 0.5], step: 6 },
  vapor: { width: 0.07, grow: 0.22, life: 0.9, alpha: 0.75, color: [0.55, 0.75, 0.85], step: 9 }, contrail: { width: 0.4, grow: 1.1, life: 16, alpha: 0.4, color: [0.5, 0.6, 0.68], step: 60 },
};
/** نوشتن مسیر یک جسم در استخر دود */
export class Trail { private last = new THREE.Vector3(); private t = 0; private on = false; constructor(private fx: Effects, public style: TrailStyle) {}
  emit(p: THREE.Vector3, active = true) { const now = G.uTime.value; if (!active) { this.on = false; return; } if (!this.on) { this.on = true; this.last.copy(p); this.t = now; return; } if (p.distanceTo(this.last) < this.style.step) return; this.fx.trails.add(this.last, p, this.t, now, this.style); this.last.lerp(p, 1 - (this.style.lap ?? 0)); this.t = now - (now - this.t) * (this.style.lap ?? 0); }
  shift(d: THREE.Vector3) { this.last.sub(d); } }

/** نقطه‌های درخشان و رسام‌ها: هر فریم از نو پر می‌شوند */
class Beams {
  geo = new THREE.InstancedBufferGeometry(); a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute; c: THREE.InstancedBufferAttribute; n = 0; mesh: THREE.Mesh;
  constructor(readonly max: number) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); const mk = (n: string, s: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s).setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(n, a); return a; };
    this.a = mk('aA', 4); this.b = mk('aB', 4); this.c = mk('aC', 3);
    // aA.w پهنا، aB.w: صفر یعنی پرتو، یک یعنی نقطهٔ درخشان
    this.mesh = new THREE.Mesh(this.geo, base({ uniforms: G, vertexShader: `attribute vec4 aA, aB; attribute vec3 aC; uniform float uPx; varying vec2 vQ; varying vec3 vC; varying float vK;
      void main() { vQ = vec2(position.x, position.y); vC = aC; vK = aB.w; vec4 A = modelViewMatrix * vec4(aA.xyz, 1.0);
        if (aB.w > 0.5) { float w = max(aA.w, -A.z * 0.0035); A.xy += vec2(position.x, position.y * 2.0 - 1.0) * w; gl_Position = projectionMatrix * A; return; }
        vec4 B = modelViewMatrix * vec4(aB.xyz, 1.0), m = mix(A, B, position.y); vec3 s = normalize(cross(B.xyz - A.xyz + vec3(1e-4), m.xyz)); m.xyz += s * position.x * max(aA.w, -m.z * 0.0011 * uPx); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vK; uniform float uThermal, uReal; void main() { float k;
        if (vK > 0.5) { vec2 q = vec2(vQ.x, vQ.y * 2.0 - 1.0); float r = length(q); k = pow(max(0.0, 1.0 - r), 3.0) * 1.6 + max(0.0, 1.0 - r) * 0.55 * (1.0 - uReal * 0.85) * (smoothstep(0.035, 0.0, abs(q.x)) + smoothstep(0.035, 0.0, abs(q.y))); }
        else k = (1.0 - abs(vQ.x)) * vQ.y; vec3 c = vC * k * (1.0 + uReal * 1.6); if (uThermal > 0.5) c = vec3(dot(c, vec3(0.6))); gl_FragColor = vec4(c, 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  begin() { this.n = 0; }
  beam(p: THREE.Vector3, q: THREE.Vector3, w: number, r: number, g: number, b: number) { if (this.n >= this.max) return; const i = this.n++; this.a.setXYZW(i, p.x, p.y, p.z, w); this.b.setXYZW(i, q.x, q.y, q.z, 0); this.c.setXYZ(i, r, g, b); }
  glow(p: THREE.Vector3, w: number, r: number, g: number, b: number) { if (this.n >= this.max) return; const i = this.n++; this.a.setXYZW(i, p.x, p.y, p.z, w); this.b.setXYZW(i, p.x, p.y, p.z, 1); this.c.setXYZ(i, r, g, b); }
  end() { this.geo.instanceCount = this.n; for (const a of [this.a, this.b, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.n) * a.itemSize); a.needsUpdate = true; } }
}
const NOISE3 = `float hs(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
function fireballMaterial() {
  return base({ uniforms: { ...G, ...R, uAge: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: `attribute vec2 aQ; uniform float uAge, uSeed; varying vec2 vQ; varying float vN, vR; varying vec3 vV, vO; ${NOISE3}
      void main() { vec3 d = normalize(position); float n = ns(d * 2.1 + uSeed + vec3(0.0, -uAge * 1.8, 0.0)) * 0.65 + ns(d * 5.0 + uSeed * 1.7 - uAge * 1.2) * 0.35; vN = n;
        vec3 p = d * (0.62 + n * 0.85 * (0.5 + uAge)); p.y += uAge * uAge * 0.5; vec4 mv = modelViewMatrix * vec4(p, 1.0); vO = d; vQ = aQ; vV = mv.xyz; vR = abs(dot(normalize(normalMatrix * d), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uAge, uPx, uFog, uThermal, uReal, uSeed; uniform vec3 uSunC, uZen, uHorC; varying vec2 vQ; varying float vN, vR; varying vec3 vV, vO; ${LINE_GLSL} ${FIRE} ${NOISE3}
      void main() { if (uReal > 0.5) { vec3 q = vO * 3.4 + uSeed - vec3(0.0, uAge * 2.4, 0.0); float n = ns(q) * 0.5 + ns(q * 2.3) * 0.3 + ns(q * 5.1) * 0.2, a = clamp(uAge * 1.15 + (0.52 - n) * 1.1, 0.0, 1.0), al = smoothstep(0.22, 0.95, vR + (n - 0.5) * 0.9) * (1.0 - smoothstep(0.55, 1.0, uAge + (0.5 - n) * 0.4)); vec3 smk = vec3(0.07, 0.062, 0.055) * (uSunC * (0.4 + 0.4 * vO.y) + uZen + uHorC) * (0.5 + n), f = fire(a) * 2.3 * smoothstep(0.75, 0.25, a); vec3 c = (smk + f * (0.6 + 0.8 * n)) * al; if (uThermal > 0.5) c = vec3(al * (1.0 - uAge)); gl_FragColor = vec4(c, al * mix(0.75, 1.0, a)); return; } vec2 l = edge(vQ, max(fwidth(vQ), vec2(1e-5)), uPx * 1.1); float line = max(l.x, l.y), a = clamp(uAge + (0.5 - vN) * 0.5, 0.0, 1.0); float hole = smoothstep(0.25, 1.0, uAge + (0.55 - vN)); vec3 c = fire(a);
        c *= (line * 0.85 + vR * vR * 0.55 * (1.0 - smoothstep(0.0, 0.45, uAge))) * (1.0 - hole) * (1.0 - smoothstep(0.75, 1.0, uAge)); c *= exp(-uFog * length(vV) * 0.5); if (uThermal > 0.5) c = vec3(dot(c, vec3(0.5))); gl_FragColor = vec4(c, 0.0); }` });
}
/** جایی که تا مدتی می‌سوزد و ستون دودش از دور دیده می‌شود */
interface Fire { p: THREE.Vector3; age: number; life: number; s: number; acc: number }
interface Ball { mesh: THREE.Mesh; t: number; life: number; r: number; vel: THREE.Vector3; seed: number }
interface Shock { mesh: THREE.Mesh; mat: WireMat; t: number; life: number; r: number; gain: number }
interface Debris { mesh: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; age: number; life: number; trail: Trail | null; rest: boolean }

export class Effects {
  group = new THREE.Group(); particles: Particles; trails: Trails; beams = new Beams(900); shake = 0; private balls: Ball[] = []; private rings: Shock[] = []; private spheres: Shock[] = []; private debris: Debris[] = []; private craters: THREE.Mesh[] = []; private ci = 0; private li = 0; private fires: Fire[] = []; private wi = 0; private k: number;
  private craterMat = base({ uniforms: { ...G, ...R }, vertexShader: `attribute vec2 aQ; attribute vec2 aBorn; uniform float uTime; varying vec2 vQ, vP; varying float vT; varying vec3 vV; void main() { vP = position.xz; vQ = aQ; vT = uTime - aBorn.x; vec4 m = modelViewMatrix * vec4(position, 1.0); vV = m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uPx, uFog, uReal; uniform sampler2D tA; uniform vec3 uSunC, uZen; varying vec2 vQ, vP; varying float vT; varying vec3 vV; ${LINE_GLSL} void main() { if (uReal > 0.5) { vec4 n = texture2D(tA, vP * 0.045); float r = length(vP) / 11.0, al = smoothstep(1.0, 0.35, r + (n.r - 0.5) * 0.9) * 0.93; vec3 c = vec3(0.045, 0.035, 0.028) * (0.5 + n.r) * (uSunC + uZen) + vec3(3.0, 0.7, 0.1) * smoothstep(0.62, 0.8, n.g) * exp(-vT * 0.2) * smoothstep(0.8, 0.2, r); gl_FragColor = vec4(c * al, al); return; } vec2 l = edge(vQ, max(fwidth(vQ), vec2(1e-5)), uPx); vec3 c = mix(vec3(0.35, 0.2, 0.12), vec3(1.4, 0.5, 0.1), exp(-vT * 0.16)); gl_FragColor = vec4(c * (max(l.x, l.y) * 0.6 + 0.05) * exp(-uFog * length(vV)), 0.0); }`, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  private shardGeo = [quadGeometry([[[-0.6, 0, -0.4], [0.5, 0.05, -0.5], [0.7, 0, 0.4], [-0.4, 0.1, 0.5]]] as Quad[]), quadGeometry(patch([-0.9, 0, -0.3], [0.9, 0.1, -0.4], [0.7, 0, 0.4], [-0.8, 0.15, 0.3], 3, 2))];
  constructor(q: Quality, private hf: Heightfield) {
    this.k = clamp(q.particles / 20000, 0.3, 1.8); this.particles = new Particles(q.particles); this.trails = new Trails(q.trails); this.group.add(this.particles.mesh, this.trails.mesh, this.beams.mesh);
    const bg = quadGeometry(cubeSphere(1, q.fireball)), rg = quadGeometry(tube([0, 0, 0], [0, 0.0001, 0], 0.86, 1, 64, 3)), sg = quadGeometry(cubeSphere(1, Math.max(6, q.fireball - 2)));
    for (let i = 0; i < 28; i++) { const mesh = new THREE.Mesh(bg, fireballMaterial()); mesh.visible = false; mesh.renderOrder = 7; this.group.add(mesh); this.balls.push({ mesh, t: 1, life: 1, r: 1, vel: new THREE.Vector3(), seed: i * 7.3 }); }
    const mk = (g: THREE.BufferGeometry): Shock => { const mat = ghostMaterial('#fff', 1), mesh = new THREE.Mesh(g, mat); mesh.visible = false; mesh.renderOrder = 6; this.group.add(mesh); return { mesh, mat, t: 1, life: 1, r: 1, gain: 1 }; };
    for (let i = 0; i < 10; i++) { this.rings.push(mk(rg)); this.spheres.push(mk(sg)); }
  }
  private light(p: THREE.Vector3, power: number) { const l = G.uLights.value[this.li = (this.li + 1) % 6]; l.set(p.x, p.y, p.z, power); }
  private ball(p: THREE.Vector3, r: number, life: number, vel: THREE.Vector3) { const b = this.balls.reduce((a, c) => c.t / c.life > a.t / a.life ? c : a); b.t = 0; b.life = life; b.r = r; b.vel.copy(vel); b.mesh.position.copy(p); b.mesh.quaternion.setFromAxisAngle(dirIn(tmp), Math.random() * 6); b.mesh.visible = true; (b.mesh.material as THREE.ShaderMaterial).uniforms.uSeed.value = Math.random() * 40; }
  private shock(list: Shock[], p: THREE.Vector3, r: number, life: number, color: string, gain: number, q?: THREE.Quaternion) { const s = list.reduce((a, c) => c.t / c.life > a.t / a.life ? c : a); s.t = 0; s.life = life; s.r = r; s.gain = gain; s.mat.uniforms.uColor.value.set(color); s.mesh.position.copy(p); if (q) s.mesh.quaternion.copy(q); else s.mesh.quaternion.identity(); s.mesh.visible = true; }

  /** p در مختصات رندر (نسبت به مبدأ شناور) */
  explosion(kind: string, p: THREE.Vector3, vel: THREE.Vector3, camDist: number, origin: THREE.Vector3) {
    const P = this.particles, n = (x: number) => Math.round(Math.min(x, 700) * this.k), S = { air: 1, plane: 1.7, ground: 1.5, crash: 1.9, big: 3.2, heavy: 5, fizzle: 0.25 }[kind] ?? 1, ground = kind === 'ground' || kind === 'crash' || kind === 'big' || kind === 'heavy';
    if (kind !== 'fizzle') this.shake = Math.max(this.shake, clamp(1.2 * S * 260 / (camDist + 160), 0, 1.6));
    this.light(p, 1.5 * S); if (kind === 'fizzle') { for (let i = 0; i < n(20); i++) P.add(p, dirIn(tmp).multiplyScalar(30).add(vel), 0.6, 2, 0, 0.08, 0.05, 0, 0.7, 0.7, 0.7); return; }
    // گلوله‌های آتش پشت سر هم، نه یکجا
    this.ball(p, 7 * S, 0.9 + S * 0.25, vel); for (let i = 0; i < 2 + S * 1.6; i++) { tmp2.copy(p).add(dirIn(tmp).multiplyScalar(6.5 * S)); if (ground) tmp2.y = p.y + Math.abs(tmp2.y - p.y) * 1.3; this.ball(tmp2, (3 + Math.random() * 4) * S, 0.7 + Math.random() * 0.8 + S * 0.2, tmp.multiplyScalar(9 * S).add(vel)); }
    this.shock(this.spheres, p, 26 * S, 0.42, '#ffd9a0', 0.8);
    q0.setFromUnitVectors(UP, ground ? UP : dirIn(tmp)); this.shock(this.rings, tmp2.copy(p).setY(p.y + (ground ? 3 : 0)), 60 * S, 0.9, '#ff9a4a', 1, q0);
    for (let i = 0; i < n(210 * S); i++) { const s = (30 + Math.random() ** 2 * 170) * Math.sqrt(S); dirIn(tmp); if (ground) tmp.y = Math.abs(tmp.y) * 1.2; P.add(p, tmp.multiplyScalar(s).add(vel), 0.5 + Math.random() * 1.5, 1.6 + Math.random(), 14, 0.05 + Math.random() * 0.13, 0.05 + Math.random() * 0.07, 0, 1, 1, 1); }
    for (let i = 0; i < n(26 * S); i++) { dirIn(tmp).multiplyScalar(60 + Math.random() * 110); P.add(p, tmp.add(vel), 1.6 + Math.random() * 1.6, 0.35, 22, 0.12, 0.13, 0, 1.3, 1.2, 1); }                 // جرقه‌های بلند
    for (let i = 0; i < n(70 * S); i++) { dirIn(tmp).multiplyScalar(14 + Math.random() * 34).add(vel); P.add(p, tmp, 2 + Math.random() * 3, 1.4, -1.6, 0.25, 0.3, 2, 0.12, 0.13, 0.15); }                                                                                                     // دود خطی
    if (ground) {
      for (let i = 0; i < n(150 * S); i++) { const a = Math.random() * 6.283, s = 18 + Math.random() * 75; tmp.set(Math.cos(a) * s * 0.55, 20 + Math.random() * 85 * Math.sqrt(S), Math.sin(a) * s * 0.55); P.add(p, tmp, 1.6 + Math.random() * 2.6, 1.1, 19, 0.12, 0.12, 2, 0.5, 0.33, 0.17); }                    // ستون گردوخاک
      for (let i = 0; i < n(90 * S); i++) { const a = Math.random() * 6.283, s = 60 + Math.random() * 90; tmp.set(Math.cos(a) * s, 4 + Math.random() * 9, Math.sin(a) * s); P.add(tmp2.copy(p).setY(p.y + 1.5), tmp, 1 + Math.random(), 1.9, 4, 0.13, 0.1, 2, 0.42, 0.3, 0.18); }
      G.uWaves.value[this.wi = (this.wi + 1) % 4].set(p.x, p.z, 5 * S, 0); if (this.hf.height(p.x + origin.x, p.z + origin.z) > 1) this.crater(p, 6.5 * S, origin);
    }
    if (ground) { if (this.fires.length > 9) this.fires.shift(); this.fires.push({ p: p.clone(), age: 0, life: 14 + 14 * S, s: Math.min(S, 3.6), acc: 0 }); }
    if (kind !== 'ground') this.shards(p, vel, n(18 * S), 55);
  }
  private crater(p: THREE.Vector3, r: number, origin: THREE.Vector3) {
    const seg = 22, prof = [[0.05, -0.02], [0.35, 0.0], [0.7, 0.05], [0.95, 0.16], [1.1, 0.19], [1.35, 0.07], [1.75, 0.03]], out: Quad[] = [], j = Array.from({ length: seg }, () => 0.85 + Math.random() * 0.3);
    const P = (i: number, k: number): P3 => { const a = i / seg * 6.28318, d = r * prof[k][0] * (k > 2 ? j[i % seg] : 1), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; return [x - p.x, this.hf.ground(x + origin.x, z + origin.z) - origin.y - p.y + r * prof[k][1] + 0.5, z - p.z]; };
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) out.push([P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)]);
    const g = quadGeometry(out), born = new Float32Array(g.getAttribute('position').count * 2); for (let i = 0; i < born.length; i += 2) born[i] = G.uTime.value; g.setAttribute('aBorn', new THREE.BufferAttribute(born, 2));
    let m = this.craters[this.ci % 24]; if (m) m.geometry.dispose(); else { m = new THREE.Mesh(g, this.craterMat); this.craters.push(m); this.group.add(m); } m.geometry = g; m.position.copy(p); this.ci++;
  }
  shards(p: THREE.Vector3, vel: THREE.Vector3, n: number, speed: number, mat?: THREE.Material) { for (let i = 0; i < n; i++) this.addDebris(new THREE.Mesh(this.shardGeo[i % 2], mat ?? this.shardMat), p, tmp.copy(dirIn(tmp2)).multiplyScalar(speed * (0.3 + Math.random())).add(vel), 0.6 + Math.random() * 1.2, 2.5 + Math.random() * 2.5, false); }
  shardMat: THREE.Material = LOOK.real ? realMaterial('metal', '#3a3c3f') : ghostMaterial('#ffb27a', 2);
  addDebris(mesh: THREE.Mesh, p: THREE.Vector3, vel: THREE.Vector3, scale: number, life: number, smoke: boolean) {
    if (this.debris.length > 170) { const d = this.debris.shift()!; d.mesh.removeFromParent(); }
    mesh.position.copy(p); mesh.scale.setScalar(scale); this.group.add(mesh); this.debris.push({ mesh, vel: vel.clone(), spin: new THREE.Vector3(rnd(5), rnd(5), rnd(6)), age: 0, life, trail: smoke ? new Trail(this, TRAIL.debris) : null, rest: false });
  }
  hit(p: THREE.Vector3, vel: THREE.Vector3) { for (let i = 0; i < Math.round(16 * this.k); i++) this.particles.add(p, dirIn(tmp).multiplyScalar(20 + Math.random() * 60).add(vel), 0.2 + Math.random() * 0.45, 2, 12, 0.05, 0.04, 0, 1, 1, 1); this.light(p, 0.25); }
  dust(p: THREE.Vector3, water: boolean) { const c: P3 = water ? [0.25, 0.5, 0.8] : [0.5, 0.38, 0.22]; for (let i = 0; i < Math.round(9 * this.k); i++) { tmp.set(rnd(9), 14 + Math.random() * 26, rnd(9)); this.particles.add(p, tmp, 0.7 + Math.random() * 0.7, 1.2, 26, 0.09, 0.09, 2, ...c); } }
  sparkTrail(p: THREE.Vector3, vel: THREE.Vector3, n: number, r = 0.5) { for (let i = 0; i < n; i++) this.particles.add(p, dirIn(tmp).multiplyScalar(6).add(vel), 0.25 + Math.random() * 0.5, 1, 6, 0.05 * r * 2, 0.05, 0, 1, 1, 1); }

  update(dt: number, origin: THREE.Vector3) {
    this.shake *= Math.exp(-dt * 2.6);
    for (const l of G.uLights.value) l.w *= Math.exp(-dt * 3.6); for (const w of G.uWaves.value) if (w.w >= 0) { w.w += dt; if (w.w > 2.5) w.w = -1; }
    this.fires = this.fires.filter(f => {
      if ((f.age += dt) > f.life) return false; const k = 1 - f.age / f.life; f.acc += dt * 26 * k * Math.min(1.5, f.s) * this.k; while (f.acc > 1) { f.acc--; tmp2.copy(f.p).add(tmp.set(rnd(2.6), 0.5, rnd(2.6)).multiplyScalar(f.s));
        this.particles.add(tmp2, tmp.set(rnd(3), 9 + Math.random() * 12, rnd(3)), 5 + Math.random() * 5, 0.35, -0.5, 0.5 * f.s, 0.55, 2, 0.2, 0.19, 0.2); if (Math.random() < 0.6) this.particles.add(tmp2, tmp.set(rnd(3), 7 + Math.random() * 13 * f.s, rnd(3)), 0.5 + Math.random() * 0.7, 0.8, -3, 0.22 * f.s, 0.16, 0, 1, 1, 1); } return true;
    });
    for (const b of this.balls) { if (!b.mesh.visible) continue; b.t += dt; const a = b.t / b.life; if (a >= 1) { b.mesh.visible = false; continue; } b.vel.multiplyScalar(Math.exp(-dt * 1.8)); b.mesh.position.addScaledVector(b.vel, dt); b.mesh.scale.setScalar(b.r * (0.25 + 1.1 * (1 - (1 - a) ** 3.2))); (b.mesh.material as THREE.ShaderMaterial).uniforms.uAge.value = a; }
    for (const l of [this.rings, this.spheres]) for (const s of l) { if (!s.mesh.visible) continue; s.t += dt; const a = s.t / s.life; if (a >= 1) { s.mesh.visible = false; continue; } s.mesh.scale.setScalar(s.r * (1 - (1 - a) ** 2.4) + 0.5); s.mat.uniforms.uGain.value = s.gain * (1 - a) ** 1.5; }
    this.debris = this.debris.filter(d => {
      if ((d.age += dt) > d.life) { d.mesh.removeFromParent(); return false; } if (d.rest) return true;
      d.vel.y -= 9.8 * dt; d.vel.multiplyScalar(Math.exp(-dt * 0.35)); d.mesh.position.addScaledVector(d.vel, dt); d.mesh.rotateX(d.spin.x * dt); d.mesh.rotateY(d.spin.y * dt); d.mesh.rotateZ(d.spin.z * dt);
      const g = this.hf.ground(d.mesh.position.x + origin.x, d.mesh.position.z + origin.z) - origin.y; if (d.mesh.position.y < g + 0.6) { d.mesh.position.y = g + 0.6; d.rest = true; d.life = Math.min(d.life, d.age + 9); if (d.trail) this.dust(d.mesh.position, g + origin.y <= 0); return true; }
      d.trail?.emit(d.mesh.position); if (d.trail && Math.random() < dt * 40) this.sparkTrail(d.mesh.position, d.vel, 1); return true;
    });
    this.particles.flush(); this.trails.flush();
  }
  /** جابه‌جایی مبدأ شناور */
  shift(d: THREE.Vector3) { this.particles.shift(d, ['aP']); this.trails.shift(d, ['aA', 'aB']); for (const b of this.balls) b.mesh.position.sub(d); for (const f of this.fires) f.p.sub(d); for (const s of [...this.rings, ...this.spheres]) s.mesh.position.sub(d); for (const e of this.debris) { e.mesh.position.sub(d); e.trail?.shift(d); } for (const c of this.craters) c.position.sub(d); for (const l of G.uLights.value) { l.x -= d.x; l.y -= d.y; l.z -= d.z; } for (const w of G.uWaves.value) { w.x -= d.x; w.y -= d.z; } }
  dispose() { this.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); this.group.removeFromParent(); }
}
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), q0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export { WIND };
