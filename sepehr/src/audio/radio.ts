import type { Audio } from './audio';
import type { Hud } from '../ui/hud';
import type { Settings } from '../core/save';
import type { Sim } from '../combat/sim';
import { RADIO, plain } from '../data/text';
import { BANTER, CHATTER, type When } from '../data/text_en';
import { MISSION } from '../data/mission';
import { fill } from '../ui/format';

interface Msg { who: string; text: string; voice: string; foreign: boolean; extra: boolean; urgent: boolean; ttl: number }
const URGENT = new Set(['missileAir', 'missileSam', 'missileCrotale', 'civilian', 'convoyNear']), FOE: Record<string, string> = { two: 'سایه ۲', three: 'سایه ۳', lead: 'رهبر سایه', sam: 'پدافند سایه' };
/** نسخه‌ها و گفت‌وگوهایی که در پروازهای قبلی همین اجرا شنیده شده؛ تا تکراری نشود */
const heard = new Set<string>(), lastPick = new Map<string, number>();
/** صف رادیو: پیام‌ها روی هم نمی‌افتند. هشدار موشک پیام جاری را قطع می‌کند و گفت‌وگو و شنود فقط در سکوت پخش می‌شود. */
export class Radio {
  private q: Msg[] = []; private busy = 0; private gap = 6; private last = new Map<string, number>(); private t = 0; private talk = 9;
  constructor(private audio: Audio, private hud: Hud, private s: Settings) {}
  /** هر بار نسخه‌ای غیر از دفعهٔ قبل */
  private pick(key: string, n: number) { const p = lastPick.get(key), i = n < 2 ? 0 : p === undefined ? Math.floor(Math.random() * n) : (p + 1 + Math.floor(Math.random() * (n - 1))) % n; lastPick.set(key, i); return i; }
  say(key: string, vars?: Record<string, unknown>) {
    const [who, ...alts] = RADIO[key], i = this.pick(key, alts.length), m: Msg = { who, text: fill(plain(alts[i]), vars as never), voice: `${this.s.radioLang === 'en' ? 'en_' : ''}${key}_${i}`, foreign: false, extra: false, urgent: URGENT.has(key), ttl: 5 };
    this.q = this.q.filter(x => !x.extra); this.talk = Math.max(this.talk, 5); if (m.urgent) this.play(m); else this.q.push(m);
  }
  /** یکی از چند پیام؛ هر پیام دست‌کم ۲۵ ثانیه تکرار نمی‌شود */
  overhear(...keys: string[]) {
    if (!this.s.chatter || this.gap > 0 || this.q.length) return; const k = keys.filter(x => this.t - (this.last.get(x) ?? -99) > 25)[0]; if (!k) return; this.last.set(k, this.t); const [, who, alts] = CHATTER[k], i = this.pick('x_' + k, alts.length);
    this.q.push({ who: 'شنود ' + who, text: plain(alts[i][1]), voice: `x_${k}_${i}`, foreign: true, extra: true, urgent: false, ttl: 2.2 }); this.gap = 4;
  }
  /** گفت‌وگوی چندنفره وقتی رادیو چند ثانیه ساکت است */
  private chat(when: When) {
    const ok = BANTER.filter(b => b.when === when && (!b.mission || b.mission === MISSION.id) && (this.s.chatter || b.lines.every(l => !FOE[l[0]]))); let l = ok.filter(b => !heard.has(b.id)); if (!l.length) { if (when !== 'fight' && when !== 'ace') return; ok.forEach(b => heard.delete(b.id)); l = ok; } if (!l.length) return;
    const b = l[Math.floor(Math.random() * l.length)]; heard.add(b.id); b.lines.forEach(([who, fa], i) => { const foe = !!FOE[who]; this.q.push({ who: foe ? 'شنود ' + FOE[who] : who, text: plain(fa), voice: `${foe || this.s.radioLang === 'en' ? 'en_' : ''}b_${b.id}_${i}`, foreign: foe, extra: true, urgent: false, ttl: 30 }); }); this.gap = 3;
  }
  /** از اتاق جنگ تا کابین: پیام‌های مانده کنار می‌روند */
  flush() { this.q = []; this.busy = 0; }
  private play(m: Msg) { this.hud.say(m.who, m.text); this.busy = Math.max(1.4 + m.text.length * 0.02, this.audio.radio(m.voice, m.foreign)) + (m.extra ? 0.18 : 0.35); }
  step(dt: number) { this.t += dt; this.gap -= dt; this.tick(); if ((this.busy -= dt) > 0) { for (const m of this.q) m.ttl -= m.foreign ? dt : dt * 0.4; this.q = this.q.filter(m => m.ttl > 0); return; } const m = this.q.shift(); if (m) { this.play(m); return; }
    const s = this.sim; if (!s || s.status !== 'play' || s.director.def.kind === 'strike' || (this.talk -= dt) > 0 || s.threats().length) return; const foes = s.alerted ? s.enemies().filter(e => e.pos.distanceTo(s.player.pos) < 14000) : [], kind = s.director.def.kind;
    this.talk = foes.length ? 9 + Math.random() * 7 : 15 + Math.random() * 10; this.chat(foes.some(e => e.ace) ? 'ace' : foes.length ? 'fight' : kind === 'exit' ? 'egress' : kind === 'reach' ? 'cruise' : 'ground'); }
  private sim: Sim | null = null;
  wire(sim: Sim) {
    this.sim = sim; const b = sim.bus, foe = () => sim.enemies().filter(e => e.alive);
    b.on('radio', ({ key, vars }) => { this.say(key, vars); if (key === 'hidden') this.later(3, 'lost'); if (key === 'bandits') this.later(4, 'spot', 'spot2'); });
    b.on('launch', ({ m }) => { if (m.typeId === 'hawk' || m.typeId === 'crotale') this.overhear('samLaunch'); else if (m.owner !== sim.player) (m.owner as { ace?: boolean })?.ace ? this.overhear('aceFox', 'fox') : this.overhear('fox', 'fox2'); });
    b.on('decoy', ({ d }) => { if (d.side !== 'own' && !d.chaff) this.overhear('evade', 'evade2'); }); b.on('shot', ({ p }) => { if (p !== sim.player && !p.ace) this.overhear('guns'); });
    b.on('dodged', ({ m }) => { if (m.typeId === 'hawk' || m.typeId === 'crotale') return; (m.owner as { ace?: boolean })?.ace ? this.overhear('aceMiss') : this.overhear('missed'); }); b.on('damage', ({ p }) => { if (p.ace && p.hp > 0) this.overhear('aceHurt'); });
    b.on('kill', ({ p }) => { if (p !== sim.player && !p.ace && foe().length) this.later(2.5, 'down'); }); b.on('fled', () => this.overhear('flee')); b.on('spawn', () => this.later(5, 'ace')); b.on('unit-lost', ({ g }) => { if (g.role === 'radar' && foe().length) this.later(5, 'radarLost'); if (g.role === 'depot') this.later(3, 'boom'); }); b.on('radio', ({ key }) => { if (key === 'flak') this.later(3, 'flak'); });
  }
  private pend: { at: number; keys: string[] }[] = [];
  private later(s: number, ...keys: string[]) { this.pend.push({ at: this.t + s, keys }); }
  private tick() { this.pend = this.pend.filter(p => { if (this.t < p.at) return true; if (this.t > p.at + 6) return false; if (this.busy > 0 || this.q.length) return true; this.gap = 0; this.overhear(...p.keys); return false; }); }
}
