import * as THREE from 'three';
import { G, ghostMaterial } from '../render/wire';
import { MOODS } from '../data/palette';
import { DEG } from '../core/math';
import { LOOK, cloudMaterial, setAir, skyMaterial } from '../render/real';
import { createRng } from '../core/rng';
import { cubeSphere, quadGeometry } from '../models/kit';

/** آسمان تیره با نوار افق، ستاره، خورشید یا ماه وایرفریم و ابرهای مشی */
export class Sky {
  private real = LOOK.real; private puffs: { p: THREE.Vector3; s: number; d: number[]; k: number }[] = []; private pg: THREE.InstancedBufferGeometry | null = null; private pm: THREE.ShaderMaterial | null = null; private sortT = 0;
  group = new THREE.Group(); sun = new THREE.Vector3(); private dome: THREE.Mesh; private mat: THREE.ShaderMaterial; private clouds: THREE.InstancedMesh; private cp: THREE.Vector4[] = []; private cm: ReturnType<typeof ghostMaterial>;
  constructor(count: number, seed: number) {
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { uFogCol: G.uFogCol, uThermal: G.uThermal, uPx: G.uPx, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunSize: { value: 1 }, uStars: { value: 1 } },
      vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 uFogCol, uHor, uGlow, uSunCol, uSunDir; uniform float uSunSize, uStars, uThermal, uPx; varying vec3 vD;
        float h3(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
        void main() { vec3 d = normalize(vD); float e = d.y;
          vec3 col = mix(uFogCol, vec3(0.0006, 0.0012, 0.0018), smoothstep(-0.02, 0.42, e)); col += uHor * exp(-abs(e - 0.015) * 13.0) * 0.55;
          float sd = max(0.0, dot(d, uSunDir)); col += uGlow * (pow(sd, 6.0) * 0.35 + pow(sd, 60.0) * 0.5) * smoothstep(-0.15, 0.05, e);
          vec3 q = d * 210.0, c = floor(q); float r = h3(c); if (r > 0.9965) { vec3 o = fract(q) - 0.5; float m = fract(r * 9173.0); col += vec3(0.75, 0.9, 1.0) * smoothstep(0.3, 0.0, length(o)) * (0.12 + 0.9 * m * m * m) * uStars * smoothstep(0.02, 0.25, e); }
          float ang = acos(clamp(dot(d, uSunDir), -1.0, 1.0)) / (0.022 * uSunSize), fw = fwidth(ang) * uPx;                    // قرص با مدار و نصف‌النهار
          if (ang < 1.03 && e > -0.03) { vec3 up = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), vv = cross(up, uSunDir); vec2 u = vec2(dot(d, up), dot(d, vv)) / (0.022 * uSunSize); float z = sqrt(max(0.0, 1.0 - dot(u, u)));
            vec2 g = vec2(atan(u.x, z), asin(clamp(u.y, -1.0, 1.0))) * 3.8197, w = max(fwidth(g) * uPx, vec2(1e-4)); vec2 l = 1.0 - smoothstep(vec2(0.0), w, abs(fract(g + 0.5) - 0.5)); float line = max(max(l.x, l.y), 1.0 - smoothstep(0.0, fw * 1.6, abs(ang - 1.0)));
            col = mix(col, uSunCol * (0.06 + line * 0.75), step(ang, 1.0 + fw)); }
          if (uThermal > 0.5) col = vec3(0.004);
          gl_FragColor = vec4(col, 1.0); }` });
    if (this.real) this.buildReal(count, seed); this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.real ? this.dm! : this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = this.real ? 1 : -10; this.group.add(this.dome);
    const r = createRng(seed), puffs = count * 5; this.cm = ghostMaterial('#35556b', 0.3); this.clouds = new THREE.InstancedMesh(quadGeometry(cubeSphere(1, 6)), this.cm, puffs); this.clouds.frustumCulled = false;
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < count; i++) { const a = r() * 6.28, d = 2500 + Math.sqrt(r()) * 24000, cx = Math.cos(a) * d, cz = Math.sin(a) * d, y = 2700 + r() * 1700, S = r.range(260, 620); for (let j = 0; j < 5; j++) { s.set(S * r.range(0.6, 1.2), S * r.range(0.16, 0.3), S * r.range(0.5, 1)); p.set(cx + r.range(-1, 1) * S * 1.3, y + r.range(-0.1, 0.16) * S, cz + r.range(-1, 1) * S); m.compose(p, qn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 3), s); this.clouds.setMatrixAt(i * 5 + j, m); this.cp.push(new THREE.Vector4(p.x, p.y, p.z, s.x)); } }
    if (!this.real) this.group.add(this.clouds);
  }
  private dm: THREE.ShaderMaterial | null = null;
  private buildReal(count: number, seed: number) {
    this.dm = skyMaterial(); this.pm = cloudMaterial(); const r = createRng(seed + 1);
    for (let i = 0; i < count; i++) { const a = r() * 6.28, d = 3000 + Math.sqrt(r()) * 26000, cx = Math.cos(a) * d, cz = Math.sin(a) * d, y = 2900 + r() * 1300, S = r.range(420, 1050); for (let j = 0; j < 9; j++) { const t = r.range(-1, 1), top = j < 5 ? 0 : 1; this.puffs.push({ p: new THREE.Vector3(cx + t * S * 1.5, y + top * S * r.range(0.12, 0.34) * (1 - Math.abs(t)), cz + r.range(-0.8, 0.8) * S), s: S * r.range(0.5, 0.85) * (1 - top * 0.25), d: [r(), r(), top ? 0.35 : -0.25, r.range(0.42, 0.62)], k: 0 }); } }
    const g = this.pg = new THREE.InstancedBufferGeometry(), n = this.puffs.length; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k of ['aC', 'aD']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, this.pm); m.frustumCulled = false; m.renderOrder = 2; this.group.add(m); this.pmesh = m;
  }
  private pmesh: THREE.Mesh | null = null;
  /** از دور به نزدیک، تا ابرها درست روی هم بیفتند */
  private sort(cam: THREE.Vector3) { const C = this.pg!.getAttribute('aC') as THREE.InstancedBufferAttribute, D = this.pg!.getAttribute('aD') as THREE.InstancedBufferAttribute; for (const p of this.puffs) p.k = p.p.distanceToSquared(cam); this.puffs.sort((a, b) => b.k - a.k); this.puffs.forEach((p, i) => { C.setXYZW(i, p.p.x, p.p.y, p.p.z, p.s); D.setXYZW(i, p.d[0], p.d[1], p.d[2], p.d[3]); }); C.needsUpdate = D.needsUpdate = true; }
  setMood(id: keyof typeof MOODS) {
    const m = MOODS[id], u = this.mat.uniforms, a = m.sunAz * DEG, e = m.sunEl * DEG; this.sun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    u.uHor.value.set(m.horizon); u.uGlow.value.set(m.glow); u.uSunCol.value.set(m.sun); u.uSunDir.value.copy(this.sun); u.uSunSize.value = m.sunSize; u.uStars.value = m.stars; G.uFogCol.value.set(m.fog); this.cm.uniforms.uColor.value.set(m.cloud); if (this.real) setAir(id, this.sun);
  }
  update(origin: THREE.Vector3, cam: THREE.Vector3) { this.clouds.position.copy(origin).negate(); if (this.real) { this.pmesh!.position.copy(this.clouds.position); if (this.sortT-- <= 0) { this.sortT = 90; this.sort(cam); } } }
  /** نقشه از بالای ابرها نگاه می‌کند؛ آنجا ابر جلوی دید است */
  showClouds(on: boolean) { this.clouds.visible = on; if (this.pmesh) this.pmesh.visible = on; }
  dispose() { this.dome.geometry.dispose(); this.mat.dispose(); this.clouds.geometry.dispose(); this.cm.dispose(); this.pg?.dispose(); this.pm?.dispose(); this.dm?.dispose(); this.group.removeFromParent(); }
}
