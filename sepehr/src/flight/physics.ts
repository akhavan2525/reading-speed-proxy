import { Vector3, Quaternion } from 'three';
import type { Plane, AeroData } from '../combat/entities';
import { clamp, lerp, DEG, G0, smooth } from '../core/math';

const F = new Vector3(), U = new Vector3(), R = new Vector3(), vh = new Vector3(), L = new Vector3(), acc = new Vector3(), qi = new Quaternion(), dq = new Quaternion(), vb = new Vector3();
export const density = (h: number) => 1.225 * Math.exp(-Math.max(0, h) / 9200);
export const soundSpeed = (h: number) => Math.max(295, 340 - 0.004 * h);

/** ضریب برآ: خطی تا زاویهٔ بحرانی، بعد افت تند (واماندگی) */
export function liftCoef(a: number, A: AeroData) {
  const c = A.aCrit * DEG, s = Math.sign(a), x = Math.abs(a);
  if (x <= c) return A.clA * a * (1 - 0.12 * (x / c) ** 4);
  const peak = A.clA * c * 0.88, over = x - c;
  return s * Math.max(0, lerp(peak, peak * 0.42, smooth(0, 13 * DEG, over)) * Math.cos(Math.min(1.5, over)));
}

export const totalMass = (p: Plane) => p.type.mass + p.fuel + p.missiles * 90 + p.agm * 100;

/**
 * یک گام فیزیک پرواز. نیروها واقعی‌اند (برآ، پسا، وزن، رانش)؛ دستهٔ خلبان مثل پرواز با سیم،
 * زاویهٔ حمله را فرمان می‌دهد: دستهٔ آزاد یعنی پرواز ۱ جی، دستهٔ کامل یعنی حد جی یا حد زاویهٔ حمله.
 */
