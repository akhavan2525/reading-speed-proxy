import * as THREE from 'three';

/** یونیفرم‌های مشترک همهٔ متریال‌ها؛ یک‌جا تغییر می‌کنند */
export const G = {
  uTime: { value: 0 }, uFogCol: { value: new THREE.Color('#04090f') }, uFog: { value: 0.00006 }, uThermal: { value: 0 }, uPx: { value: 1 }, uReal: { value: 0 },
  uLights: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e6, 0, 0)) },   // نور انفجارها روی زمین: xyz و شدت
  uWaves: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -1)) },        // موج انفجار زمینی: x، z، قدرت، سن
};

// l: شدت خط بر اساس فاصله تا لبه بر حسب پیکسل. مش خیلی ریز به رنگ یکنواخت تبدیل می‌شود تا سوسو نزند.
export const LINE_GLSL = `
  vec2 edge(vec2 q, vec2 w, float width) {
    vec2 d = min(q, 1.0 - q) / w;
    vec2 l = 1.0 - smoothstep(vec2(width * 0.5 - 0.5), vec2(width * 0.5 + 0.5), d);
    return mix(l, min(w * width, vec2(0.21)), smoothstep(vec2(0.12), vec2(0.45), w));
  }`;

export interface WireOpts { width?: number; gain?: number; heat?: number; side?: THREE.Side; body?: number; instanced?: boolean }
export type WireMat = THREE.ShaderMaterial & { uniforms: Record<string, { value: any }> };

export function wireMaterial(color: THREE.ColorRepresentation, o: WireOpts = {}): WireMat {
  return new THREE.ShaderMaterial({
    side: o.side ?? THREE.DoubleSide,
    uniforms: { uTime: G.uTime, uFogCol: G.uFogCol, uFog: G.uFog, uThermal: G.uThermal, uPx: G.uPx,
      uColor: { value: new THREE.Color(color) }, uWidth: { value: o.width ?? 1 }, uGain: { value: o.gain ?? 1 }, uHeat: { value: o.heat ?? 0.35 }, uDamage: { value: 0 }, uGhost: { value: 0 }, uBody: { value: o.body ?? 1 } },
    vertexShader: `
      attribute vec2 aQ; attribute float aR; varying vec2 vQ; varying vec3 vN, vV; varying float vR; varying vec3 vC;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal; vC = vec3(1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        vec4 mv = modelViewMatrix * p;
        vQ = aQ; vR = aR; vN = normalMatrix * n; vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor, uFogCol; uniform float uWidth, uGain, uFog, uThermal, uHeat, uDamage, uGhost, uTime, uPx, uBody;
      varying vec2 vQ; varying vec3 vN, vV; varying float vR; varying vec3 vC;
      ${LINE_GLSL}
      void main() {
        vec2 w = max(fwidth(vQ), vec2(1e-5));
        vec2 l = edge(vQ, w, uWidth * uPx); float line = max(l.x, l.y);
        vec3 nn = normalize(vN + vec3(0.0, 0.0, 1e-5));
        float rim = pow(clamp(1.0 - abs(dot(nn, normalize(vV))), 0.0, 1.0), 2.2);                    // لبهٔ مدل روشن‌تر
        float fog = exp(-uFog * length(vV)); vec3 c = uColor * vC, ember = vec3(0.0);
        if (uDamage > 0.0) {                                                           // آسیب مرحله‌ای: خانه‌های مش می‌سوزند و می‌ریزند
          if (vR < uDamage * 0.13) discard;
          float burn = smoothstep(uDamage * 0.42, uDamage * 0.2, vR);
          float fl = 0.55 + 0.45 * sin(uTime * 9.0 + vR * 300.0);
          ember = vec3(1.0, 0.27, 0.05) * burn * fl * (0.12 + line); c = mix(c, vec3(0.16), burn);
        }
        if (uGhost > 0.0 && line < 0.35) discard;
        vec3 body = (vec3(0.0015, 0.002, 0.003) + c * rim * 0.03) * uBody;
        vec3 col = (body + c * line * (0.45 + 0.75 * rim)) * uGain * mix(1.0, 0.3, uGhost) + ember;
        col = mix(uFogCol, col, fog);
        if (uThermal > 0.5) { float h = uHeat * (0.55 + 0.45 * abs(nn.z)) + line * 0.12; col = vec3(h * h) * mix(0.6, 1.0, fog); }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }) as WireMat;
}

/** خطوط شفاف بدون بدنه: موج انفجار، گنبد، ابر، مخروط صوت */
export function ghostMaterial(color: THREE.ColorRepresentation, gain = 1, depthTest = true): WireMat {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uGain: { value: gain }, uFog: G.uFog, uThermal: G.uThermal, uPx: G.uPx, uReal: G.uReal },
    vertexShader: `attribute vec2 aQ; varying vec2 vQ; varying vec3 vN, vV;
      void main() { vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * p; vQ = aQ; vN = normalMatrix * n; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uGain, uFog, uThermal, uPx, uReal; varying vec2 vQ; varying vec3 vN, vV; ${LINE_GLSL}
      void main() { vec2 l = edge(vQ, max(fwidth(vQ), vec2(1e-5)), uPx); float line = max(l.x, l.y) * (1.0 - uReal), D = length(vV);
        float rim = pow(clamp(1.0 - abs(dot(normalize(vN + vec3(0.0, 0.0, 1e-5)), vV / D)), 0.0, 1.0), 1.6);
        gl_FragColor = vec4(uColor * (line * (0.3 + 0.8 * rim) + rim * (0.05 + 0.1 * uReal)) * uGain * exp(-uFog * D) * smoothstep(0.0, 260.0, D) * (1.0 - 0.7 * uThermal), 1.0); }`,
  }) as WireMat;
}
