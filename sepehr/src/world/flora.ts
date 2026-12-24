import * as THREE from 'three';
import { quadGeometry, tube, type Quad } from '../models/kit';
import { LIGHT, lights } from '../render/real';
import { createRng } from '../core/rng';
import type { TerrainParams } from './heightfield';

/**
 * پوشش گیاهی جاری: هر خانهٔ ۶۴۰ متری وقتی دوربین نزدیک می‌شود در Worker کاشته می‌شود و با دور شدن آزاد می‌شود.
 * نزدیک: درخت سه‌بعدی با برگ؛ دورتر: تصویر همان درخت از زاویهٔ درست؛ خیلی دور: بافت تاج جنگل روی خود زمین.
 */
const CELL = 640, KINDS = 4;
/** نیم‌پهنای قاب و مرکز هر گونه در تصویر: پهن‌برگ، بلند، سوزنی، بوته */
const FRAME: [number, number][] = [[3.0, 2.55], [3.1, 2.9], [3.1, 2.95], [1.15, 0.55]], ELEV = [8, 38, 80];
interface Cell { key: string; x: number; z: number; data: Float32Array | null; far: THREE.Mesh | null; shadow: THREE.Mesh | null; used: number }

let leafTex: THREE.DataTexture | null = null;
/** نیمهٔ چپ: خوشهٔ برگ پهن؛ نیمهٔ راست: شاخهٔ سوزنی. R روشنایی، A پوشش */
function leaves() {
  if (leafTex) return leafTex; const S = 256, c = document.createElement('canvas'); c.width = S * 2; c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!, r = createRng(31);
  for (let i = 0; i < 95; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 96, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, L = r.range(11, 21), v = Math.round(r.range(70, 235)); x.save(); x.translate(px, py); x.rotate(a + r.range(-1.1, 1.1)); x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(0, 0, L, L * 0.48, 0, 0, 6.3); x.fill(); x.strokeStyle = `rgba(0,0,0,0.28)`; x.lineWidth = 1.4; x.beginPath(); x.moveTo(-L, 0); x.lineTo(L, 0); x.stroke(); x.restore(); }
  for (let b = 0; b < 7; b++) { const y0 = 30 + b * 32, dir = b % 2 ? 1 : -1; for (let k = 0; k < 90; k++) { const t = r(), px = S + 128 + dir * t * 116, py = y0 + t * 26 + r.range(-3, 3), v = Math.round(r.range(70, 225)); x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = r.range(2.4, 4.6); x.beginPath(); x.moveTo(px, py); x.lineTo(px + dir * r.range(6, 17), py + r.range(-15, 19)); x.stroke(); } }
  const im = x.getImageData(0, 0, S * 2, S), d = new Uint8Array(im.data.buffer.slice(0)); for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 20) { d[i] = d[i + 1] = d[i + 2] = 140; d[i + 3] = 0; }
  leafTex = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, S * 2, S); leafTex.generateMipmaps = true; leafTex.minFilter = THREE.LinearMipmapLinearFilter; leafTex.magFilter = THREE.LinearFilter; leafTex.anisotropy = 4; leafTex.needsUpdate = true; return leafTex;
}
/** درخت سه‌بعدی: تنه و شاخه‌ها به‌علاوهٔ صدها برگ‌خوشه روی توده‌های تاج */
export function treeGeometry(kind: number, detail: number): THREE.BufferGeometry {
  const r = createRng(100 + kind * 7), pos: number[] = [], nor: number[] = [], uv: number[] = [], leaf: number[] = [], wood: Quad[] = [], v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3(0, kind === 3 ? 0.35 : kind === 2 ? 2.4 : kind === 1 ? 3.2 : 2.9, 0);
  const card = (c: THREE.Vector3, face: THREE.Vector3, size: number, ao: number, half: number) => {
    t.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(face).normalize(); b.crossVectors(face, t).normalize(); const o = c.clone().sub(mid); o.y *= kind === 2 ? 0.25 : 0.8; o.normalize(); if (kind === 2) o.y += 0.35;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.copy(c).addScaledVector(t, i * size).addScaledVector(b, j * size); pos.push(v.x, Math.max(v.y, 0.02), v.z); n.copy(o).addScaledVector(t, i * 0.35).addScaledVector(b, j * 0.35).normalize(); nor.push(n.x, n.y, n.z); uv.push((half + (i + 1) / 2) / 2, (j + 1) / 2); leaf.push(1, ao); }
  };
  const blob = (x: number, y: number, z: number, R: number, sy: number, count: number, size: number) => { const m = Math.max(5, Math.round(count * detail)); for (let i = 0; i < m; i++) { const k = (i + 0.5) / m, ph = i * 2.39996 + r() * 0.5, cy = 1 - 2 * k, s = Math.sqrt(1 - cy * cy), out = new THREE.Vector3(Math.cos(ph) * s, cy, Math.sin(ph) * s), rad = R * (0.72 + 0.3 * r()), c = new THREE.Vector3(x + out.x * rad, y + out.y * rad * sy, z + out.z * rad), f = out.clone().multiplyScalar(0.75).add(new THREE.Vector3(r() - 0.5, r() * 0.9, r() - 0.5)).normalize(); card(c, f, size * (0.8 + 0.45 * r()) / Math.sqrt(Math.max(0.45, detail)), 0.42 + 0.58 * THREE.MathUtils.clamp((cy * 0.5 + 0.5) * 0.65 + (c.y - mid.y + 1.2) * 0.2, 0, 1), 0); } };
  if (kind === 0) { wood.push(...tube([0, 0, 0], [0.1, 1.7, 0.05], 0.21, 0.13, 7, 2)); for (const [a, h, l] of [[0.4, 1.2, 1.3], [2.4, 1.4, 1.2], [4.3, 1.1, 1.2], [5.6, 1.6, 0.9]]) wood.push(...tube([0.07, h, 0.03], [Math.cos(a) * l, h + 1.1, Math.sin(a) * l], 0.09, 0.04, 5)); blob(0.05, 3.5, 0, 1.25, 0.8, 26, 0.62); blob(1.15, 2.75, 0.35, 0.98, 0.78, 18, 0.55); blob(-1.05, 2.85, -0.55, 1.0, 0.8, 18, 0.55); blob(0.1, 2.65, 1.2, 0.9, 0.75, 16, 0.52); blob(-0.1, 2.5, -1.25, 0.86, 0.75, 14, 0.52); blob(-1.2, 2.4, 0.75, 0.7, 0.7, 10, 0.48); }
  else if (kind === 1) { wood.push(...tube([0, 0, 0], [0.05, 2.6, 0], 0.17, 0.09, 7, 2), ...tube([0.03, 1.8, 0], [0.7, 2.9, 0.3], 0.06, 0.03, 5), ...tube([0.03, 1.6, 0], [-0.6, 2.7, -0.4], 0.06, 0.03, 5)); blob(0, 4.6, 0, 0.95, 1.05, 20, 0.5); blob(0.45, 3.5, 0.3, 1.0, 0.95, 20, 0.54); blob(-0.5, 3.3, -0.25, 1.0, 0.95, 20, 0.54); blob(0.05, 2.5, 0.15, 1.0, 0.7, 18, 0.52); }
  else if (kind === 2) { wood.push(...tube([0, 0, 0], [0, 5.3, 0], 0.15, 0.02, 6, 3)); const L = Math.round(13 * Math.sqrt(detail)); for (let i = 0; i < L; i++) { const k = i / (L - 1), y = 0.75 + k * 4.75, R = 1.42 * (1 - k) ** 0.85 + 0.1, m = Math.max(4, Math.round(9 * (1 - k * 0.55) * detail)); for (let j = 0; j < m; j++) { const a = j / m * 6.283 + i * 1.9 + r() * 0.4, c = new THREE.Vector3(Math.cos(a) * R * 0.66, y - R * 0.16, Math.sin(a) * R * 0.66), f = new THREE.Vector3(Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5).normalize(); card(c, f, Math.max(0.26, R * 0.56) / Math.sqrt(Math.max(0.5, detail)), 0.4 + 0.6 * k * 0.6 + 0.25 * r(), 1); } } }
  else { blob(0, 0.42, 0, 0.62, 0.62, 13, 0.36); blob(0.35, 0.3, 0.22, 0.42, 0.6, 7, 0.28); }
  const g = new THREE.BufferGeometry(); if (wood.length) { const w = quadGeometry(wood), p = w.getAttribute('position'), q = w.getAttribute('normal'); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); uv.push(p.getX(i) * 1.5 + p.getZ(i), p.getY(i)); leaf.push(0, 0.65); } w.dispose(); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aL', new THREE.Float32BufferAttribute(leaf, 2)); return g;
}

