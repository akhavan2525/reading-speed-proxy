import { Quaternion, Vector3 } from 'three';
import { MISSION, SCORE, type SiteDef } from '../data/mission';
import { BLACKOUT_FLIGHT, RECON, STRIKE_WEAPONS, strikeBudget, type LauncherDef, type ReconId, type StrikeTargetDef, type StrikeWeapon, type StrikeWeaponId } from '../data/strike';
import { clamp, lerp, smooth, v3 } from '../core/math';
import { detectRange } from './radar';
import { newId, type GroundUnit } from './entities';
import type { SamSystem } from './sam';
import type { Sim } from './sim';

const d = new Vector3(), e = new Vector3(), NEG = new Vector3(0, 0, -1), N = 120;
/** یک موج از یک سکو به یک هدف */
export interface Salvo { id: number; launcher: string; weapon: StrikeWeaponId; count: number; target: string; delay: number; /** دور زدن: ۱- از غرب، ۰ مستقیم، ۱ از شرق */ side: -1 | 0 | 1 }
export interface Path { pts: Vector3[]; T: number; arc: boolean }
export interface Shot {
  id: number; own: boolean; weapon: StrikeWeaponId | 'sam'; data: StrikeWeapon | null; name: string; path: Path | null; t: number; pos: Vector3; ppos: Vector3; vel: Vector3; quat: Quaternion; alive: boolean;
  aim: GroundUnit | null; end: Vector3; target: string; launcher: string; seen: number; hidden: number; /** موشک‌های پدافند که دنبالش‌اند */ chased: number; warhead: boolean; scale: number;
  prey: Shot | null; speed: number; fate: '' | 'hit' | 'shot' | 'miss';
}
export interface LogLine { t: number; text: string; kind: 'own' | 'foe' | 'info' }
export type TargetState = 'whole' | 'hurt' | 'dead' | 'dark';
/** آنچه از حمله به پرواز می‌رسد؛ برای تکرار فقطِ پرواز هم نگه داشته می‌شود */
export interface StrikeOutcome { hp: number[]; dark: boolean; budget: number; waves: number; fired: number; lost: number }

/** نقطهٔ مسیر در کسر t (۰ تا ۱) */
export function along(p: Path, t: number, out: Vector3) { const k = clamp(t) * (p.pts.length - 1), i = Math.min(p.pts.length - 2, Math.floor(k)); return out.lerpVectors(p.pts[i], p.pts[i + 1], k - i); }

/** منطق اتاق جنگ: شناسایی، طرح، پرتاب، رهگیری و اصابت. مثل Sim هیچ وابستگی به تصویر ندارد. */
export class Strike {
  readonly def = MISSION.strike!; salvos: Salvo[] = []; budget: number; readonly full: number; seen = new Set<string>(); scans: { x: number; z: number; r: number; t: number }[] = [];
  time = 0; running = false; shots: Shot[] = []; log: LogLine[] = []; dark = false; waves = 0; fired = 0; lost = 0; private queue: { at: number; s: Salvo; i: number }[] = []; private quiet = 0; private guns = new Map<GroundUnit, number>(); private gaps = new Map<SamSystem, number>(); private nextId = 1; private hits = 0;
  constructor(readonly sim: Sim) { this.full = this.budget = strikeBudget(sim.diff.skill); for (const t of this.def.targets) if (t.known) this.seen.add(t.id); }

  // ---------- هدف و سکو
  target(id: string): StrikeTargetDef { return this.def.targets.find(t => t.id === id)!; } launcher(id: string): LauncherDef { return this.def.launchers.find(l => l.id === id)!; }
  site(t: StrikeTargetDef): SiteDef { return MISSION.sites[t.site]; }
  units(t: StrikeTargetDef) { return this.sim.ground.filter(g => g.site === t.site); }
  state(t: StrikeTargetDef): TargetState { const u = this.units(t), main = u.filter(g => g.tag); return main.every(g => !g.alive) ? 'dead' : t.id === 'power' && this.dark ? 'dark' : u.some(g => !g.alive || g.hp < g.maxHp) ? 'hurt' : 'whole'; }
  /** مرکز هدف روی نقشه؛ تا شناسایی نشده وسط محدودهٔ مشکوک */
  center(t: StrikeTargetDef, out = v3()) { const s = this.seen.has(t.id) || !t.suspect ? this.site(t) : t.suspect; return out.set(s.x, this.sim.hf.ground(s.x, s.z), s.z); }

