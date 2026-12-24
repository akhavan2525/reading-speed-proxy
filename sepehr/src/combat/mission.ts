import { MISSION, SCORE, type StageDef } from '../data/mission';
import type { GroundUnit } from './entities';
import type { Sim } from './sim';

/** پیشرفت مأموریت از روی داده: مراحل، اتفاق غیرمنتظره، برد و باخت. فقط وضعیت شبیه‌سازی را می‌خواند. */
export class MissionDirector {
  private i = 0; done: Record<string, boolean> = {}; bonus = false; aceTimer = -1; aceSpawned = false; boundsTimer = 0;
  private said = new Set<string>(); private wasSeen = false; private highT = 0; private seenT = 0;
  constructor(private sim: Sim) {}
  get def(): StageDef { return MISSION.stages[Math.min(this.i, MISSION.stages.length - 1)]; }
  get stage() { return this.def.id; }
  say(key: string, vars?: Record<string, unknown>, once = true) {
    if (once && this.said.has(key)) return; this.said.add(key); key = MISSION.lines?.[key] ?? key; this.sim.bus.emit('radio', { key, vars });
  }
  /** هدف‌های زندهٔ یک مرحله، نزدیک‌ترین اول */
  targets(id = this.stage): GroundUnit[] { const p = this.sim.player.pos; return this.sim.ground.filter(g => g.alive && g.tag === id).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p)); }
  private complete() { const s = this.def, n = MISSION.stages[++this.i]; this.done[s.id] = true; this.sim.bus.emit('stage', { done: s.id, next: n?.id }); if (n?.say) this.say(n.say); }

  /** پایان حملهٔ موشکی و شروع پرواز: مرحله‌هایی که موشک انجام داده بی‌صدا رد می‌شوند */
  begin(noAce: boolean) {
    const M = MISSION.stages; this.done[M[this.i].id] = true; this.i++; if (noAce) this.aceSpawned = true;
    while (this.def.kind === 'destroy' && !this.targets().length) { this.done[this.def.id] = true; this.i++; } this.next = this.def.say ?? '';
  }
  private next = '';
  /** رد خودکار: پرواز را خلبان خودکار برده */
  auto = false; strikeRows: [string, number][] = [];

  goal(): { text: string; left: number; pos: { x: number; y: number; z: number } | null } {
    const s = this.sim, D = this.def;
    if (D.kind === 'reach') {                                                 // نقطهٔ بعدی دره
      const V = MISSION.terrain.valley, p = s.player.pos, wp = V.find(w => w[1] < p.z - 700) ?? V[V.length - 1];
      return { text: D.text, left: 0, pos: { x: wp[0], y: wp[2] + 260, z: wp[1] } };
    }
    if (D.kind === 'destroy') { const T = this.targets(); return { text: D.text, left: T.length, pos: T[0]?.pos ?? null }; }
    if (D.kind === 'air') { const n = s.enemies().length; return { text: n ? D.text : 'منتظر بمان؛ رادار دارد می‌گردد', left: n, pos: null }; }
    return { text: D.text, left: 0, pos: { x: MISSION.exit.x, y: 700, z: MISSION.exit.z } };
  }

  step(dt: number) {
    const s = this.sim, p = s.player, M = MISSION, site = M.sites[0];
    if (s.status !== 'play') return;
    const dSite = Math.hypot(p.pos.x - site.x, p.pos.z - site.z);
    if (this.def.kind === 'strike') return; if (s.time > 1.5) this.say('start'); if (this.next && s.time > 6) { this.say(this.next); this.next = ''; }
    if (this.i === 0) {
      if (p.pos.z < M.start.z - 7500 && s.agl(p) < 500) this.say('valley');
      this.highT = s.agl(p) > 900 && p.pos.z < M.start.z - 3500 ? this.highT + dt : 0; if (this.highT > 5) this.say('high');
    }
    // کار مرحله‌های بعد اگر زودتر انجام شده باشد حساب است
    const D = this.def;
    if (D.kind === 'reach' && (dSite < M.siteApproach || !this.targets(M.stages[1].id).length)) this.complete();
    else if (D.kind === 'destroy' && !this.targets().length) this.complete();
    else if (D.kind === 'air' && this.aceSpawned && !s.enemies().length) this.complete();
    else if (D.kind === 'exit' && Math.hypot(p.pos.x - M.exit.x, p.pos.z - M.exit.z) < M.exit.r) { this.complete(); this.say('win'); s.finish('win'); return; }

    const T = s.threat, seen = !!T && T.track >= 1;
    if (seen && !this.wasSeen && s.time - this.seenT > 15) { this.say('seen', undefined, false); this.seenT = s.time; }
    if (!seen && this.wasSeen && T && !T.blind && s.time - this.seenT > 4) this.say('hidden');
    this.wasSeen = seen; if (!this.said.has('flak') && s.flak.firing) this.say('flak');

    // گشتی‌ها با دیده شدن، نزدیک شدن یا نابودی رادار خبردار می‌شوند
    if (!s.alerted && ((this.i > 1 && !M.strike) || seen || dSite < 6500)) { s.alerted = true; const n = s.enemies().length; if (n) this.say('bandits', { n }); }
    if (this.def.kind === 'air' && !this.aceSpawned) {
      if (this.aceTimer < 0) this.aceTimer = s.enemies().length === 0 ? 4 : M.reinforcement.delay;
      this.aceTimer -= dt;
      if (this.aceTimer <= 0) { this.aceSpawned = true; s.spawnAce(); this.say('ace'); }
    }
    if (!this.bonus && s.flak.total && !s.flak.left) { this.bonus = true; this.say('bonus'); }
    if (M.convoy) { const L = s.convoyLeft; if (L < 2200) this.say('convoyNear'); if (L <= 0) { s.finish('lose', 'convoy'); return; } }
    if (s.diff.limited && p.fuel < p.type.fuel * 0.22) this.say('fuel');

    if (Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) > M.bounds) {
      if (this.boundsTimer === 0) this.say('bounds', undefined, false);
      if ((this.boundsTimer += dt) > 25) { p.lastHitBy = 'bounds'; s.finish('lose', 'bounds'); }
    } else this.boundsTimer = 0;
  }
  result() {
    const s = this.sim, k = s.stats, rows: [string, number][] = [];
    const add = (n: string, v: number) => { if (v) rows.push([n, Math.round(v)]); };
    add('جنگنده‌های سرنگون‌شده', k.airKills * SCORE.air + k.aceKills * SCORE.ace);
    add('هدف‌های زمینی', k.groundScore);
    for (const [n, v] of this.strikeRows) add(n, v);
    if (this.bonus) add('هدف فرعی: ضدهوایی‌ها', SCORE.bonus);
    if (s.status === 'win') {
      add('کامل کردن مأموریت', SCORE.complete);
      if (k.damageTaken < 1) add('بدون آسیب', SCORE.noDamage);
    }
    const acc = k.shots ? k.hits / k.shots : 0;
    if (k.shots > 20) add('دقت توپ', SCORE.accuracy * Math.min(1, acc * 5));
    add('آسیب به غیرنظامیان', k.civilians * SCORE.civilian);
    const raw = rows.reduce((t, r) => t + r[1], 0);
    if (this.auto && s.status === 'win') add('سهم خلبان خودکار', -(raw * (1 - SCORE.autopilot)));
    return { rows, accuracy: acc, reward: s.diff.reward, total: Math.max(0, Math.round(raw * (this.auto ? SCORE.autopilot : 1) * s.diff.reward / 10) * 10) };
  }
}