export function stepPlane(p: Plane, dt: number, mode = 'easy', rng: () => number = Math.random) {
  const A = p.type.aero, c = p.ctrl, m = totalMass(p);
  F.set(0, 0, -1).applyQuaternion(p.quat); U.set(0, 1, 0).applyQuaternion(p.quat); R.set(1, 0, 0).applyQuaternion(p.quat);
  const V = Math.max(1, p.vel.length()), rho = density(p.pos.y), mach = V / soundSpeed(p.pos.y);
  vb.copy(p.vel).applyQuaternion(qi.copy(p.quat).invert());
  const alpha = Math.atan2(-vb.y, -vb.z), beta = Math.asin(clamp(vb.x / V, -1, 1));
  const qS = 0.5 * rho * V * V * A.S, aCrit = A.aCrit * DEG;

  // موتور: پاسخ با تأخیر، پس‌سوز بالای ۰٫۸
  const thr = p.fuel > 0 ? c.throttle : 0;
  p.engine += clamp(thr - p.engine, -dt / A.spool * 1.3, dt / A.spool);
  p.ab = clamp((p.engine - 0.8) / 0.2);
  const dens = (rho / 1.225) ** 0.7, eff = p.dmg.engine ? 0.6 : 1;
  const T = lerp(A.thrustMil * Math.min(1, p.engine / 0.8) ** 1.2, A.thrustAB, p.ab) * dens * eff * (1 + 0.12 * Math.min(1.5, mach));
  if (p.useFuel) p.fuel = Math.max(0, p.fuel - dt * (0.25 + p.type.burn.mil * Math.min(1, p.engine / 0.8) + (p.type.burn.ab - p.type.burn.mil) * p.ab + (p.dmg.fuel ? 9 : 0)));

  const cl = liftCoef(alpha, A), stalled = Math.abs(alpha) > aCrit;
  const wave = 1 + A.dragRise * smooth(0.86, 1.06, mach) * (1 - 0.35 * smooth(1.15, 1.7, mach));      // پسای صوتی
  const cd = A.cd0 * wave + A.k * cl * cl + 0.055 * c.brake + 0.03 * p.gear + 0.002 * p.external + 0.9 * beta * beta + (stalled ? 1.25 * Math.sin(alpha) ** 2 : 0);
  vh.copy(p.vel).divideScalar(V); L.crossVectors(R, vh);
  if (L.lengthSq() < 1e-4) L.copy(U); L.normalize();
  acc.set(0, 0, 0).addScaledVector(L, cl * qS / m).addScaledVector(vh, -cd * qS / m).addScaledVector(R, -1.4 * beta * qS / m).addScaledVector(F, T / m);
  const nz = acc.dot(U) / G0;
  acc.y -= G0;
  const pathRate = acc.dot(L) / V;                                                                     // چرخش مسیر پرواز

  // حدها
  const auth = clamp(0.5 * rho * V * V / 5200, 0.03, 1);                                                // اثر سطوح کنترل با فشار دینامیکی
  const aG = (n: number) => n * m * G0 / (qS * A.clA);
  const limA = mode === 'sim' ? 40 * DEG : aCrit * 0.9;
  const maxN = Math.min(A.nMax, p.gLimit ?? 99);
  const aPos = Math.min(limA, aG(maxN) * 1.06), aNeg = -Math.min(11 * DEG, aG(-A.nMin));
  const aTrim = clamp(aG(U.y) - T * Math.sin(Math.max(0, alpha)) / (qS * A.clA), aNeg, Math.min(aPos, aCrit * 0.95));
  p.nAvail = Math.min(maxN, A.clA * Math.min(aPos, aCrit * 0.95) * qS / (m * G0)); p.nTrim = U.y;
  const st = clamp(c.pitch, -1, 1), aCmd = st >= 0 ? lerp(aTrim, aPos, st) : lerp(aTrim, aNeg, -st);
  const maxQ = A.pitchMax * DEG * (0.35 + 0.65 * auth);
  let q = clamp((aCmd - alpha) * 5.2 * auth, -maxQ, maxQ) + pathRate - alpha * 0.9 * (1 - auth);
  let roll = clamp(c.roll, -1, 1) * A.rollMax * DEG * (0.18 + 0.82 * auth) * (1 - 0.55 * clamp(Math.abs(alpha) / aCrit));
  let yaw = clamp(c.yaw, -1, 1) * A.yawMax * DEG * (0.3 + 0.7 * auth) + beta * 2.4 * (0.3 + 0.7 * auth);
  if (stalled) {                                                                                         // افتادن بال و سنگین شدن دماغه
    p.wingDrop = p.wingDrop || (rng() < 0.5 ? -1 : 1);
    const k = smooth(aCrit, aCrit + 12 * DEG, Math.abs(alpha));
    roll += p.wingDrop * k * 1.1 + Math.sin(p.age * 5) * k * 0.6; q -= k * 0.28;
  } else p.wingDrop = 0;
  if (p.dmg.wing) roll += p.dmg.wing * 0.22 * auth;
  const lagR = 1 - Math.exp(-dt / A.tauRoll), lagP = 1 - Math.exp(-dt / A.tauPitch);
  p.rate.x += (q - p.rate.x) * lagP; p.rate.y += (-yaw - p.rate.y) * lagP; p.rate.z += (-roll - p.rate.z) * lagR;
  dq.set(p.rate.x * dt / 2, p.rate.y * dt / 2, p.rate.z * dt / 2, 1).normalize();
  p.quat.multiply(dq).normalize();

  p.vel.addScaledVector(acc, dt); p.pos.addScaledVector(p.vel, dt);
  p.age += dt; p.speed = V; p.mach = mach; p.alpha = alpha; p.beta = beta; p.stalled = stalled; p.auth = auth;
  p.g += (nz - p.g) * (1 - Math.exp(-dt * 12));
  p.surf.pitch += (clamp(st + (stalled ? -0.3 : 0), -1, 1) - p.surf.pitch) * 0.25;
  p.surf.roll += (c.roll - p.surf.roll) * 0.3; p.surf.yaw += (c.yaw - p.surf.yaw) * 0.25; p.surf.brake += (c.brake - p.surf.brake) * 0.1;
}
