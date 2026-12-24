import { MISSION } from '../data/mission';
import { SCORE } from '../data/mission';

import type { Sim } from './sim';

export type StageId = 'ingress' | 'sead' | 'air' | 'egress';
/** پیشرفت مأموریت: مراحل، اتفاق غیرمنتظره، برد و باخت. فقط وضعیت شبیه‌سازی را می‌خواند. */
export class MissionDirector {
  stage: StageId = 'ingress'; done: Record<string, boolean> = {}; depot = false; aceTimer = -1; aceSpawned = false; boundsTimer = 0;
  private said = new Set<string>(); private wasSeen = false; private highT = 0; private seenT = 0;
  constructor(private sim: Sim) {}
  say(key: string, vars?: Record<string, unknown>, once = true) {
    if (once && this.said.has(key)) return; this.said.add(key); this.sim.bus.emit('radio', { key, vars });
  }
  complete(s: StageId, next?: StageId) { this.done[s] = true; if (next) this.stage = next; this.sim.bus.emit('stage', { done: s, next }); }

  goal(): { text: string; pos: { x: number; y: number; z: number } | null } {
    const s = this.sim;
    if (this.stage === 'ingress' || this.stage === 'sead') {
      const radar = s.ground.find(g => g.role === 'radar');
      if (this.stage === 'sead') return { text: 'رادار هاوک را نابود کن', pos: radar?.pos ?? null };
      // نقطهٔ بعدی دره
      const V = MISSION.terrain.valley, p = s.player.pos;
      const wp = V.find(w => w[1] < p.z - 700) ?? V[V.length - 1];
      return { text: 'از دره به سامانه نزدیک شو', pos: { x: wp[0], y: wp[2] + 260, z: wp[1] } };
    }
    if (this.stage === 'air') { const n = s.enemies().length; return { text: n ? 'جنگنده‌های دشمن را بزن' : 'منتظر بمان؛ رادار دارد می‌گردد', pos: null }; }
    return { text: 'از دهانهٔ دره خارج شو', pos: { x: MISSION.exit.x, y: 700, z: MISSION.exit.z } };
  }

  step(dt: number) {
    const s = this.sim, p = s.player, site = MISSION.site;
    if (s.status !== 'play') return;
    const dSite = Math.hypot(p.pos.x - site.x, p.pos.z - site.z);
    if (s.time > 1.5) this.say('start');
    if (this.stage === 'ingress') {
      if (p.pos.z < 9000 && s.agl(p) < 500) this.say('valley');
      this.highT = s.agl(p) > 900 && p.pos.z < 13000 ? this.highT + dt : 0; if (this.highT > 5) this.say('high');
      if (dSite < MISSION.siteApproach) { this.complete('ingress', 'sead'); this.say('approach'); }
    }
    const radar = s.ground.find(g => g.role === 'radar');
    if (!this.done.sead && radar && !radar.alive) {
      if (!this.done.ingress) this.complete('ingress', 'sead');
      this.complete('sead', 'air'); this.say('radarDown');
    }
    const seen = s.sam.track >= 1;
    if (seen && !this.wasSeen && s.time - this.seenT > 15) { this.say('seen', undefined, false); this.seenT = s.time; }
    if (!seen && this.wasSeen && radar?.alive && s.time - this.seenT > 4) this.say('hidden');
    this.wasSeen = seen;

    // گشتی‌ها با دیده شدن، نزدیک شدن یا نابودی رادار خبردار می‌شوند
    if (!s.alerted && (this.done.sead || seen || dSite < 6500)) { s.alerted = true; const n = s.enemies().length; if (n) this.say('bandits', { n }); }
    if (this.done.sead && !this.aceSpawned) {
      if (this.aceTimer < 0) this.aceTimer = s.enemies().length === 0 ? 4 : MISSION.reinforcement.delay;
      this.aceTimer -= dt;
      if (this.aceTimer <= 0) { this.aceSpawned = true; s.spawnAce(); this.say('ace'); }
    }
    if (this.stage === 'air' && this.aceSpawned && s.enemies().length === 0) { this.complete('air', 'egress'); this.say('airClear'); }
    if (this.stage === 'egress' && Math.hypot(p.pos.x - MISSION.exit.x, p.pos.z - MISSION.exit.z) < MISSION.exit.r) { this.complete('egress'); this.say('win'); s.finish('win'); }
    const depot = s.ground.find(g => g.role === 'depot');
    if (!this.depot && depot && !depot.alive) { this.depot = true; this.say('depot'); }
    if (s.diff.limited && p.fuel < p.type.fuel * 0.22) this.say('fuel');

    if (Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) > MISSION.bounds) {
      if (this.boundsTimer === 0) this.say('bounds', undefined, false);
      if ((this.boundsTimer += dt) > 25) { p.lastHitBy = 'bounds'; s.finish('lose', 'bounds'); }
    } else this.boundsTimer = 0;
  }
  result() {
    const s = this.sim, k = s.stats, rows: [string, number][] = [];
    const add = (n: string, v: number) => { if (v) rows.push([n, Math.round(v)]); };
    add('جنگنده‌های سرنگون‌شده', k.airKills * SCORE.air + k.aceKills * SCORE.ace);
    add('هدف‌های زمینی', k.groundScore);
    if (s.status === 'win') {
      add('کامل کردن مأموریت', SCORE.complete);
      if (k.damageTaken < 1) add('بدون آسیب', SCORE.noDamage);
    }
    const acc = k.shots ? k.hits / k.shots : 0;
    if (k.shots > 20) add('دقت توپ', SCORE.accuracy * Math.min(1, acc * 5));
    add('آسیب به غیرنظامیان', k.civilians * SCORE.civilian);
    const raw = rows.reduce((t, r) => t + r[1], 0);
    return { rows, accuracy: acc, reward: s.diff.reward, total: Math.max(0, Math.round(raw * s.diff.reward / 10) * 10) };
  }
}