/** رنگ و نور برگ؛ برای درخت سه‌بعدی و تصویر دور یکی است تا جابه‌جایی‌شان دیده نشود */
const FOLIAGE = `
  uniform float uFog, uThermal, uDry; uniform vec4 uLights[6]; ${LIGHT}
  vec3 leafAlb(float kind, vec2 h) { vec3 c = kind < 0.5 ? mix(vec3(0.052, 0.088, 0.02), vec3(0.115, 0.145, 0.034), h.x) : kind < 1.5 ? mix(vec3(0.06, 0.105, 0.022), vec3(0.14, 0.17, 0.036), h.x) : kind < 2.5 ? mix(vec3(0.026, 0.052, 0.022), vec3(0.05, 0.078, 0.03), h.x) : mix(vec3(0.075, 0.09, 0.03), vec3(0.15, 0.14, 0.055), h.x);
    c = mix(c, vec3(0.2, 0.15, 0.035), step(0.955, h.y) * step(kind, 1.5) * 0.65); c *= 1.3; return mix(c, vec3(dot(c, vec3(0.42, 0.5, 0.16))) * vec3(1.15, 1.0, 0.6), uDry * 0.5); }
  vec3 leafLit(vec3 alb, vec3 n, float ao, float lum, vec3 V, float leafy) { alb *= mix(1.0, 0.6 + 0.85 * lum, leafy); float nl = dot(n, uSunDir), d = max(nl * 0.75 + 0.25, 0.0) * mix(1.0, 0.9, leafy), back = pow(max(dot(-V, uSunDir), 0.0), 3.0) * leafy; return alb * (uSunC * (d * ao * 1.0 + back * 0.55 * ao) + irr(n) * (0.35 + 0.65 * ao) * 1.35) + uSunC * leafy * 0.012 * pow(max(dot(n, normalize(uSunDir + V)), 0.0), 12.0) * ao; }
  vec3 blast(vec3 alb, vec3 w) { vec3 c = vec3(0.0); for (int i = 0; i < 6; i++) { vec3 q = uLights[i].xyz - w; c += alb * vec3(2.4, 1.0, 0.3) * uLights[i].w / (1.0 + dot(q, q) * 0.0003); } return c; }
  float dith() { return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); }`;
