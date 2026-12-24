import type { AIRCRAFT } from './aircraft';
/**
 * سازگاری واقعی سلاح و سکو. این جدول «قانون» است: فروشگاه، چیدن مهمات و شلیک همه از canCarry می‌پرسند.
 * ready: در این نسخه ساخته شده. بقیه از حالا ثبت شده‌اند تا مراحل بعد بر اساس همین منطق اضافه شوند.
 */
export interface Weapon { name: string; kind: 'gun' | 'aam-ir' | 'aam-radar' | 'agm' | 'arm' | 'ashm' | 'bomb' | 'bunker' | 'cruise' | 'ballistic' | 'hypersonic'; massKg: number; platforms: string[]; nations: string[]; ready?: boolean; effect?: Effect }
/** اثر ویژه. submunitions: چند سرجنگی که در releaseM متری هدف جدا می‌شوند؛ blackout: قطع برق در شعاع و زمان داده‌شده، تقریباً بدون تخریب. اعداد در مقیاس بازی‌اند. */
export type Effect = { type: 'submunitions'; count: number; releaseM: number; spreadM: number } | { type: 'blackout'; radiusM: number; seconds: number } | { type: 'penetrate'; meters: number };
export const ARSENAL: Record<string, Weapon> = {
  aim9x: { name: 'AIM-9X', kind: 'aam-ir', massKg: 85, platforms: ['f35', 'f22', 'f16', 'fa18e', 'f15e'], nations: ['US', 'NATO'], ready: true },
  r73: { name: 'R-73', kind: 'aam-ir', massKg: 105, platforms: ['mig29', 'su35', 'su25', 'su24', 'yak130'], nations: ['RU', 'IR'], ready: true },
  spear3: { name: 'SPEAR 3', kind: 'agm', massKg: 100, platforms: ['f35', 'typhoon'], nations: ['NATO'], ready: true },
  aim120: { name: 'AIM-120', kind: 'aam-radar', massKg: 160, platforms: ['f35', 'f22', 'f16', 'fa18e', 'f15e', 'typhoon'], nations: ['US', 'NATO'] },
  aim54: { name: 'AIM-54', kind: 'aam-radar', massKg: 470, platforms: ['f14'], nations: ['IR', 'US'] },
  meteor: { name: 'متئور', kind: 'aam-radar', massKg: 190, platforms: ['rafale', 'typhoon'], nations: ['NATO'] },
  agm88: { name: 'AGM-88', kind: 'arm', massKg: 360, platforms: ['f16', 'fa18e'], nations: ['US', 'NATO'] },
  gbu12: { name: 'GBU-12', kind: 'bomb', massKg: 230, platforms: ['f35', 'f16', 'fa18e', 'f15e', 'a10', 'b52'], nations: ['US', 'NATO'] },
  gbu31: { name: 'GBU-31', kind: 'bomb', massKg: 925, platforms: ['f35', 'f16', 'fa18e', 'f15e', 'b52', 'b1b', 'b2'], nations: ['US', 'NATO'] },
  gbu39: { name: 'GBU-39', kind: 'bomb', massKg: 130, platforms: ['f35', 'f22', 'f16', 'f15e'], nations: ['US', 'NATO'] },
  gbu28: { name: 'GBU-28', kind: 'bunker', massKg: 2130, platforms: ['f15e', 'b2'], nations: ['US'], effect: { type: 'penetrate', meters: 30 } },
  gbu57: { name: 'GBU-57', kind: 'bunker', massKg: 12300, platforms: ['b2'], nations: ['US'], effect: { type: 'penetrate', meters: 60 } },
  tomahawk: { name: 'تاماهاک', kind: 'cruise', massKg: 1300, platforms: ['destroyer', 'submarine'], nations: ['US'] },
  stormshadow: { name: 'استورم‌شادو', kind: 'cruise', massKg: 1300, platforms: ['rafale', 'typhoon', 'su24'], nations: ['NATO'] },
  soumar: { name: 'سومار', kind: 'cruise', massKg: 1700, platforms: ['tel'], nations: ['IR'] },
  noor: { name: 'نور', kind: 'ashm', massKg: 715, platforms: ['coastal', 'boat', 'mi17'], nations: ['IR'] },
  fateh110: { name: 'فاتح-۱۱۰', kind: 'ballistic', massKg: 3450, platforms: ['tel'], nations: ['IR'] },
  zolfaghar: { name: 'ذوالفقار', kind: 'ballistic', massKg: 4600, platforms: ['tel'], nations: ['IR'] },
  kheibarshekan: { name: 'خیبرشکن', kind: 'ballistic', massKg: 6300, platforms: ['tel'], nations: ['IR'] },
  kheibar: { name: 'خیبر (خرمشهر-۴)', kind: 'ballistic', massKg: 20000, platforms: ['tel'], nations: ['IR'] },
  fattah: { name: 'فتاح', kind: 'hypersonic', massKg: 4100, platforms: ['tel'], nations: ['IR'] },
  khorramshahr_mw: { name: 'خرمشهر چندسرجنگی', kind: 'ballistic', massKg: 20000, platforms: ['tel'], nations: ['IR'], effect: { type: 'submunitions', count: 8, releaseM: 7000, spreadM: 900 } },
  blackout: { name: 'بمب گرافیتی', kind: 'bomb', massKg: 450, platforms: ['f15e', 'fa18e', 'b2', 'b52'], nations: ['US'], effect: { type: 'blackout', radiusM: 2500, seconds: 420 } },
  iskander: { name: 'اسکندر', kind: 'ballistic', massKg: 3800, platforms: ['tel'], nations: ['RU'] },
  kinzhal: { name: 'کینژال', kind: 'hypersonic', massKg: 4300, platforms: ['mig31'], nations: ['RU'] },
};
export const canCarry = (platform: string, weapon: string) => ARSENAL[weapon]?.platforms.includes(platform) ?? false;
/** آرایش‌های آمادهٔ F-35: پنهان‌کاری در برابر تعداد موشک */
export const LOADOUTS: Record<string, { name: string; hint: string; external: number; internal: number; agm: number }> = {
  stealth: { name: 'پنهان‌کار', hint: '۴ موشک هوایی و ۸ موشک زمینی، همه داخل محفظه. رادار از فاصلهٔ خیلی کمتری تو را می‌بیند.', external: 0, internal: 4, agm: 8 },
  heavy: { name: 'سنگین', hint: '۸ موشک هوایی و ۱۰ موشک زمینی. چهار موشک زیر بال، هواپیما را برای رادار آشکارتر می‌کند.', external: 4, internal: 4, agm: 10 },
};
export type AircraftKey = keyof typeof AIRCRAFT;
