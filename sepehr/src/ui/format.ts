const D = '۰۱۲۳۴۵۶۷۸۹';
/** عدد فارسی با جداکنندهٔ هزارگان */
export const fa = (v: number | string, digits = 0): string => { const s = typeof v === 'number' ? (Object.is(v, -0) ? 0 : v).toFixed(digits) : v; const [i, f] = s.split('.'); const g = typeof v === 'number' && Math.abs(v) >= 10000 ? i.replace(/\B(?=(\d{3})+$)/g, '٬') : i; return ((f !== undefined ? g + '٫' + f : g).replace(/-/, '−')).replace(/\d/g, d => D[+d]); };
export const km = (m: number) => m < 1000 ? `${fa(Math.round(m / 10) * 10)} متر` : `${fa(m / 1000, 1)} کیلومتر`;
export const clock = (s: number) => `${fa(String(Math.floor(s / 60)).padStart(2, '0'))}:${fa(String(Math.floor(s % 60)).padStart(2, '0'))}`;
export const fill = (t: string, v?: Record<string, unknown>) => t.replace(/\{(\w+)\}/g, (_, k) => { const x = v?.[k]; return typeof x === 'number' ? fa(x) : String(x ?? ''); });
