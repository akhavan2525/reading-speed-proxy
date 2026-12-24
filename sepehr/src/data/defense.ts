export const DEFENSE = {
  hawk: {
    name: 'هاوک', missile: 'hawk',
    // برد کشف برای هدفی با سطح مقطع ۱ متر مربع. برد واقعی = range1 × (rcs)^¼
    range1: 21000, maxEngage: 12500, mast: 14, trackTime: 3.2, loseTime: 1.6,
    salvoGap: 7, reload: 16, railCount: 3, maxInFlight: 2,
    parts: {
      radar: { name: 'رادار هاوک', hp: 95, radius: 9, height: 12, heat: 0.7, score: 400 },
      command: { name: 'مرکز فرماندهی', hp: 90, radius: 9, height: 5, heat: 0.5, score: 200 },
      launcher: { name: 'پرتابگر هاوک', hp: 65, radius: 7, height: 4, heat: 0.45, score: 150 },
    },
  },
};
export const STRUCTURES = {
  depot: { name: 'انبار مهمات', hp: 110, radius: 13, height: 8, heat: 0.45, score: 300 },
  tank: { name: 'مخزن سوخت', hp: 40, radius: 9, height: 9, heat: 0.4, score: 80 },
};
