export interface PartDef { name: string; hp: number; radius: number; height: number; heat: number; score: number }
/** برد کشف برای هدفی با سطح مقطع ۱ متر مربع است. برد واقعی = range1 × (rcs)^¼ */
export interface DefenseDef { name: string; missile: string; range1: number; maxEngage: number; minEngage: number; mast: number; trackTime: number; loseTime: number; salvoGap: number; reload: number; railCount: number; maxInFlight: number; parts: { radar: PartDef; command: PartDef; launcher: PartDef } }
export const DEFENSE: Record<'hawk' | 'crotale', DefenseDef> = {
  hawk: {
    name: 'هاوک', missile: 'hawk', range1: 21000, maxEngage: 12500, minEngage: 1100, mast: 14, trackTime: 3.2, loseTime: 1.6,
    salvoGap: 7, reload: 16, railCount: 3, maxInFlight: 2,
    parts: {
      radar: { name: 'رادار هاوک', hp: 95, radius: 9, height: 12, heat: 0.7, score: 400 },
      command: { name: 'مرکز فرماندهی', hp: 90, radius: 9, height: 5, heat: 0.5, score: 200 },
      launcher: { name: 'پرتابگر هاوک', hp: 65, radius: 7, height: 4, heat: 0.45, score: 150 },
    },
  },
  // کوتاه‌برد و چابک: دیر می‌بیند ولی زود شلیک می‌کند
  crotale: {
    name: 'کروتال', missile: 'crotale', range1: 13500, maxEngage: 7200, minEngage: 700, mast: 6, trackTime: 2.4, loseTime: 1.3,
    salvoGap: 6, reload: 18, railCount: 4, maxInFlight: 2,
    parts: {
      radar: { name: 'رادار کروتال', hp: 80, radius: 7, height: 5, heat: 0.7, score: 300 },
      command: { name: 'مرکز فرماندهی', hp: 90, radius: 9, height: 5, heat: 0.5, score: 200 },
      launcher: { name: 'پرتابگر کروتال', hp: 65, radius: 6, height: 4, heat: 0.5, score: 150 },
    },
  },
};
export const STRUCTURES = {
  depot: { name: 'انبار مهمات', hp: 110, radius: 13, height: 8, heat: 0.45, score: 300 },
  tank: { name: 'مخزن سوخت', hp: 40, radius: 9, height: 9, heat: 0.4, score: 80 },
  truck: { name: 'کامیون سایه', hp: 34, radius: 6, height: 4, heat: 0.65, score: 90 },
  spaag: { name: 'ضدهوایی خودکششی', hp: 48, radius: 6, height: 4, heat: 0.7, score: 150 },
  hangar: { name: 'آشیانهٔ جنگنده', hp: 120, radius: 15, height: 10, heat: 0.45, score: 300 },
  power: { name: 'نیروگاه برق', hp: 160, radius: 20, height: 14, heat: 0.7, score: 0 },
  tower: { name: 'برج فرمان سایه', hp: 210, radius: 13, height: 58, heat: 0.45, score: 500 },
  aaa: { name: 'ضدهوایی ۳۵ میلی‌متری', hp: 45, radius: 6, height: 3, heat: 0.5, score: 120 },
};
/** توپ ضدهوایی: برد کم، رگبار کوتاه، پیش‌بینی مسیر. خطای نشانه‌روی با سختی کم می‌شود. */
export const FLAK = { gun: 'aaa35', range: 3300, burst: 1.5, pause: 1.7, slew: 1.4, error: 0.036 };
