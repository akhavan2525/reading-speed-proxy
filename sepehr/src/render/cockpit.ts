import * as THREE from 'three';
import { quadGeometry, patch, tube, box, loft, type Quad, type P3 } from '../models/kit';
import { wireMaterial, ghostMaterial, type WireMat } from './wire';
import { LOOK, realMaterial, type Kind } from './real';
import type { Plane } from '../combat/entities';

export const PANEL = { w: 0.68, h: 0.236, tw: 1536, th: 533, pos: [0, -0.268, -0.7] as P3, tilt: -0.2 };
/** کابین F-35: چشم خلبان در مبدأ. نمایشگر سراسری یک مش واقعی است که تصویرش از canvas و دوربین هدف‌گیری می‌آید. */
export class Cockpit {
  group = new THREE.Group(); panelMat: THREE.ShaderMaterial; private stick = new THREE.Group(); private thr = new THREE.Group(); private mats: WireMat[] = []; private lamps: WireMat;
  private base = { value: new THREE.Matrix3() }; private real = LOOK.real;
  constructor(tex: THREE.Texture, tgp: THREE.Texture, accent: string, exposure = 1) {
    const M = (c: string, gain: number) => { const [k, col]: [Kind, string] = c === '#7f9aa8' ? ['pit', '#4d5155'] : c === '#56707d' ? ['pit', '#36393c'] : c === accent ? ['pit', '#83898c'] : ['pit', '#7a2a12'], m = this.real ? realMaterial(k, col, { base: this.base }) : wireMaterial(c, { gain }); this.mats.push(m); return m; }, frame = M('#7f9aa8', 0.5), soft = M('#56707d', 0.34), key = M(accent, 0.6); this.lamps = M('#FF8A2A', 0.2);
    const add = (q: Quad[], m: THREE.Material, g: THREE.Object3D = this.group) => { const e = new THREE.Mesh(quadGeometry(q), m); g.add(e); return e; };
    // نمایشگر
    this.panelMat = new THREE.ShaderMaterial({ uniforms: { tMap: { value: tex }, tTgp: { value: tgp }, uRect: { value: new THREE.Vector4(0, 0, 0, 0) }, uGhost: { value: 0 }, uK: { value: this.real ? 1.15 / exposure : 1 } }, vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D tMap, tTgp; uniform vec4 uRect; uniform float uK; varying vec2 vUv; void main() { vec4 c = texture2D(tMap, vUv); vec3 col = vec3(0.001, 0.003, 0.004); if (uRect.z > 0.0) { vec2 t = (vUv - uRect.xy) / uRect.zw; if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) col = texture2D(tTgp, t).rgb * vec3(0.78, 1.0, 0.85) * 0.95; } col = mix(col, c.rgb, c.a); gl_FragColor = vec4(col * 0.92 * uK, 1.0); }` });
    const P = new THREE.Group(); P.position.set(...PANEL.pos); P.rotation.x = PANEL.tilt; this.group.add(P); const w = PANEL.w / 2, h = PANEL.h / 2; P.add(new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), this.panelMat));
    const b = 0.012; add([...box(0, h + b / 2, 0.002, PANEL.w + b * 2, b, 0.014, 34, 1, 1), ...box(0, -h - b / 2, 0.002, PANEL.w + b * 2, b, 0.014, 34, 1, 1), ...box(-w - b / 2, 0, 0.002, b, PANEL.h, 0.014, 1, 12, 1), ...box(w + b / 2, 0, 0.002, b, PANEL.h, 0.014, 1, 12, 1)], frame, P);
    // لبهٔ ضدبازتاب بالای نمایشگر، خمیده
    const hood: Quad[] = [], N = 34, K = 7, pt = (i: number, j: number): P3 => { const x = (i / N - 0.5) * 2, t = j / K, r = 1 - Math.abs(x) ** 3.2 * 0.35; return [x * (0.5 - t * 0.06), -0.143 - 0.05 * x * x + Math.sin(t * Math.PI * 0.62) * 0.032 * r - t * 0.012, -0.69 - t * 0.3 * r]; }; for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) hood.push([pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]); add(hood, soft);
    for (const s of [-1, 1]) {
      add(patch([s * 0.52, -0.19, -0.66], [s * 0.352, -0.15, -0.69], [s * 0.352, -0.385, -0.66], [s * 0.52, -0.42, -0.6], 7, 11), soft);
      add([...patch([s * 0.3, -0.4, -0.45], [s * 0.52, -0.36, -0.45], [s * 0.54, -0.36, 0.35], [s * 0.3, -0.4, 0.35], 8, 24), ...patch([s * 0.3, -0.4, -0.45], [s * 0.3, -0.4, 0.35], [s * 0.3, -0.75, 0.35], [s * 0.3, -0.75, -0.45], 22, 8)], soft);
      for (let i = 0; i < 6; i++) add(box(s * (0.37 + (i % 2) * 0.075), -0.372, -0.02 + Math.floor(i / 2) * 0.09, 0.05, 0.012, 0.06, 3, 1, 3), i === 3 ? this.lamps : key);
      add(patch([s * 0.52, -0.36, -0.6], [s * 0.56, -0.1, -0.75], [s * 0.6, -0.08, 0.5], [s * 0.54, -0.36, 0.5], 8, 28), soft);   // دیواره
      const rail: P3[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; rail.push([s * (0.3 + 0.28 * Math.min(1, t * 2.2) ** 0.55), -0.075 - 0.05 * (1 - t), -1.5 + t * 2.2]); } for (let i = 0; i < 14; i++) add(tube(rail[i], rail[i + 1], 0.015, 0.015, 8, 3), frame);
    }
    // کمان جلوی سایبان
    const arch: P3[] = Array.from({ length: 29 }, (_, i) => { const a = i / 28 * Math.PI; return [Math.cos(a) * 0.53, -0.1 + Math.sin(a) * 0.52, -0.78 + Math.sin(a) * 0.2] as P3; }); for (let i = 0; i < 28; i++) add(tube(arch[i], arch[i + 1], 0.011, 0.011, 8, 2), frame);
    const glass = this.real ? realMaterial('glass', '#3a2c12', { metal: 0.05, base: this.base }) : ghostMaterial('#7fb6c8', 0.055); if (!this.real) glass.fragmentShader = glass.fragmentShader.replace('smoothstep(0.0, 260.0, D)', '1.0'); else glass.depthWrite = false; add(loft([{ z: -1.9, w: 0.12, h: 0.06, y: -0.12 }, { z: -1.3, w: 0.42, h: 0.4, y: -0.1 }, { z: -0.6, w: 0.56, h: 0.6, y: -0.09 }, { z: 0.3, w: 0.6, h: 0.62, y: -0.08 }, { z: 1, w: 0.52, h: 0.5, y: -0.08 }], 18, 0.17, [0, Math.PI]), glass);
    // صندلی، دسته و اهرم موتور
    add([...box(0, 0.02, 0.36, 0.34, 0.46, 0.12, 8, 10, 3, 0.8), ...box(0, -0.42, 0.4, 0.44, 0.5, 0.14, 8, 10, 3)], soft);
    this.stick.position.set(0.41, -0.37, -0.2); add([...tube([0, 0, 0], [0, 0.07, 0], 0.017, 0.014, 10, 3), ...loft([{ z: -0.02, w: 0.018, h: 0.035 }, { z: 0.0, w: 0.024, h: 0.05 }, { z: 0.02, w: 0.016, h: 0.035 }], 10, 0.01).map(q => q.map(p => [p[0], p[1] + 0.105, p[2]] as P3) as Quad)], frame, this.stick); add(box(0, 0.15, -0.012, 0.013, 0.01, 0.013), this.lamps, this.stick);
    this.thr.position.set(-0.41, -0.37, -0.2); add([...box(0, 0.055, 0, 0.055, 0.085, 0.06, 4, 5, 4, 0.85), ...tube([0, 0, 0], [0, 0.03, 0], 0.012, 0.012, 6)], frame, this.thr); add(box(0.018, 0.1, 0, 0.012, 0.01, 0.02), key, this.thr); this.group.add(this.stick, this.thr);
  }
  update(p: Plane, ghost: number, warn: boolean, t: number) {
    this.base.value.setFromMatrix4(m4.makeRotationFromQuaternion(p.quat)); if (this.real) this.lamps.uniforms.uColor.value.setRGB(warn && Math.sin(t * 14) > 0 ? 3 : 0.3, 0.12, 0.04);
    this.stick.rotation.set(p.ctrl.pitch * 0.16, 0, -p.ctrl.roll * 0.16); this.thr.position.z = -0.12 - p.ctrl.throttle * 0.17;
    for (const m of this.mats) m.uniforms.uGhost.value = ghost > 0.4 ? 1 : 0; this.lamps.uniforms.uGain.value = warn ? (Math.sin(t * 14) > 0 ? 2.4 : 0.4) : 0.2;
  }
}
const m4 = new THREE.Matrix4();
