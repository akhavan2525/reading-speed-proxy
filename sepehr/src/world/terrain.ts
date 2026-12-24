import * as THREE from 'three';
import { G, LINE_GLSL } from '../render/wire';
import { LOOK, TERRAIN_REAL, lights } from '../render/real';
import type { TerrainParams } from './heightfield';
import type { MOODS } from '../data/palette';

const ROOT = 25600, MIN = 1600;
interface Chunk { key: string; x: number; z: number; size: number; mesh: THREE.Mesh | null; used: number; asked: boolean; lo: number; hi: number }

/** زمین تکه‌تکه با درخت چهارتایی. نزدیک: خانه‌های ریز؛ دور: درشت. تا بچه‌ها آماده نشوند، والد می‌ماند و سوراخ دیده نمی‌شود. */
export class Terrain {
  group = new THREE.Group(); material: THREE.ShaderMaterial; private chunks = new Map<string, Chunk>(); private workers: Worker[] = []; private busy = 0; private queue: Chunk[] = []; private frame = 0; private index: THREE.BufferAttribute; private visible: Chunk[] = [];
  constructor(P: TerrainParams, private n: number, private split: number, private view: number, trees: number) {
    this.index = Terrain.makeIndex(n);
    for (let i = 0; i < 3; i++) { const w = new Worker('terrain.worker.js'); w.postMessage({ init: P }); w.onmessage = e => this.receive(e.data); this.workers.push(w); }
    this.material = new THREE.ShaderMaterial({
      uniforms: { ...(LOOK.real ? lights() : G), uLand: { value: new THREE.Color() }, uDesert: { value: new THREE.Color() }, uPeak: { value: new THREE.Color() }, uSea: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uS0: { value: 25 }, uD0: { value: 420 }, uGain: { value: 1 }, uBoost: { value: 0 }, uTreeR: { value: trees }, uForest: { value: P.biome === 'forest' ? 1 : 0 }, uTown: { value: new THREE.Vector4(P.town?.x ?? 0, P.town?.z ?? 0, P.town?.r ?? 0, P.town?.rot ?? 0) }, uBlk: { value: new THREE.Vector2(P.town?.block ?? 80, (P.town?.count ?? 0) > 300 ? 1 : 0) } },
      side: LOOK.real ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: `
        ${LOOK.real ? 'uniform vec3 uOrigin;' : 'const vec3 uOrigin = vec3(0.0);'} attribute vec4 aB; uniform float uTime; uniform vec4 uWaves[4]; varying vec2 vP; varying vec3 vN, vW, vV; varying float vH, vB; varying vec4 vK;
        void main() {
          vec3 p = position; vP = p.xz; vH = p.y; vB = aB.x; vK = aB; vN = normal; vec4 w = modelMatrix * vec4(p, 1.0);
          for (int i = 0; i < 4; i++) { vec4 s = uWaves[i]; if (s.w >= 0.0 && s.w < 2.5) { float d = distance(w.xz, s.xy), r = s.w * 330.0; w.y += s.z * sin((d - r) * 0.045) * exp(-pow((d - r) / 75.0, 2.0)) * exp(-s.w * 1.5); } }   // موجی که مش زمین را بالا و پایین می‌برد
          if (p.y <= 0.0 && aB.x > -1.0) { vec2 q = ${LOOK.real ? 'w.xz + uOrigin.xz' : 'p.xz'}; w.y += 1.6 * sin(q.x * 0.021 + uTime * 0.9) + 1.3 * sin(q.y * 0.027 - uTime * 1.1); }
          vW = w.xyz; vec4 mv = viewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: LOOK.real ? TERRAIN_REAL : `
        uniform vec3 uLand, uDesert, uPeak, uSea, uSun, uFogCol; uniform float uFog, uTime, uThermal, uPx, uS0, uD0, uGain, uBoost; uniform vec4 uLights[6];
        varying vec2 vP; varying vec3 vN, vW, vV; varying float vH, vB; varying vec4 vK; ${LINE_GLSL}
        float grid(vec2 p, vec2 dp, float s) { vec2 w = max(dp / s, vec2(1e-5)); vec2 l = edge(fract(p / s), w, uPx); return max(l.x, l.y); }
        void main() {
          float D = length(vV), lv = log2(max(D / uD0, 0.25)), L = floor(lv), f = lv - L, s = uS0 * exp2(L); vec2 p = vP; bool sea = vH < 0.05 || abs(vK.y) < 1.0;
          vec2 dp = fwidth(vP);
          if (sea) p += vec2(sin(vP.y * 0.031 + uTime * 0.7), sin(vP.x * 0.027 - uTime * 0.6)) * 5.0;
          float line = max(grid(p, dp, s) * (1.0 - smoothstep(0.45, 1.0, f)), grid(p, dp, s * 2.0));      // خطوط ریز با فاصله آرام محو می‌شوند
          line = max(line, grid(p, dp, s * 8.0) * 0.55); if (vB < -1.0) line = 0.0;
          vec3 n = normalize(vN); float sun = max(0.0, dot(n, uSun)), steep = 1.0 - n.y;
          vec3 c = mix(uLand, uDesert, smoothstep(0.35, 0.75, vB)); c = mix(c, uPeak, smoothstep(780.0, 1650.0, vH) * 0.85);
          c = mix(c, uLand * vec3(0.55, 1.25, 0.6), clamp(vK.w, 0.0, 1.0) * 0.6); if (abs(vK.z) < 5.0 + fwidth(vK.z)) { c = uDesert * 1.5 + 0.1; line = max(line, 0.75); }
          float lum = 0.42 + 0.5 * sun + 0.5 * steep;
          if (sea) { float cr = sin(vP.x * 0.021 + uTime * 0.9) + sin(vP.y * 0.027 - uTime * 1.1); c = uSea * (0.8 + 0.35 * max(0.0, cr)); lum = 0.75; }
          vec3 col = c * (line * lum * 0.62 + 0.012 + 0.03 * sun) * uGain * (1.0 + uBoost);
          float thermal = 0.08 + 0.1 * sun + 0.1 * line + (sea ? -0.06 : 0.0);
          for (int i = 0; i < 6; i++) { float d = distance(vW, uLights[i].xyz); float k = uLights[i].w / (1.0 + d * d * 0.00006); col += vec3(1.0, 0.48, 0.16) * k * (line * 0.55 + 0.025) * max(0.0, 0.4 + 0.6 * n.y); }
          float fog = exp(-uFog * D - pow(uFog * D * 0.72, 2.0)); col = mix(uFogCol, col, fog);
          if (uThermal > 0.5) col = vec3(max(0.0, thermal)) * mix(0.5, 1.0, fog);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.material.uniforms.uS0.value = n >= 128 ? 12.5 : n >= 64 ? 25 : 50; this.material.uniforms.uD0.value = n >= 128 ? 480 : n >= 64 ? 760 : 1100;
  }
  setMood(m: (typeof MOODS)[keyof typeof MOODS], sun: THREE.Vector3) { const u = this.material.uniforms; u.uLand.value.set(m.land); u.uDesert.value.set(m.desert); u.uPeak.value.set(m.peak); u.uSea.value.set(m.sea); u.uGain.value = m.gain; u.uSun.value.copy(sun); }
  private static makeIndex(n: number) {
    const w = n + 1, a: number[] = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * w + i; a.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
    const B = w * w, src = (e: number, i: number) => e === 0 ? i : e === 1 ? (w - 1) * w + i : e === 2 ? i * w : i * w + w - 1;
    for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) { const p = src(e, i), q = src(e, i + 1), r = B + e * w + i, t = r + 1; if (e === 0 || e === 3) a.push(p, q, r, q, t, r); else a.push(p, r, q, q, r, t); }
    return new THREE.BufferAttribute(new Uint32Array(a), 1);
  }
  private get(x: number, z: number, size: number): Chunk {
    const key = size + ':' + x + ':' + z; let c = this.chunks.get(key);
    if (!c) { c = { key, x, z, size, mesh: null, used: 0, asked: false, lo: 0, hi: 2000 }; this.chunks.set(key, c); } c.used = this.frame;
    if (!c.mesh && !c.asked) { c.asked = true; this.queue.push(c); } return c;
  }
  private receive(d: any) {
    this.busy--; const c = this.chunks.get(d.id); if (!c) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(d.ar, 4)); g.setIndex(this.index);
    c.lo = d.lo; c.hi = d.hi; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.size / 2, (d.lo + d.hi) / 2, c.size / 2), Math.hypot(c.size * 0.7072, (d.hi - d.lo) / 2 + 20));
    c.mesh = new THREE.Mesh(g, this.material); c.mesh.visible = false; c.mesh.renderOrder = -5; this.group.add(c.mesh);
  }
  private near(c: { x: number; z: number; size: number }, p: THREE.Vector3) { return Math.hypot(Math.max(c.x - p.x, 0, p.x - c.x - c.size), Math.max(c.z - p.z, 0, p.z - c.z - c.size), Math.max(0, p.y - 2200)); }
  private visit(c: Chunk, p: THREE.Vector3) {
    if (this.near(c, p) > this.view) return;
    if (c.size > MIN && this.near(c, p) < c.size * this.split * 0.62) {
      const h = c.size / 2, k = [this.get(c.x, c.z, h), this.get(c.x + h, c.z, h), this.get(c.x, c.z + h, h), this.get(c.x + h, c.z + h, h)];
      if (k.every(e => e.mesh) || !c.mesh) { k.forEach(e => this.visit(e, p)); return; }
    }
    if (c.mesh) this.visible.push(c);
  }
  /** p موقعیت دوربین در جهان؛ origin مبدأ شناور */
  update(p: THREE.Vector3, origin: THREE.Vector3) {
    this.frame++; for (const c of this.visible) c.mesh!.visible = false; this.visible = [];
    const r = Math.ceil(this.view / ROOT), cx = Math.floor(p.x / ROOT), cz = Math.floor(p.z / ROOT);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const n = { x: (cx + i) * ROOT, z: (cz + j) * ROOT, size: ROOT }; if (this.near(n, p) < this.view) this.visit(this.get(n.x, n.z, ROOT), p); }
    for (const c of this.visible) { c.mesh!.visible = true; c.mesh!.position.set(c.x - origin.x, -origin.y, c.z - origin.z); }
    this.queue.sort((a, b) => b.size - a.size || this.near(a, p) - this.near(b, p));
    while (this.queue.length && this.busy < 9) { const c = this.queue.shift()!; this.workers[this.busy++ % 3].postMessage({ id: c.key, x: c.x, z: c.z, size: c.size, n: this.n }); }
    if (this.frame % 120 === 0) for (const [k, c] of this.chunks) if (this.frame - c.used > 600 && c.mesh) { this.group.remove(c.mesh); c.mesh.geometry.setIndex(null); c.mesh.geometry.dispose(); this.chunks.delete(k); }
  }
  get pending() { return this.queue.length + this.busy; }
  dispose() { this.workers.forEach(w => w.terminate()); for (const c of this.chunks.values()) c.mesh?.geometry.dispose(); this.material.dispose(); this.group.removeFromParent(); }
}