  // ---------- شناسایی
  recon(kind: ReconId, x: number, z: number): { ok: boolean; found: StrikeTargetDef[] } {
    const R = RECON[kind]; if (this.budget < R.cost + this.cost()) return { ok: false, found: [] }; this.budget -= R.cost; this.scans.push({ x, z, r: R.radius, t: 0 });
    const found = this.def.targets.filter(t => !this.seen.has(t.id) && Math.hypot(this.site(t).x - x, this.site(t).z - z) < R.radius); for (const t of found) this.seen.add(t.id); for (const t of this.def.targets) if (Math.hypot(this.site(t).x - x, this.site(t).z - z) < R.radius) this.detail.add(t.id); return { ok: true, found };
  }
  /** سایت‌هایی که پدافندشان هم شمرده شده */
  detail = new Set<string>();
  private spotted(site: number) { const t = this.def.targets.find(q => q.site === site)!; return this.detail.has(t.id) || t.id === 'hawk'; }

  // ---------- طرح
  cost(except?: Salvo) { return this.salvos.reduce((c, s) => c + (s === except ? 0 : STRIKE_WEAPONS[s.weapon].cost * s.count), 0); }
  get left() { return this.budget - this.cost(); }
  add(): Salvo | null {
    const T = this.def.targets.filter(t => this.seen.has(t.id)), l = this.def.launchers, last = this.salvos[this.salvos.length - 1], s: Salvo = last ? { ...last, id: this.nextId++, count: 1 } : { id: this.nextId++, launcher: l[0].id, weapon: l[0].weapons[0], count: 4, target: T[0].id, delay: 0, side: 0 };
    s.count = Math.min(s.count, Math.floor(this.left / STRIKE_WEAPONS[s.weapon].cost)); if (s.count < 1) { s.launcher = l.find(q => q.weapons.includes('drone'))!.id; s.weapon = 'drone'; s.count = Math.min(1, Math.floor(this.left / STRIKE_WEAPONS.drone.cost)); if (s.count < 1) return null; } this.salvos.push(s); return s;
  }
  remove(s: Salvo) { this.salvos = this.salvos.filter(q => q !== s); }
  maxCount(s: Salvo) { const W = STRIKE_WEAPONS[s.weapon]; return Math.min(W.max, Math.floor((this.budget - this.cost(s)) / W.cost)); }
  private paths = new Map<string, Path>();
  /** مسیر: پروازهای پست از روی زمین واقعی بالا و پایین می‌روند؛ بالستیک قوس است */
  path(s: Salvo, lane = 0): Path {
    const key = [s.launcher, s.weapon, s.target, s.side, lane, s.weapon === 'drone' ? s.count : 0, s.weapon === 'multi' ? '' : this.aimKey(s, lane)].join(); let p = this.paths.get(key); if (p) return p;
    const L = this.launcher(s.launcher), W = STRIKE_WEAPONS[s.weapon], hf = this.sim.hf, aim = this.aimUnit(s, lane), to = aim ? aim.pos.clone() : this.center(this.target(s.target)), from = v3(L.x, hf.ground(L.x, L.z) + 4, L.z), dist = Math.hypot(to.x - from.x, to.z - from.z), pts: Vector3[] = [];
    if (W.path === 'arc') { const H = clamp(dist * 0.6, 7000, 11500); for (let i = 0; i <= N; i++) { const u = i / N; pts.push(v3(lerp(from.x, to.x, u), lerp(from.y, to.y, u) + 4 * H * u * (1 - u), lerp(from.z, to.z, u))); } p = { pts, T: 30 + dist / 700, arc: true }; }
    else {
      const rx = -(to.z - from.z) / dist, rz = (to.x - from.x) / dist, off = s.side * -Math.min(5200, dist * 0.36), spread = (lane - 1.5) * 85;                         // راستای عمود بر مسیر؛ شرق سمت x مثبت است
      const sg = Math.sign(rx) || 1; for (let i = 0; i <= N; i++) { const u = i / N, b = 4 * u * (1 - u), w = -off * sg * b + spread * Math.sin(u * Math.PI); pts.push(v3(lerp(from.x, to.x, u) + rx * w, 0, lerp(from.z, to.z, u) + rz * w)); }
      for (let i = 0; i <= N; i++) { let g = 0; for (let k = -2; k <= 2; k++) { const j = clamp(i + k * 0.4, 0, N), a = pts[Math.floor(j)], b = pts[Math.min(N, Math.floor(j) + 1)], f = j - Math.floor(j); g = Math.max(g, hf.ground(lerp(a.x, b.x, f), lerp(a.z, b.z, f))); } pts[i].y = g + W.agl * smooth(0, 0.05, i / N); }
      let len = 0; const slope = W.speed < 200 ? 0.3 : 0.42; for (let i = 1; i <= N; i++) pts[i].y = Math.max(pts[i].y, pts[i - 1].y - slope * flat(pts[i], pts[i - 1])); for (let i = N - 1; i >= 0; i--) pts[i].y = Math.max(pts[i].y, pts[i + 1].y - slope * flat(pts[i], pts[i + 1]));
      for (let k = 0; k < 2; k++) for (let i = 1; i < N; i++) pts[i].y = Math.max(pts[i].y, (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4);
      pts[0].copy(from); pts[N].copy(to); if (W.blackout) pts[N].y += 140; for (let i = 1; i <= N; i++) len += pts[i].distanceTo(pts[i - 1]); p = { pts, T: len / W.speed, arc: false };
    }
    if (this.paths.size > 200) this.paths.clear(); this.paths.set(key, p); return p;
  }
  private aimKey(s: Salvo, i: number) { return this.aimUnit(s, i)?.id ?? 0; }
  /** هر موشک موج سراغ کدام قطعهٔ هدف می‌رود: اول چیزهای اصلی، بعد پدافندش. پهپادها دوتا دوتا */
  private aimUnit(s: Salvo, i: number): GroundUnit | null {
    const u = this.units(this.target(s.target)).filter(g => g.alive), main = u.filter(g => g.tag), rest = u.filter(g => !g.tag).sort((a, b) => RANK[a.role] - RANK[b.role]), W = STRIKE_WEAPONS[s.weapon]; if (W.blackout) return main[0] ?? u[0] ?? null;
    const o = s.weapon === 'drone' ? [...main, ...main, ...rest] : [...main, ...rest]; return o.length ? o[(s.weapon === 'drone' ? Math.max(0, s.count - 1 - i) : i) % o.length] : null;   // پهپادهای جلویی طعمه‌اند؛ آخری‌ها سراغ هدف اصلی می‌روند
  }
  /** چند ثانیه از مسیر زیر دید رادارهای شناخته‌شده است؛ برای رنگ مسیر روی نقشه، نقطه‌به‌نقطه */
  exposure(s: Salvo): { seen: boolean[]; sec: number } {
    const p = this.path(s), W = STRIKE_WEAPONS[s.weapon], R = this.sim.sams.filter(q => q.radar.alive && this.spotted(q.radar.site)), seen: boolean[] = []; let n = 0;
    for (let i = 0; i <= N; i += 2) { const on = R.some(q => this.sees(q, p.pts[i], W)); seen.push(on, on); if (on) n++; } return { seen, sec: n / (N / 2 + 1) * p.T };
  }
  private sees(q: SamSystem, p: Vector3, W: { rcs: number; path: string }) { const r = Math.min(q.data.maxEngage * 1.25, detectRange(q.data.range1, W.rcs)); return q.eye.distanceToSquared(p) < r * r && this.sim.hf.clear(q.eye.x, q.eye.y, q.eye.z, p.x, p.y + 4, p.z); }
  arrive(s: Salvo) { return s.delay + this.path(s).T; }
  /** زمان پرتاب‌ها طوری عوض می‌شود که همه با هم برسند؛ پهپادها چند ثانیه زودتر */
  sync() { if (!this.salvos.length) return; const T = Math.max(...this.salvos.map(s => this.path(s).T + (s.weapon === 'drone' ? 14 : s.weapon === 'graphite' ? 24 : 0))); for (const s of this.salvos) s.delay = Math.round(T - this.path(s).T - (s.weapon === 'drone' ? 14 : s.weapon === 'graphite' ? 24 : 0)); const m = Math.min(...this.salvos.map(s => s.delay)); for (const s of this.salvos) s.delay -= m; }

  // ---------- اجرا
  fire() {
    this.budget -= this.cost(); this.time = 0; this.running = true; this.waves++; this.quiet = 0; this.shots = []; this.log = []; this.queue = this.salvos.flatMap(s => Array.from({ length: s.count }, (_, i) => ({ at: 1.5 + s.delay + i * STRIKE_WEAPONS[s.weapon].gap, s: { ...s }, i }))).sort((a, b) => a.at - b.at); this.gaps.clear();
    if (this.dark && this.powerUp()) this.dark = false; for (const q of this.sim.sams) for (const l of q.launchers) l.rails = q.data.railCount; this.salvos = []; this.say(this.queue.length.toLocaleString('fa-IR') + ' پرتابه در نوبت شلیک', 'info');
  }
  private powerUp() { return this.units(this.target('power')).some(g => g.role === 'power' && g.alive); }
  /** ثانیه تا شلیک بعدی این سکو با این پرتابه؛ سکو از پیش بلند می‌شود */
  next(launcher: string, drone: boolean, heavy: boolean) { const q = this.queue.find(e => e.s.launcher === launcher && (e.s.weapon === 'drone') === drone && (drone || (e.s.weapon === 'multi') === heavy)); return q ? q.at - this.time : 99; }
  get total() { return this.queue.length + this.shots.filter(s => s.own).length; }
  private say(text: string, kind: LogLine['kind']) { this.log.unshift({ t: this.time, text, kind }); this.log.length = Math.min(this.log.length, 40); }
  private shot(o: Partial<Shot> & { pos: Vector3 }): Shot { const s: Shot = { id: newId(), own: true, weapon: 'drone', data: null, name: '', path: null, t: 0, ppos: o.pos.clone(), vel: v3(0, 1, 0), quat: new Quaternion(), alive: true, aim: null, end: o.pos.clone(), target: '', launcher: '', seen: 0, hidden: 0, chased: 0, warhead: false, scale: 1, prey: null, speed: 0, fate: '', ...o }; this.shots.push(s); return s; }
  private launch(s: Salvo, i: number) {
    const W = STRIKE_WEAPONS[s.weapon], p = this.path(s, i), aim = this.aimUnit(s, i), a = this.sim.rng() * 6.28, m = W.cep * Math.sqrt(-2 * Math.log(1 - this.sim.rng() * 0.95)) * 0.7; this.fired++;
    const q = this.shot({ pos: p.pts[0].clone(), weapon: s.weapon, data: W, name: W.name, path: p, aim, target: s.target, launcher: s.launcher }); q.end.set(p.pts[N].x + Math.cos(a) * m, p.pts[N].y, p.pts[N].z + Math.sin(a) * m); d.copy(p.pts[2]).sub(p.pts[0]).normalize(); q.quat.setFromUnitVectors(NEG, d); q.vel.copy(d);
    this.sim.bus.emit('strike-launch', { shot: q }); if (!i) this.say(`${W.name} از ${this.launcher(s.launcher).name} بلند شد`, 'own');
  }
  step(dt: number) {
    if (!this.running) return; const S = this.sim; this.time += dt; S.time += dt;
    while (this.queue.length && this.queue[0].at <= this.time) { const q = this.queue.shift()!; this.launch(q.s, q.i); }
    for (const s of this.shots) if (s.alive) { s.ppos.copy(s.pos); if (s.own) this.fly(s, dt); else this.chase(s, dt); }
    for (const q of S.sams) this.defend(q, dt); this.flak(dt); S.stepBullets(dt); this.shots = this.shots.filter(s => s.alive);
    if (!this.queue.length && !this.shots.length) { if ((this.quiet += dt) > 3) { this.running = false; S.bus.emit('strike-done', {}); } }
  }
  /** زمان مانده تا هدف */
  tti(s: Shot) { return s.path ? s.path.T * (1 - s.t) : 0; }
  private fly(s: Shot, dt: number) {
    const p = s.path!, W = s.data!; s.t += dt / p.T; const u = p.arc ? Math.pow(clamp(s.t), 1.55) : s.t; along(p, u, s.pos); const k = smooth(s.warhead ? 0.74 : 0.86, 1, u); s.pos.x += (s.end.x - p.pts[N].x) * k; s.pos.z += (s.end.z - p.pts[N].z) * k;
    s.vel.copy(s.pos).sub(s.ppos).divideScalar(dt); if (s.vel.lengthSq() > 1) s.quat.slerp(q0.setFromUnitVectors(NEG, d.copy(s.vel).normalize()), 1 - Math.exp(-dt * 9)); s.speed = s.vel.length();
    if (W.warheads && !s.warhead && u > 0.74) { this.split(s, u); return; }
    if (s.t >= 1 || (u > 0.5 && s.pos.y < this.sim.hf.ground(s.pos.x, s.pos.z))) this.arrived(s);
  }
  private split(s: Shot, u: number) {
    s.alive = false; const W = s.data!, T = this.target(s.target), all = this.units(T).filter(g => g.alive), order = [...all.filter(g => g.tag), ...all.filter(g => !g.tag).sort((a, b) => RANK[a.role] - RANK[b.role])]; this.sim.bus.emit('explosion', { pos: s.pos.clone(), vel: s.vel.clone(), kind: 'fizzle' }); this.say(`سرجنگی‌ها بالای ${T.name} جدا شدند`, 'own');
    for (let i = 0; i < W.warheads!; i++) { const aim = order.length ? order[i % order.length] : null, a = this.sim.rng() * 6.28, r = W.cep * Math.sqrt(-2 * Math.log(1 - this.sim.rng() * 0.95)) * 0.8, c = aim ? aim.pos : this.center(T, e), q = this.shot({ pos: s.pos.clone(), weapon: s.weapon, data: W, name: 'سرجنگی', path: s.path, t: s.t, aim, target: s.target, launcher: s.launcher, warhead: true, scale: 0.35 }); q.end.set(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r); q.end.y = this.sim.hf.ground(q.end.x, q.end.z); q.quat.copy(s.quat); q.vel.copy(s.vel); q.seen = s.seen; if (!i) this.sim.bus.emit('strike-split', { from: s, to: q }); }
  }
  private arrived(s: Shot) {
    s.alive = false; s.fate = 'hit'; const S = this.sim, W = s.data!, T = this.target(s.target);
    if (W.blackout) { this.dark = true; S.bus.emit('strike-hit', { shot: s }); S.bus.emit('explosion', { pos: s.pos.clone(), vel: v3(), kind: 'fizzle' }); S.bus.emit('blackout', {}); this.say('برق قطع شد؛ رادارهای دشمن خاموش‌اند', 'own'); return; }
    s.pos.y = S.hf.ground(s.pos.x, s.pos.z) + 1; const before = this.units(T).filter(g => g.alive).length, civ = S.stats.civilians, was = this.state(T); S.bus.emit('explosion', { pos: s.pos.clone(), vel: v3(), kind: s.warhead ? 'heavy' : W.damage > 200 ? 'big' : 'ground' });
    for (const g of S.ground) if (g.alive) { const r = Math.max(0, Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z) - g.radius * 0.6); if (r < W.blast) S.hurtGround(g, W.damage * (1 - 0.7 * r / W.blast)); }
    for (const q of S.buildings) if (q.hp > 0 && Math.hypot(q.x - s.pos.x, q.z - s.pos.z) < W.blast * 0.7 + Math.max(q.w, q.d) / 2) S.hurtBuilding(q, W.damage);
    const n = before - this.units(T).filter(g => g.alive).length; this.hits++; S.bus.emit('strike-hit', { shot: s, killed: n, first: this.hits === 1 }); const gone = this.state(T) === 'dead'; if (!gone || was !== 'dead') this.say(gone ? `${T.name} نابود شد` : n ? `${s.name} به ${T.name} خورد؛ ${n > 1 ? 'چند بخشش' : 'یک بخشش'} نابود شد` : `${s.name} نزدیک ${T.name} خورد`, 'own'); if (S.stats.civilians > civ) this.say('خانه‌های مردم آسیب دید', 'foe');
  }
  private down(s: Shot, by: string) { s.alive = false; s.fate = 'shot'; this.lost++; this.sim.bus.emit('explosion', { pos: s.pos.clone(), vel: s.vel.clone().multiplyScalar(0.4), kind: 'air' }); this.sim.bus.emit('strike-lost', { shot: s }); this.say(`${s.name} را ${by} زد`, 'foe'); }

