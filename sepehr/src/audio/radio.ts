import type { Audio } from './audio';
import type { Hud } from '../ui/hud';
import type { Settings } from '../core/save';
import type { Sim } from '../combat/sim';
import { RADIO } from '../data/text';
import { CHATTER } from '../data/text_en';
import { fill } from '../ui/format';

interface Msg { who: string; text: string; voice: string; foreign: boolean; urgent: boolean; ttl: number }
const URGENT = new Set(['missileAir', 'missileSam', 'civilian']);
/** صف رادیو: پیام‌ها روی هم نمی‌افتند. هشدار موشک پیام جاری را قطع می‌کند و شنود دشمن فقط در سکوت پخش می‌شود. */
export class Radio {
  private q: Msg[] = []; private busy = 0; private gap = 6; private last = new Map<string, number>(); private t = 0;
  constructor(private audio: Audio, private hud: Hud, private s: Settings) {}
  say(key: string, vars?: Record<string, unknown>) {
    const [who, text] = (RADIO as Record<string, string[]>)[key], m: Msg = { who, text: fill(text, vars as never), voice: this.s.radioLang === 'en' ? 'en_' + key : key, foreign: false, urgent: URGENT.has(key), ttl: 5 };
    if (m.urgent) { this.q = this.q.filter(x => !x.foreign); this.play(m); } else { this.q = this.q.filter(x => !x.foreign); this.q.push(m); }
  }
  /** یکی از چند پیام؛ هر پیام دست‌کم ۲۵ ثانیه تکرار نمی‌شود */
  overhear(...keys: string[]) {
    if (!this.s.chatter || this.gap > 0 || this.q.length) return; const k = keys.filter(x => this.t - (this.last.get(x) ?? -99) > 25)[0]; if (!k) return; this.last.set(k, this.t); const [, who, , fa] = CHATTER[k];
    this.q.push({ who: 'شنود ' + who, text: fa, voice: 'x_' + k, foreign: true, urgent: false, ttl: 2.2 }); this.gap = 5;
  }
  private play(m: Msg) { this.hud.say(m.who, m.text); this.busy = Math.max(1.4, this.audio.radio(m.voice, m.foreign)) + (m.foreign ? 0.2 : 0.35); }
  step(dt: number) { this.t += dt; this.gap -= dt; this.tick(); if ((this.busy -= dt) > 0) { for (const m of this.q) m.ttl -= m.foreign ? dt : dt * 0.4; this.q = this.q.filter(m => m.ttl > 0); return; } const m = this.q.shift(); if (m) this.play(m); }
  wire(sim: Sim) {
    const b = sim.bus, foe = () => sim.enemies().filter(e => e.alive);
    b.on('radio', ({ key, vars }) => { this.say(key, vars); if (key === 'hidden') this.later(3, 'lost'); if (key === 'bandits') this.later(4, 'spot', 'spot2'); });
    b.on('launch', ({ m }) => { if (m.typeId === 'hawk') this.overhear('samLaunch'); else if (m.owner !== sim.player) (m.owner as { ace?: boolean })?.ace ? this.overhear('aceFox', 'fox') : this.overhear('fox', 'fox2'); });
    b.on('decoy', ({ d }) => { if (d.side !== 'own' && !d.chaff) this.overhear('evade', 'evade2'); }); b.on('shot', ({ p }) => { if (p !== sim.player && !p.ace) this.overhear('guns'); });
    b.on('dodged', ({ m }) => { if (m.typeId === 'hawk') return; (m.owner as { ace?: boolean })?.ace ? this.overhear('aceMiss') : this.overhear('missed'); }); b.on('damage', ({ p }) => { if (p.ace && p.hp > 0) this.overhear('aceHurt'); });
    b.on('kill', ({ p }) => { if (p !== sim.player && !p.ace && foe().length) this.later(2.5, 'down'); }); b.on('fled', () => this.overhear('flee')); b.on('spawn', () => this.later(5, 'ace')); b.on('unit-lost', ({ g }) => { if (g.role === 'radar' && foe().length) this.later(5, 'radarLost'); });
  }
  private pend: { at: number; keys: string[] }[] = [];
  private later(s: number, ...keys: string[]) { this.pend.push({ at: this.t + s, keys }); }
  private tick() { this.pend = this.pend.filter(p => { if (this.t < p.at) return true; if (this.t > p.at + 6) return false; if (this.busy > 0 || this.q.length) return true; this.gap = 0; this.overhear(...p.keys); return false; }); }
}
