import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Quality } from '../data/quality';
import { G } from './wire';

/** گذر رندر کابین: عمق را پاک می‌کند تا کابینِ چند سانتی‌متری و زمینِ چند کیلومتری دقت هم را نگیرند */
class OverlayPass extends RenderPass { constructor(s: THREE.Scene, c: THREE.Camera) { super(s, c); this.clear = false; this.clearDepth = true; } }

const Grade = {
  uniforms: { tDiffuse: { value: null }, uBlack: { value: 0 }, uRed: { value: 0 }, uHit: { value: 0 }, uAspect: { value: 1.78 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  // تاری دید در جی بالا، سرخ شدن در جی منفی، لکهٔ ضربه
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uBlack, uRed, uHit, uAspect; varying vec2 vUv;
    void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 p = (vUv - 0.5) * vec2(min(uAspect, 1.9), 1.0); float r = length(p);
      c *= 1.0 - 0.32 * smoothstep(0.45, 1.05, r);
      float g = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(c, vec3(g), clamp(uBlack * 1.3, 0.0, 1.0));
      c *= 1.0 - smoothstep(1.15 - uBlack * 1.15, 1.45 - uBlack * 1.15, r + uBlack * 0.18);
      c = mix(c, vec3(g * 1.4 + 0.02, 0.0, 0.0), uRed * smoothstep(0.1, 0.9, r + uRed * 0.4));
      c += vec3(1.0, 0.12, 0.05) * uHit * smoothstep(0.35, 0.95, r) * 0.35;
      gl_FragColor = vec4(c, 1.0); }`,
};

export class Engine {
  renderer: THREE.WebGLRenderer; world = new THREE.Scene(); camera = new THREE.PerspectiveCamera(60, 16 / 9, 1.2, 80000);
  cockpit = new THREE.Scene(); cockpitCam = new THREE.PerspectiveCamera(60, 16 / 9, 0.03, 30);
  grade!: ShaderPass; overlay!: OverlayPass; private composer!: EffectComposer; private bloom: UnrealBloomPass | null = null;
  width = 1280; height = 720; q!: Quality; bloomOn = true; dynScale = 1; private target: [number, number] | null = null;
  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.info.autoReset = false; this.renderer.setClearColor(0x000000);
  }
  get gpu() { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); }
  /** وضوح رندر جدا از اندازهٔ پنجره است؛ null یعنی هم‌اندازهٔ صفحه */
  configure(q: Quality, bloom: boolean, target: [number, number] | null) {
    this.q = q; this.bloomOn = bloom && q.bloom; this.target = target;
    this.composer?.dispose(); this.composer?.renderTarget1.dispose(); this.composer?.renderTarget2.dispose(); this.bloom?.dispose();
    const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: q.msaa });
    const c = this.composer = new EffectComposer(this.renderer, rt); c.setPixelRatio(1);
    c.addPass(new RenderPass(this.world, this.camera)); c.addPass(this.overlay = new OverlayPass(this.cockpit, this.cockpitCam)); this.overlay.enabled = false;
    this.bloom = this.bloomOn ? new UnrealBloomPass(new THREE.Vector2(16, 16), 0.42, 0.45, 0.55) : null; if (this.bloom) c.addPass(this.bloom); this.tuneBloom();
    c.addPass(this.grade = new ShaderPass(Grade)); c.addPass(new OutputPass()); this.resize();
  }
  resize() {
    const cw = innerWidth, ch = innerHeight, dpr = devicePixelRatio || 1; let W = cw * dpr, H = ch * dpr;
    if (this.target) { const k = Math.min(1.5, this.target[1] / H); W *= k; H *= k; }
    const s = this.q.scale * this.dynScale; this.width = Math.max(320, Math.round(W * s)); this.height = Math.max(180, Math.round(H * s));
    this.renderer.setPixelRatio(1); this.renderer.setSize(this.width, this.height, false); this.composer.setSize(this.width, this.height);
    if (this.bloom) this.bloom.setSize(this.width * this.q.bloomScale, this.height * this.q.bloomScale);
    for (const cam of [this.camera, this.cockpitCam]) { cam.aspect = cw / ch; cam.updateProjectionMatrix(); }
    this.grade.uniforms.uAspect.value = cw / ch; G.uPx.value = Math.max(0.9, this.height / 1080);   // ضخامت خط در 4K هم همان‌قدر دیده شود
  }
  /** ظاهر واقعی: نگاشت رنگ سینمایی و درخشش فقط برای نورهای واقعاً تند */
  setLook(real: boolean, exposure: number) { this.real = real; this.renderer.toneMapping = real ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; this.renderer.toneMappingExposure = real ? exposure : 1; this.tuneBloom(); }
  private real = false; private tuneBloom() { const b = this.bloom; if (b) { b.strength = this.real ? 0.2 : 0.42; b.radius = this.real ? 0.6 : 0.45; b.threshold = this.real ? 1.6 / this.renderer.toneMappingExposure : 0.55; } }
  render(cockpitVisible: boolean) { this.overlay.enabled = cockpitVisible; this.camera.far = this.q.view * 1.3; this.composer.render(); }
}
