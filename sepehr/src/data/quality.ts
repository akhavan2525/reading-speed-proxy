// چهار سطح کیفیت. scale: نسبت وضوح رندر به وضوح انتخابی.
export interface Quality { name: string; scale: number; msaa: number; bloom: boolean; bloomScale: number; cells: number; split: number; view: number; trees: number; particles: number; trails: number; detail: number; fireball: number; clouds: number; tgp: [number, number]; tgpHz: number; townExtra: number; shadow: boolean }
export const QUALITY: Record<string, Quality> = {
  low: { name: 'پایین', scale: 0.8, msaa: 0, bloom: false, bloomScale: 0.5, cells: 32, split: 1.1, view: 26000, trees: 2500, particles: 5000, trails: 2500, detail: 0.75, fireball: 6, clouds: 24, tgp: [384, 288], tgpHz: 15, townExtra: 0, shadow: false },
  medium: { name: 'متوسط', scale: 1, msaa: 2, bloom: true, bloomScale: 0.5, cells: 64, split: 1.15, view: 36000, trees: 7000, particles: 10000, trails: 4500, detail: 1, fireball: 9, clouds: 40, tgp: [512, 384], tgpHz: 30, townExtra: 1, shadow: true },
  high: { name: 'بالا', scale: 1, msaa: 4, bloom: true, bloomScale: 0.5, cells: 64, split: 1.6, view: 50000, trees: 15000, particles: 20000, trails: 8000, detail: 1.35, fireball: 12, clouds: 64, tgp: [768, 576], tgpHz: 30, townExtra: 1, shadow: true },
  ultra: { name: 'خیلی بالا', scale: 1, msaa: 8, bloom: true, bloomScale: 1, cells: 128, split: 1.6, view: 70000, trees: 32000, particles: 40000, trails: 14000, detail: 1.8, fireball: 16, clouds: 96, tgp: [1024, 768], tgpHz: 60, townExtra: 1, shadow: true },
};
export const QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];