  // ---------- پدافند دشمن
  private power(q: SamSystem) { return q.radar.alive && !this.dark; }
  private defend(q: SamSystem, dt: number) {
    const S = this.sim, D = q.data, skill = S.diff.samAccuracy; for (const l of q.launchers) if (l.alive && l.rails < D.railCount && (l.reload -= dt) <= 0) { l.rails++; l.reload = RELOAD; }
    if (!this.power(q)) { q.track = 0; return; } let gap = (this.gaps.get(q) ?? 0) - dt, best: Shot | null = null, bs = -1e9;
    for (const s of this.shots) { if (!s.own || !s.alive) continue; const r = q.eye.distanceTo(s.pos); if (r > D.maxEngage * 1.25) continue; if (((Math.floor(this.time * 60) + s.id) % 12) === 0) s.hidden = this.sees(q, s.pos, s.data!) ? 0 : s.hidden + 0.2; if (s.hidden > 0.3) { s.seen = Math.max(0, s.seen - dt * 0.4); continue; } s.seen += dt;
      if (s.seen < D.trackTime * (2.3 - skill * 1.2) || r > D.maxEngage * (s.data!.path === 'arc' ? 0.95 : 0.72) || r < 400 || s.chased > (skill > 0.8 ? 1 : 0) || (s.data!.path === 'arc' && s.pos.y > 8800)) continue; const w = -this.tti(s) - s.chased * 26 + (skill > 0.8 && s.weapon !== 'drone' ? 12 : 0); if (w > bs) { bs = w; best = s; } }
    q.track = best ? 1 : Math.max(0, q.track - dt); q.sees = !!best;
    if (gap <= 0 && best && this.shots.filter(s => !s.own && s.alive && s.name === D.name).length < D.maxInFlight + (skill > 0.8 ? 1 : 0)) {
      const l = q.launchers.filter(x => x.alive && x.rails > 0).sort((a, b) => a.pos.distanceToSquared(best!.pos) - b.pos.distanceToSquared(best!.pos))[0];
      if (l) { l.rails--; if (l.reload <= 0) l.reload = RELOAD; gap = D.salvoGap * (1.7 - skill) * (q.command && !q.command.alive ? 1.8 : 0.62); best.chased++; const m = this.shot({ pos: l.pos.clone().setY(l.pos.y + 3), own: false, weapon: 'sam', name: D.name, prey: best, scale: 1 }); m.vel.copy(best.pos).sub(l.pos).normalize(); m.vel.y = Math.max(m.vel.y, 0.45); m.vel.normalize(); l.aim.copy(m.vel); m.quat.setFromUnitVectors(NEG, m.vel); S.bus.emit('strike-sam', { shot: m }); }
    }
    this.gaps.set(q, gap);
  }
  private chase(m: Shot, dt: number) {
    const p = m.prey!; m.t += dt; m.speed = Math.min(880, 60 + m.t * 420); if (!p.alive || m.t > 22) { m.alive = false; this.sim.bus.emit('explosion', { pos: m.pos.clone(), vel: v3(), kind: 'fizzle' }); if (p.alive) p.chased--; return; }
    const r = d.copy(p.pos).sub(m.pos).length(), ti = r / (m.speed + p.speed * 0.4); d.copy(p.pos).addScaledVector(p.vel, Math.min(ti, 6)).sub(m.pos).normalize(); e.copy(m.vel).normalize().lerp(d, 1 - Math.exp(-dt * (1.2 + m.t * 1.6))).normalize(); m.vel.copy(e).multiplyScalar(m.speed); m.pos.addScaledVector(m.vel, dt); m.quat.setFromUnitVectors(NEG, e); const g = this.sim.hf.ground(m.pos.x, m.pos.z) + 3; if (m.pos.y < g) m.pos.y = g;
    if (r > Math.max(26, (m.speed + p.speed) * dt * 1.4)) return; m.alive = false; p.chased--; const skill = this.sim.diff.samAccuracy, W = p.data!, pk = W.pk * (p.warhead ? 0.55 : 1) * lerp(0.3, 1.08, skill) * (p.hidden > 0.3 ? 0.25 : 1);
    if (this.sim.rng() < pk) this.down(p, 'موشک ' + m.name); else { this.sim.bus.emit('explosion', { pos: m.pos.clone(), vel: v3(), kind: 'air' }); this.say(`موشک ${m.name} به ${p.name} نخورد`, 'info'); }
  }
  private flak(dt: number) {
    const S = this.sim, skill = S.diff.samAccuracy * (this.dark ? 0.35 : 1); for (const u of S.ground) {
      if (!u.alive || u.role !== 'aaa') continue; let best: Shot | null = null, bd = GUN_REACH; for (const s of this.shots) if (s.own && s.alive && s.data!.flak) { const r = s.pos.distanceTo(u.pos); if (r < bd) { bd = r; best = s; } } if (!best) continue;
      d.copy(best.pos).addScaledVector(best.vel, bd / 1000).sub(u.pos); d.y += bd * bd * 4.9e-6; d.normalize(); u.aim.lerp(d, 1 - Math.exp(-dt * 5)).normalize(); let t = (this.guns.get(u) ?? 0) + dt; if (t > 2.2) t = 0; this.guns.set(u, t);
      if (t < 1.2 && Math.floor(t * 9) !== Math.floor((t - dt) * 9)) { e.copy(u.pos); e.y += 1.6; e.addScaledVector(u.aim, 3); S.shoot('aaa35', e, u.aim, 'enemy'); } if (S.rng() < best.data!.flak * skill * dt * (1.4 - bd / GUN_REACH)) this.down(best, 'ضدهوایی');
    }
  }

