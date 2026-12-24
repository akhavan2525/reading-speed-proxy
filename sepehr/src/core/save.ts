import type { NativeApi } from '../../electron/preload';
import { ACTIONS } from '../data/controls';
import { DIFFICULTY, type Difficulty } from '../data/difficulty';

const VERSION = 1; export const SLOTS = ['slot1', 'slot2', 'slot3'] as const; export type SlotName = (typeof SLOTS)[number];
export const native = (window as unknown as { sepehr: NativeApi }).sepehr;
/** تنظیمات دستگاه، مشترک بین همهٔ جاهای ذخیره */
export const defaultSettings = () => ({
  version: VERSION, lastSlot: '' as string, display: { mode: 'fullscreen', width: 1280, height: 720, render: 'native', fpsCap: 0 },
  quality: 'high', look: 'real' as 'real' | 'wire', bloom: true, autoScale: true, autoLock: true, shake: 1, flash: 1, colorblind: false, steering: 'aim', sensitivity: 1, invertY: false,
  radioLang: 'fa', chatter: true, volume: { master: 0.8, engine: 0.7, sfx: 0.9, music: 0.5, radio: 0.8 }, bindings: Object.fromEntries(ACTIONS.map(a => [a[0], [...a[2]]])) as Record<string, string[]>, pad: true,
});
/** پیشرفت بازیکن در یک جای ذخیره. بخش‌های مراحل بعد (نقشه، آشیانه، داستان) همین‌جا اضافه می‌شوند. */
export const newProfile = () => ({ version: VERSION, created: Date.now(), playTime: 0, difficulty: 'normal', custom: { ...DIFFICULTY.normal } as Difficulty, scheme: 'ice', paint: 'f35', mood: 'day', realIntro: true, mission: 'zagros-gate', missions: {} as Record<string, number>, points: 1500, records: { flights: 0, wins: 0, airKills: 0, best: 0 }, log: [] as { at: number; win: boolean; score: number; time: number; difficulty: string }[] });
export type Settings = ReturnType<typeof defaultSettings>; export type Profile = ReturnType<typeof newProfile>;
const isObj = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o);
/** کلیدهای ناشناخته نگه داشته می‌شوند و کلیدهای تازه مقدار پیش‌فرض می‌گیرند؛ پس ذخیرهٔ قدیمی خراب نمی‌شود */
export function merge<T>(base: T, extra: unknown): T { if (!isObj(extra)) return base; const b = base as Record<string, unknown>; for (const k of Object.keys(extra)) { if (k === '__proto__') continue; const e = extra[k]; if (isObj(b[k]) && isObj(e)) merge(b[k], e); else if (b[k] === undefined || (e !== null && typeof e === typeof b[k] && Array.isArray(e) === Array.isArray(b[k]))) b[k] = e; } return base; }
function migrate(d: unknown) { /* نسخهٔ بعد: if (d.version < 2) … */ if (isObj(d)) { d.version = VERSION; if ('records' in d && !d.realIntro) { d.mood = 'day'; d.realIntro = true; } } return d; }

export interface SlotInfo { name: SlotName; profile: Profile | null; savedAt: number; recovered: boolean; broken: boolean }
export const store = {
  settings: defaultSettings(), slot: null as SlotName | null, profile: newProfile(), notice: '', onSaved: () => {}, onError: () => {},
  async load() { const r = await native.read('settings'); this.settings = merge(defaultSettings(), migrate(r.data)); if (r.recovered) this.notice = 'فایل تنظیمات خراب بود و از نسخهٔ پشتیبان برگشت.'; },
  async slots(): Promise<SlotInfo[]> { return Promise.all(SLOTS.map(async name => { const r = await native.read(name); return { name, profile: r.data ? merge(newProfile(), migrate(r.data)) : null, savedAt: r.savedAt, recovered: r.recovered, broken: r.broken }; })); },
  open(s: SlotInfo) { this.slot = s.name; this.profile = s.profile ?? newProfile(); this.settings.lastSlot = s.name; void this.saveSettings(); if (!s.profile) void this.saveProfile(); },
  async saveSettings() { try { await native.write('settings', this.settings); } catch { this.onError(); } },
  async saveProfile() { if (!this.slot) return; try { await native.write(this.slot, this.profile); this.onSaved(); } catch { this.onError(); } },
};
export const activeDifficulty = (p: Profile): Difficulty => p.difficulty === 'custom' ? { ...p.custom, name: 'سفارشی' } : DIFFICULTY[p.difficulty] ?? DIFFICULTY.normal;
