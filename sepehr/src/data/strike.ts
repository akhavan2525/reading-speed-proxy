// حملهٔ موشکی: سلاح‌ها، سکوهای خودی، هدف‌ها و شناسایی. اعداد در مقیاس بازی‌اند.
export type StrikeWeaponId = 'drone' | 'cruise' | 'multi' | 'graphite';
export interface StrikeWeapon {
  name: string; short: string; hint: string; cost: number; max: number; path: 'low' | 'arc';
  /** سرعت پرواز پست (متر بر ثانیه)، ارتفاع از زمین، سطح مقطع راداری */
  speed: number; agl: number; rcs: number;
  /** شانس خوردن با هر موشک پدافند، و خطر در هر ثانیه زیر آتش توپ */
  pk: number; flak: number; damage: number; blast: number; cep: number; gap: number; warheads?: number; blackout?: boolean; length: number;
}
export const STRIKE_WEAPONS: Record<StrikeWeaponId, StrikeWeapon> = {
  drone: { name: 'پهپاد آرش', short: 'پهپاد', hint: 'ارزان و کند. پدافند را سرگرم می‌کند تا موشکش تمام شود؛ به هدف نرم هم می‌زند.', cost: 3, max: 8, path: 'low', speed: 125, agl: 150, rcs: 0.16, pk: 0.72, flak: 0.022, damage: 70, blast: 22, cep: 5, gap: 1.6, length: 3.4 },
  cruise: { name: 'کروز سومار', short: 'کروز', hint: 'چسبیده به زمین می‌رود. اگر پشت کوه بماند رادار نمی‌بیندش. دقیق است و هر هدفی را می‌خواباند.', cost: 13, max: 4, path: 'low', speed: 265, agl: 55, rcs: 0.1, pk: 0.5, flak: 0.013, damage: 280, blast: 42, cep: 4, gap: 2.2, length: 6.5 },
  multi: { name: 'خرمشهر چندسرجنگی', short: 'بالستیک', hint: 'از بالای جو می‌آید و نزدیک هدف شش سرجنگی می‌شود. زدنش سخت است، ولی کنار خانه‌های مردم خطر دارد.', cost: 32, max: 2, path: 'arc', speed: 0, agl: 0, rcs: 0.25, pk: 0.36, flak: 0, damage: 180, blast: 42, cep: 15, gap: 3, warheads: 6, length: 11 },
  graphite: { name: 'سومار گرافیتی', short: 'خاموشی', hint: 'رشته‌های کربنی روی نیروگاه می‌ریزد و برق را قطع می‌کند. چیزی منفجر نمی‌شود، ولی رادارها کور می‌شوند.', cost: 17, max: 2, path: 'low', speed: 265, agl: 55, rcs: 0.1, pk: 0.5, flak: 0.013, damage: 0, blast: 0, cep: 10, gap: 2.2, blackout: true, length: 6.5 },
};
export interface LauncherDef { id: string; name: string; x: number; z: number; heading: number; weapons: StrikeWeaponId[] }
export interface StrikeTargetDef {
  id: string; name: string; site: number;
  /** جایش از اول معلوم است؟ وگرنه فقط یک محدودهٔ مشکوک روی نقشه می‌آید */
  known: boolean; suspect?: { x: number; z: number; r: number };
  /** اگر با موشک زده شود، پرواز بعدش چه فرقی می‌کند */
  effect: string; ifLeft: string; must?: boolean;
}
export interface StrikeDef { launchers: LauncherDef[]; targets: StrikeTargetDef[]; view: { x: number; z: number; yaw: number; pitch: number; dist: number }; runway?: { x: number; z: number; l: number; w: number; heading: number } }
export const RECON = {
  sat: { name: 'ماهواره', cost: 12, radius: 3400, hint: 'یک محدودهٔ بزرگ را یک‌باره نشان می‌دهد.' },
  uav: { name: 'پهپاد شناسایی', cost: 4, radius: 1500, hint: 'ارزان است ولی فقط یک نقطه را می‌بیند.' },
};
export type ReconId = keyof typeof RECON;
/** بودجهٔ حمله با سختی کم می‌شود */
export const strikeBudget = (skill: number) => Math.round((138 - skill * 58) / 2) * 2;
/** سه سکانس قطع برق: تا آخر همان موج و این مقدار از پرواز (ثانیه) */
export const BLACKOUT_FLIGHT = 210;
