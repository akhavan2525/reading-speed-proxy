import { Vector3 } from 'three';
import type { DefenseDef } from '../data/defense';
import { CoverageMap, radarSees } from './radar';
import { createMissile } from './missile';
import type { GroundUnit } from './entities';
import type { Sim } from './sim';

const dir = new Vector3(), pos = new Vector3(), vel = new Vector3();
/** سامانهٔ پدافند: رادار + فرماندهی + پرتابگرها. رادار که نابود شود، پرتابگرها کور می‌شوند. */
export class SamSystem {
  readonly coverage: CoverageMap; track = 0; sees = false; inRange = false; range = 0; gap = 2; private scan = 0; private lost = 0;
  readonly eye = new Vector3();
  constructor(private sim: Sim, readonly data: DefenseDef, readonly radar: GroundUnit, readonly command: GroundUnit | null, readonly launchers: GroundUnit[]) {
    this.eye.copy(radar.pos); this.eye.y += this.data.mast; this.coverage = new CoverageMap(sim.hf, this.eye);
  }
  get blind() { return !this.radar.alive || this.dark > 0; }
  /** قطع برق: تا این ثانیه‌ها تمام نشود رادار خاموش است */
  dark = 0;
  /** آیا هنوز رد هدف را داریم؟ (برای هدایت موشک در پرواز) */
  tracking() { return !this.blind && this.track > 0.25 && this.lost < this.data.loseTime; }

  step(dt: number) {
    const s = this.sim, p = s.player, D = this.data;
    for (const l of this.launchers) if (l.alive && l.rails < D.railCount && (l.reload -= dt) <= 0) { l.rails++; l.reload = D.reload / D.railCount; }
    if (this.dark > 0) this.dark -= dt; if (this.blind || !p.alive) { this.track = 0; this.sees = this.inRange = false; return; }
    if ((this.scan -= dt) <= 0) {
      this.scan = 0.2; const r = radarSees(this.eye, D.range1, p, s.hf);
      this.sees = r.visible; this.inRange = r.inRange; this.range = r.range;
    }
    if (this.sees) { this.lost = 0; this.track = Math.min(1, this.track + dt / (D.trackTime * (1.7 - s.diff.samAccuracy))); }
    else { this.lost += dt; if (this.lost > D.loseTime) this.track = Math.max(0, this.track - dt / 2.5); }

    this.gap -= dt * (!this.command || this.command.alive ? 1 : 0.5);
    const d = this.eye.distanceTo(p.pos);
    if (this.track < 1 || !this.sees || this.gap > 0 || d > D.maxEngage || d < D.minEngage) return;
    if (s.missiles.filter(m => m.typeId === D.missile && m.alive).length >= (s.diff.samAccuracy > 0.8 ? D.maxInFlight : 1)) return;
    const l = this.launchers.filter(x => x.alive && x.rails > 0).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
    if (!l) return;
    l.rails--; l.reload = D.reload / D.railCount; this.gap = D.salvoGap * (1.8 - s.diff.samAccuracy);
    dir.copy(p.pos).sub(l.pos).normalize(); dir.y = Math.max(dir.y, 0.35); dir.normalize(); l.aim.copy(dir);
    pos.copy(l.pos); pos.y += 3.4; vel.copy(dir).multiplyScalar(45);
    s.launch(createMissile(D.missile, 'enemy', l, p, pos, vel, dir, s.rng));
  }
}
