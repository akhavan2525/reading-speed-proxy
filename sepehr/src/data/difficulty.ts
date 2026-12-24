// سختی بیشتر یعنی دشمن باهوش‌تر، نه جان بیشتر.
export interface Difficulty { name: string; skill: number; enemies: number; samAccuracy: number; damage: number; aimAssist: number; physics: string; limited: boolean; reward: number }
export const DIFFICULTY: Record<string, Difficulty> = {
  easy: { name: 'آسان', skill: 0.2, enemies: 1, samAccuracy: 0.45, damage: 0.45, aimAssist: 0.8, physics: 'easy', limited: false, reward: 0.7 },
  normal: { name: 'معمولی', skill: 0.48, enemies: 2, samAccuracy: 0.7, damage: 0.6, aimAssist: 0.45, physics: 'easy', limited: true, reward: 1 },
  hard: { name: 'سخت', skill: 0.75, enemies: 3, samAccuracy: 0.88, damage: 1, aimAssist: 0.15, physics: 'easy', limited: true, reward: 1.4 },
  nightmare: { name: 'کابوس', skill: 1, enemies: 4, samAccuracy: 1, damage: 1.3, aimAssist: 0, physics: 'sim', limited: true, reward: 2 },
};
// [کلید، نام، کمینه، بیشینه، گام]
export const CUSTOM_SLIDERS: [keyof Difficulty, string, number, number, number][] = [
  ['skill', 'مهارت خلبان‌های دشمن', 0, 1, 0.05],
  ['enemies', 'تعداد جنگنده‌های دشمن', 1, 4, 1],
  ['samAccuracy', 'دقت و واکنش پدافند', 0.2, 1, 0.05],
  ['damage', 'میزان آسیب به ما', 0.2, 1.6, 0.1],
  ['aimAssist', 'کمک هدف‌گیری', 0, 1, 0.05],
];
