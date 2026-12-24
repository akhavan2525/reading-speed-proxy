/** مولد تصادفی با دانهٔ مشخص (mulberry32) تا هر مأموریت قابل تکرار باشد */
export interface Rng { (): number; range(lo: number, hi: number): number; pick<T>(a: T[]): T; sign(): number }
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const r = (() => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.sign = () => r() < 0.5 ? -1 : 1;
  return r;
}
