import * as THREE from 'three';
import { G, ghostMaterial } from '../render/wire';
import { MOODS } from '../data/palette';
import { DEG } from '../core/math';
import { createRng } from '../core/rng';
import { cubeSphere, quadGeometry } from '../models/kit';

/** آسمان تیره با نوار افق، ستاره، خورشید یا ماه وایرفریم و ابرهای مشی */
export class Sky {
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
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.group.add(this.dome);
    const r = createRng(seed), puffs = count * 5; this.cm = ghostMaterial('#35556b', 0.3); this.clouds = new THREE.InstancedMesh(quadGeometry(cubeSphere(1, 6)), this.cm, puffs); this.clouds.frustumCulled = false;
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < count; i++) { const a = r() * 6.28, d = 2500 + Math.sqrt(r()) * 24000, cx = Math.cos(a) * d, cz = Math.sin(a) * d, y = 2700 + r() * 1700, S = r.range(260, 620); for (let j = 0; j < 5; j++) { s.set(S * r.range(0.6, 1.2), S * r.range(0.16, 0.3), S * r.range(0.5, 1)); p.set(cx + r.range(-1, 1) * S * 1.3, y + r.range(-0.1, 0.16) * S, cz + r.range(-1, 1) * S); m.compose(p, qn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 3), s); this.clouds.setMatrixAt(i * 5 + j, m); this.cp.push(new THREE.Vector4(p.x, p.y, p.z, s.x)); } }
    this.group.add(this.clouds);
  }
  setMood(id: keyof typeof MOODS) {
    const m = MOODS[id], u = this.mat.uniforms, a = m.sunAz * DEG, e = m.sunEl * DEG; this.sun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    u.uHor.value.set(m.horizon); u.uGlow.value.set(m.glow); u.uSunCol.value.set(m.sun); u.uSunDir.value.copy(this.sun); u.uSunSize.value = m.sunSize; u.uStars.value = m.stars; G.uFogCol.value.set(m.fog); this.cm.uniforms.uColor.value.set(m.cloud);
  }
  update(origin: THREE.Vector3) { this.clouds.position.copy(origin).negate(); }
  dispose() { this.dome.geometry.dispose(); this.mat.dispose(); this.clouds.geometry.dispose(); this.cm.dispose(); this.group.removeFromParent(); }
}