  // ---------- رسیدن به پرواز
  outcome(): StrikeOutcome { return { hp: this.sim.ground.map(g => g.alive ? g.hp : 0), dark: this.dark, budget: this.budget, waves: this.waves, fired: this.fired, lost: this.lost }; }
  /** تکرار پرواز با همان نتیجهٔ حمله */
  restore(o: StrikeOutcome) { this.sim.ground.forEach((g, i) => { g.hp = o.hp[i]; if (g.hp <= 0 && g.alive) { g.alive = false; this.sim.stats.groundScore += g.score; this.sim.bus.emit('unit-lost', { g }); } }); this.dark = o.dark; this.budget = o.budget; this.waves = o.waves; this.fired = o.fired; this.lost = o.lost; if (this.dark) this.sim.bus.emit('blackout', {}); }
  dead(id: string) { return this.state(this.target(id)) === 'dead'; }
  /** اثر حمله روی پرواز */
  beginFlight() {
    const S = this.sim, off = this.dead('power') ? 1e9 : this.dark ? BLACKOUT_FLIGHT : 0; S.time = 0; S.bullets.forEach(b => { b.alive = false; }); for (const q of S.sams) { q.dark = off; q.track = 0; q.sees = false; for (const l of q.launchers) { l.rails = q.data.railCount; l.reload = 0; } } S.flak.dark = off;
    S.patrol(this.dead('field') ? Math.floor(S.diff.enemies / 2) : S.diff.enemies); S.director.strikeRows = [['هدف‌هایی که موشک خواباند', this.def.targets.filter(t => t.id !== 'power' && this.dead(t.id)).length * SCORE.strikeTarget + (this.dark ? SCORE.strikeTarget : 0)], ['بودجهٔ مانده', this.budget * SCORE.budget]]; S.director.begin(this.dead('hq'));
  }
}
/** پر کردن دوبارهٔ هر ریل پرتابگر وسط حمله کند است؛ برای همین طعمه‌ها موشک دشمن را تمام می‌کنند */
const RELOAD = 34, GUN_REACH = 1900, q0 = new Quaternion(), flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z), RANK: Record<string, number> = { radar: 0, launcher: 1, command: 2, aaa: 3, tank: 4, depot: 0, tower: 0, truck: 5, hangar: 0, power: 0 };