const INST = `attribute vec4 iP, iQ; uniform float uNear, uFar, uTime, uKeep; vec2 hh() { return fract(vec2(iQ.w * 977.13 + iP.w * 37.7, iQ.w * 313.7 + iP.w * 91.3)); }`;

export class Flora {
  group = new THREE.Group(); private cells = new Map<string, Cell>(); private worker: Worker; private asked = 0; private geo: THREE.BufferGeometry[]; private quad: THREE.InstancedBufferGeometry; private nearMat: THREE.ShaderMaterial; private farMat: THREE.ShaderMaterial; private shMat: THREE.ShaderMaterial; private rt: THREE.WebGLRenderTarget[] = []; private frame = 0; private U = { uNear: { value: 0 }, uFar: { value: 0 }, uKeep: { value: 1 }, uDry: { value: 0 } };
  constructor(R: THREE.WebGLRenderer, P: TerrainParams, near: number, private far: number, detail: number, density: number) {
    this.U.uNear.value = near; this.U.uFar.value = far; this.U.uKeep.value = density; this.U.uDry.value = P.biome === 'forest' ? 0 : 1; this.worker = new Worker('terrain.worker.js'); this.worker.postMessage({ init: P }); this.worker.onmessage = e => this.receive(e.data);
    this.geo = [0, 1, 2, 3].map(k => treeGeometry(k, detail)); const tL = { value: leaves() };
    this.nearMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: lights({ ...this.U, tL }),
      vertexShader: `attribute vec2 aL; ${INST} varying vec3 vN, vV, vW; varying vec2 vU, vH, vL; varying float vF, vK;
        void main() { vec2 h = hh(); float a = h.x * 6.283, c = cos(a), s = sin(a); mat2 r = mat2(c, s, -s, c); vec3 p = position * vec3(0.9 + 0.2 * h.y, 0.88 + 0.26 * h.x, 0.9 + 0.2 * h.y), n = normal; p.xz = r * p.xz; n.xz = r * n.xz; vec4 b = modelMatrix * vec4(iP.xyz, 1.0); float D = distance(b.xyz, cameraPosition); vF = smoothstep(uNear * 0.82, uNear, D);
          p *= iP.w * step(vF, 0.999) * step(iQ.w, uKeep); float w = position.y * position.y * 0.012 * iP.w; p.x += w * sin(uTime * 1.1 + b.x * 0.05) + aL.x * 0.03 * sin(uTime * 4.0 + position.x * 9.0 + b.z); p.z += w * cos(uTime * 0.9 + b.z * 0.05); b.xyz += p; vW = b.xyz; vec4 m = viewMatrix * b; vV = m.xyz; vN = n; vU = uv; vL = aL; vH = h; vK = iQ.z; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform sampler2D tL; varying vec3 vN, vV, vW; varying vec2 vU, vH, vL; varying float vF, vK; ${FOLIAGE}
        void main() { if (vF > 0.0 && dith() < vF) discard; float D = length(vV), lum = 0.5, leafy = step(0.5, vL.x); vec3 V = -vV / D * mat3(viewMatrix), n = normalize(vN), alb = vec3(0.13, 0.1, 0.072);
          if (leafy > 0.5) { vec4 t = texture2D(tL, vU); vec2 fw = fwidth(vU) * vec2(512.0, 256.0); float mip = max(0.0, log2(max(fw.x, fw.y))); if (t.a * (1.0 + mip * 0.3) < 0.42) discard; lum = t.r; alb = leafAlb(vK, vH); } else alb *= 0.6 + 0.8 * texture2D(tA, vU * vec2(0.8, 0.15)).r;
          vec3 col = leafLit(alb, n, vL.y, lum, V, leafy) + blast(alb, vW); col = haze(col, -V, D, uFog); if (uThermal > 0.5) col = vec3(0.05 + 0.05 * lum); gl_FragColor = vec4(col, 1.0); }` });
    const atlas = this.bake(R, tL, detail);
    this.farMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: lights({ ...this.U, tC: { value: atlas[0] }, tN: { value: atlas[1] }, uFr: { value: FRAME.map(f => new THREE.Vector2(...f)) } }),
      vertexShader: `${INST} uniform vec2 uFr[4]; varying vec2 vU, vH; varying vec3 vR, vFh, vV, vW; varying float vF, vK, vM;
        void main() { vec2 h = hh(), fr = uFr[int(iQ.z + 0.5)]; vec4 b = modelMatrix * vec4(iP.xyz, 1.0); float D = distance(b.xyz, cameraPosition), far = iQ.z > 2.5 ? uFar * 0.3 : uFar, k = clamp((D - uNear) / (far - uNear), 0.0, 1.0), keep = uKeep * mix(1.0, 0.42, k), s = iP.w * smoothstep(keep, keep - 0.06, iQ.w) * (1.0 - smoothstep(0.86, 1.0, k)) * mix(1.0, 1.22, k);
          vF = smoothstep(uNear * 0.82, uNear, D); s *= step(0.001, vF); vec3 c = b.xyz + vec3(0.0, fr.y * s * (0.88 + 0.26 * h.x), 0.0), d = normalize(cameraPosition - c), r = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-5, 0.0, 0.0)), u = cross(d, r); float e = asin(clamp(d.y, -1.0, 1.0)), col = e < 0.4 ? 0.0 : e < 1.03 ? 1.0 : 2.0;
          vM = h.y < 0.5 ? -1.0 : 1.0; vec2 q = position.xy; b.xyz = c + (r * q.x + u * q.y) * fr.x * s; vU = vec2((col + (q.x * vM + 1.0) * 0.5) / 3.0, (iQ.z + (q.y + 1.0) * 0.5) / 4.0); vR = r * vM; vFh = normalize(vec3(d.x, 0.0, d.z)); vH = h; vK = iQ.z; vW = b.xyz; vec4 m = viewMatrix * b; vV = m.xyz; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform sampler2D tC, tN; varying vec2 vU, vH; varying vec3 vR, vFh, vV, vW; varying float vF, vK, vM; ${FOLIAGE}
        void main() { if (vF < 1.0 && dith() >= vF) discard; vec4 t = texture2D(tC, vU); vec2 fw = fwidth(vU) * vec2(textureSize(tC, 0)); float mip = max(0.0, log2(max(fw.x, fw.y))); if (t.a * (1.0 + mip * 0.22) < 0.45) discard; vec3 q = texture2D(tN, vU).xyz * 2.0 - 1.0, n = normalize(vR * q.x + vec3(0.0, q.y, 0.0) + vFh * q.z); float D = length(vV); vec3 V = -vV / D * mat3(viewMatrix), alb = mix(vec3(0.13, 0.1, 0.072), leafAlb(vK, vH), t.g);
          vec3 col = leafLit(alb, n, t.b, t.r, V, t.g) + blast(alb, vW); col = haze(col, -V, D, uFog); if (uThermal > 0.5) col = vec3(0.05 + 0.05 * t.r); gl_FragColor = vec4(col, 1.0); }` });
    // سایهٔ نرم درخت روی شیب زمین، کشیده در جهت مخالف خورشید
    this.shMat = new THREE.ShaderMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, side: THREE.DoubleSide, uniforms: lights(this.U),
      vertexShader: `${INST} uniform vec3 uSunDir; varying vec2 vU; varying float vA, vS; void main() { vec4 b = modelMatrix * vec4(iP.xyz, 1.0); float D = distance(b.xyz, cameraPosition), rg = min(uFar * 0.62, 2600.0), bush = step(2.5, iQ.z), keep = uKeep * mix(1.0, 0.5, clamp(D / rg, 0.0, 1.0)); vec3 n = normalize(vec3(iQ.x, 1.0, iQ.y)); vec2 sh = -uSunDir.xz / max(length(uSunDir.xz), 1e-3); float cot = min(length(uSunDir.xz) / max(uSunDir.y, 0.12), 2.2), H = iP.w * mix(3.4, 0.6, bush), R = iP.w * mix(1.95, 0.75, bush) * (iQ.z > 0.5 && iQ.z < 2.5 ? 0.72 : 1.0), L = R + H * cot * 0.5; vec2 o = sh * (H * cot * 0.5) + sh * position.x * L + vec2(-sh.y, sh.x) * position.y * R;
          o *= step(D, rg) * step(iQ.w, keep); b.xz += o; b.y += -dot(o, n.xz) / n.y + 0.9; vU = position.xy; vA = (1.0 - smoothstep(0.55, 1.0, D / rg)) * mix(1.0, 0.7, bush); vS = iQ.w; vec4 m = viewMatrix * b; vec4 c = projectionMatrix * m, e = projectionMatrix * vec4(m.xyz * 0.982, 1.0); c.z = e.z / e.w * c.w; gl_Position = c; }`,
      fragmentShader: `varying vec2 vU; varying float vA, vS; uniform float uThermal; ${LIGHT} void main() { float r = length(vU), k = texture2D(tA, vU * 0.21 + vS * 7.0).r; float a = smoothstep(1.0, 0.45, r + (k - 0.5) * 0.7) * 0.42 * vA * (1.0 - 0.6 * uNight); if (a < 0.01 || uThermal > 0.5) discard; gl_FragColor = vec4(vec3(0.006, 0.01, 0.012), a); }` });
    const q = new THREE.PlaneGeometry(2, 2); this.quad = new THREE.InstancedBufferGeometry(); this.quad.index = q.index; this.quad.setAttribute('position', q.getAttribute('position'));
  }
  /** عکس گرفتن از هر گونه در سه زاویه: رنگ‌مایه و نرمال */
  private bake(R: THREE.WebGLRenderer, tL: { value: THREE.Texture }, detail: number) {
    const S = detail > 1.2 ? 256 : 128, sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40), mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tL, uMode: { value: 0 } }, vertexShader: `attribute vec2 aL; varying vec2 vU, vL; varying vec3 vN; void main() { vU = uv; vL = aL; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D tL; uniform float uMode; varying vec2 vU, vL; varying vec3 vN; void main() { float lum = 0.4; if (vL.x > 0.5) { vec4 t = texture2D(tL, vU); if (t.a < 0.35) discard; lum = t.r; } gl_FragColor = uMode < 0.5 ? vec4(lum, vL.x, vL.y, 1.0) : vec4(normalize(vN) * 0.5 + 0.5, 1.0); }` });
    const old = R.getRenderTarget(), ac = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.autoClear = false; const out: THREE.Texture[] = [];
    for (const mode of [0, 1]) { const rt = new THREE.WebGLRenderTarget(S * 3, S * KINDS, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }); mat.uniforms.uMode.value = mode; R.setRenderTarget(rt); R.setClearColor(mode ? new THREE.Color(0.5, 0.9, 0.5) : new THREE.Color(0.5, 1, 0.6), 0); R.clear();
      for (let k = 0; k < KINDS; k++) for (let e = 0; e < 3; e++) { const [h, cy] = FRAME[k], a = ELEV[e] * Math.PI / 180; cam.left = cam.bottom = -h; cam.right = cam.top = h; cam.updateProjectionMatrix(); cam.position.set(0, cy + Math.sin(a) * 15, Math.cos(a) * 15); cam.lookAt(0, cy, 0); const m = new THREE.Mesh(this.geo[k], mat); sc.add(m); rt.viewport.set(e * S, k * S, S, S); rt.scissor.set(e * S, k * S, S, S); rt.scissorTest = true; R.setRenderTarget(rt); R.render(sc, cam); sc.remove(m); }
      rt.scissorTest = false; rt.viewport.set(0, 0, S * 3, S * KINDS); this.rt.push(rt); out.push(rt.texture); }
    R.setRenderTarget(old); R.setClearColor(cc, ca); R.autoClear = ac; mat.dispose(); return out;
  }
  private inst(base: THREE.BufferGeometry, p: Float32Array, q: Float32Array, n: number) { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(q, 4)); g.instanceCount = n; return g; }
  private receive(d: { plants: string; p: Float32Array; q: Float32Array; lo: number; hi: number }) {
    this.asked--; const c = this.cells.get(d.plants); if (!c) return; c.data = d.p; const n = d.p.length / 4; if (!n) return; const g = this.inst(this.quad, d.p, d.q, n); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(CELL / 2, (d.lo + d.hi) / 2, CELL / 2), Math.hypot(CELL * 0.72, (d.hi - d.lo) / 2 + 30));
    c.far = new THREE.Mesh(g, this.farMat); c.shadow = new THREE.Mesh(g, this.shMat); c.shadow.renderOrder = -4; c.far.visible = c.shadow.visible = false; this.group.add(c.far, c.shadow); this.fresh = true;
  }
  /** درخت‌های سه‌بعدی فقط در شعاع نزدیک: هر ۳۰ متر جابه‌جایی، نمونه‌های اطراف دوباره گردآوری می‌شوند */
  private close: THREE.Mesh[] = []; private at = new THREE.Vector3(1e9, 0, 0); private fresh = false;
  private gather(cam: THREE.Vector3) {
    const R = this.U.uNear.value + 40, P: number[][] = [[], [], [], []], Q: number[][] = [[], [], [], []], keep = this.U.uKeep.value; this.at.copy(cam); this.fresh = false;
    for (const c of this.cells.values()) { if (!c.far || Math.hypot(Math.max(c.x - cam.x, 0, cam.x - c.x - CELL), Math.max(c.z - cam.z, 0, cam.z - c.z - CELL)) > R) continue; const g = c.far.geometry, p = g.getAttribute('iP').array, q = g.getAttribute('iQ').array, ox = c.x - cam.x, oz = c.z - cam.z; for (let i = 0; i < p.length; i += 4) { const x = p[i] + ox, y = p[i + 1] - cam.y, z = p[i + 2] + oz; if (x * x + y * y + z * z > R * R || q[i + 3] > keep) continue; const k = q[i + 2]; P[k].push(x, y, z, p[i + 3]); Q[k].push(q[i], q[i + 1], k, q[i + 3]); } }
    for (let k = 0; k < KINDS; k++) { const n = P[k].length / 4; let m = this.close[k]; if (!m || (m.geometry as THREE.InstancedBufferGeometry).getAttribute('iP').count < n) { const cap = Math.ceil(n * 1.4) + 64; if (m) this.drop(m); m = this.close[k] = new THREE.Mesh(this.inst(this.geo[k], new Float32Array(cap * 4), new Float32Array(cap * 4), 0), this.nearMat); m.frustumCulled = false; this.group.add(m); }
      const g = m.geometry as THREE.InstancedBufferGeometry; for (const [name, d] of [['iP', P[k]], ['iQ', Q[k]]] as const) { const a = g.getAttribute(name) as THREE.InstancedBufferAttribute; (a.array as Float32Array).set(d); a.clearUpdateRanges(); a.addUpdateRange(0, d.length); a.needsUpdate = true; } g.instanceCount = n; m.visible = n > 0; }
  }
  /** فقط بافر نمونه‌ها آزاد می‌شود؛ هندسهٔ مشترک درخت می‌ماند */
  private drop(m: THREE.Mesh) { this.group.remove(m); const g = m.geometry; for (const k of Object.keys(g.attributes)) if (k !== 'iP' && k !== 'iQ') g.deleteAttribute(k); g.setIndex(null); g.dispose(); }
  update(cam: THREE.Vector3, origin: THREE.Vector3) {
    this.frame++; const R = this.far, n = Math.ceil(R / CELL), cx = Math.floor(cam.x / CELL), cz = Math.floor(cam.z / CELL), want: [number, Cell][] = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (cx + i) * CELL, z = (cz + j) * CELL, d = Math.hypot(Math.max(x - cam.x, 0, cam.x - x - CELL), Math.max(z - cam.z, 0, cam.z - z - CELL)); if (d > R) continue; const key = x + ',' + z; let c = this.cells.get(key); if (!c) this.cells.set(key, c = { key, x, z, data: null, far: null, shadow: null, used: -1 }); if (c.used < 0) want.push([d, c]); else c.used = this.frame;
      if (!c.far) continue; const dy = Math.max(0, cam.y - c.far.geometry.boundingSphere!.center.y - c.far.geometry.boundingSphere!.radius), D = Math.hypot(d, dy);
      for (const m of [c.far, c.shadow!]) m.position.set(x - origin.x, -origin.y, z - origin.z); c.far.visible = true; c.shadow!.visible = D < Math.min(R * 0.62, 2600);
    }
    want.sort((a, b) => a[0] - b[0]); for (const [, c] of want) { if (this.asked > 5) break; this.asked++; c.used = this.frame; this.worker.postMessage({ plants: c.key, x: c.x, z: c.z, size: CELL }); } this.waiting = want.length;
    for (const [k, c] of this.cells) if (c.used >= 0 && c.used < this.frame) { if (c.far) c.far.visible = c.shadow!.visible = false; if (this.frame - c.used > 240 && (c.data || !this.asked)) { if (c.far) { this.group.remove(c.shadow!); this.drop(c.far); } this.cells.delete(k); } }
    if (this.fresh || this.at.distanceToSquared(cam) > 900) this.gather(cam); for (const m of this.close) m.position.copy(this.at).sub(origin);
  }
  private waiting = 0; get pending() { return this.waiting + this.asked; } get count() { let n = 0; for (const c of this.cells.values()) n += (c.data?.length ?? 0) / 4; return n; }
  dispose() { this.worker.terminate(); for (const c of this.cells.values()) if (c.far) this.drop(c.far); this.close.forEach(m => this.drop(m)); this.geo.forEach(g => g.dispose()); this.rt.forEach(r => r.dispose()); [this.nearMat, this.farMat, this.shMat].forEach(m => m.dispose()); this.group.removeFromParent(); }
}
