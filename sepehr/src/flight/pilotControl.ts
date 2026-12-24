import { Vector3, Quaternion } from 'three';
import type { Input } from '../core/input';
import type { Settings } from '../core/save';
import type { Sim } from '../combat/sim';
import type { View } from '../render/view';
import { clamp, damp, DEG } from '../core/math';
import { steer } from './autopilot';

const F = new Vector3(), R = new Vector3(), U = new Vector3(), q = new Quaternion();
/** ورودی بازیکن را به دستهٔ هواپیما می‌رساند. دو روش: نشانه (دماغه دنبال ماوس می‌رود) و دستهٔ مستقیم. */
export class PilotControl {
  stick = { x: 0, y: 0 }; override = 0; throttle = 0.72; private kb = { p: 0, r: 0, y: 0 };
  constructor(private input: Input, private sim: Sim, private view: View, private s: Settings) {}
  /** یک بار در هر فریم: ماوس */
  look() {
    const i = this.input, k = 0.0021 * this.s.sensitivity, inv = this.s.invertY ? -1 : 1, v = this.view, cam = v.camQuat, zoom = Math.tan(v.engine.camera.fov * DEG / 2) / 0.6; v.freeLook = i.held('freeLook'); v.lookTarget = i.held('lookTarget');
    const px = i.axes[2] * 9, py = i.axes[3] * 9;
    if (v.freeLook) { v.head.yaw = clamp(v.head.yaw - i.dx * k * 1.3, -2.6, 2.6); v.head.pitch = clamp(v.head.pitch - i.dy * k * 1.3 * inv, -1, 1.45); }
    else if (px || py) { v.freeLook = true; v.head.yaw = damp(v.head.yaw, -i.axes[2] * 2.4, 6, 1 / 60); v.head.pitch = damp(v.head.pitch, -i.axes[3] * 1.2, 6, 1 / 60); }
    if (v.freeLook) return;
    if (this.s.steering === 'stick') { this.stick.x = clamp(this.stick.x + i.dx * 0.0032 * this.s.sensitivity, -1, 1); this.stick.y = clamp(this.stick.y + i.dy * 0.0032 * this.s.sensitivity * inv, -1, 1); return; }
    R.set(1, 0, 0).applyQuaternion(cam); U.set(0, 1, 0).applyQuaternion(cam); v.aim.applyQuaternion(q.setFromAxisAngle(U, -i.dx * k * zoom)).applyQuaternion(q.setFromAxisAngle(R, -i.dy * k * zoom * inv)).normalize();
  }
  /** یک بار در هر گام شبیه‌سازی */
  step(dt: number) {
    const i = this.input, p = this.sim.player, c = p.ctrl, v = this.view, ramp = (cur: number, t: number) => damp(cur, t, t ? 7 : 11, dt); if (!p.alive) return;
    const d = (a: string, b: string) => (i.held(a) ? 1 : 0) - (i.held(b) ? 1 : 0); this.kb.p = ramp(this.kb.p, d('pitchUp', 'pitchDown')); this.kb.r = ramp(this.kb.r, d('rollRight', 'rollLeft')); this.kb.y = ramp(this.kb.y, d('yawRight', 'yawLeft'));
    this.throttle = clamp(this.throttle + d('throttleUp', 'throttleDown') * dt * 0.55); c.throttle = this.throttle; c.brake = damp(c.brake, i.held('brake') ? 1 : 0, 8, dt); p.firing = i.held('gun');
    const sx = i.axes[0], sy = i.axes[1], manual = Math.abs(this.kb.p) > 0.03 || Math.abs(this.kb.r) > 0.03 || !!sx || !!sy; F.set(0, 0, -1).applyQuaternion(p.quat);
    if (this.s.steering === 'stick') { const e = (x: number) => x * (0.45 + 0.55 * x * x); this.stick.x *= Math.exp(-dt * 0.5); this.stick.y *= Math.exp(-dt * 0.5); c.pitch = clamp(e(this.stick.y) + this.kb.p + sy, -1, 1); c.roll = clamp(e(this.stick.x) + this.kb.r + sx, -1, 1); c.yaw = this.kb.y; v.aim.copy(F); return; }
    if (manual) this.override = 0.35; else this.override -= dt;
    if (this.override > 0) { c.pitch = clamp(this.kb.p + sy, -1, 1); c.roll = clamp(this.kb.r + sx, -1, 1); c.yaw = this.kb.y; v.aim.lerp(F, 0.2).normalize(); }
    else {
      const max = (v.active === 'cockpit' ? 25 : 100) * DEG, a = F.angleTo(v.aim); if (a > max) { v.aim.lerp(F, 1 - max / a).normalize(); }
      steer(p, v.aim, 2.7, 1); if (Math.abs(this.kb.y) > 0.03) c.yaw = this.kb.y;
    }
  }
}
