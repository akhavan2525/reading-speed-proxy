import type { Sim } from '../combat/sim';
import type { View } from '../render/view';
import type { PALETTE } from '../data/palette';
import { MISSION } from '../data/mission';
import { MISSILES, GUNS } from '../data/weapons';
import { PANEL } from '../render/cockpit';
import { fa, km } from './format';
import { clamp, heading, DEG } from '../core/math';

export const PAGES = ['map', 'tgp', 'stores', 'radar', 'systems'] as const; export type Page = (typeof PAGES)[number];
const TITLE: Record<Page, string> = { map: 'نقشهٔ تاکتیکی', tgp: 'دوربین هدف', stores: 'مهمات', radar: 'رادار', systems: 'سوخت و بدنه' };
const FONT = 'Vazirmatn, Tahoma, sans-serif', MAP = 640, SPAN = 52000;
/** نمایشگر سراسری: سه پنجره که هر کدام هر صفحه‌ای را نشان می‌دهد. همین canvas بافت مش کابین است. */
export class Panel {
  canvas = document.createElement('canvas'); ctx: CanvasRenderingContext2D; slots: Page[] = ['map', 'tgp', 'stores']; private map = document.createElement('canvas'); readonly W = PANEL.tw / 3; tgpRect: [number, number, number, number] | null = null;
  constructor(private sim: Sim, private view: View, private pal: typeof PALETTE) { this.canvas.width = PANEL.tw; this.canvas.height = PANEL.th; this.ctx = this.canvas.getContext('2d')!; this.drawMap(); }
  /** خطوط تراز از همان تابع ارتفاع بازی؛ یک بار ساخته می‌شود */
  private drawMap() {
    const N = MAP, c = this.map; c.width = c.height = N; const x = c.getContext('2d')!, im = x.createImageData(N, N), H = new Float32Array(N * N), hf = this.sim.hf; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = hf.height((i / N - 0.5) * SPAN, (j / N - 0.5) * SPAN);
    for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) { const k = j * N + i, h = H[k], lv = (v: number) => v <= 0 ? -1 : Math.floor(v / 240), edge = lv(h) !== lv(H[k - 1]) || lv(h) !== lv(H[k - N]), coast = (h <= 0) !== (H[k - 1] <= 0) || (h <= 0) !== (H[k - N] <= 0), t = clamp(h / 1600); let r = 4 + t * 14, g = 16 + t * 34, b = 18 + t * 26; if (h <= 0) { r = 4; g = 20; b = 40; } if (edge) { r = 24 + t * 90; g = 96 + t * 120; b = 80 + t * 90; } if (coast) { r = 60; g = 150; b = 220; } im.data.set([r, g, b, 255], k * 4); } x.putImageData(im, 0, 0);
  }
  cycle(i: number) { let k = PAGES.indexOf(this.slots[i]); do k = (k + 1) % PAGES.length; while (this.slots.includes(PAGES[k])); this.slots[i] = PAGES[k]; }
  get showsTgp() { return this.slots.includes('tgp'); }
  private text(s: string, x: number, y: number, size: number, col: string, al: CanvasTextAlign = 'center', w = 500) { const c = this.ctx; c.font = `${w} ${size}px ${FONT}`; c.fillStyle = col; c.textAlign = al; c.direction = 'rtl'; c.textBaseline = 'middle'; c.fillText(s, x, y); }

  draw() {
    const c = this.ctx, H = PANEL.th, W = this.W; c.clearRect(0, 0, PANEL.tw, H); this.tgpRect = null;
    this.slots.forEach((p, i) => { const x = i * W; c.save(); c.beginPath(); c.rect(x + 4, 0, W - 8, H); c.clip(); if (p !== 'tgp') { c.fillStyle = '#03090b'; c.fillRect(x, 0, W, H); } else { c.fillStyle = '#03090b'; c.fillRect(x, 0, W, 52); c.fillRect(x, H - 74, W, 74); }
      c.translate(x, 0); if (p === 'map') this.mapPage(W, H); else this[p](W, H); c.fillStyle = 'rgba(8,24,26,0.92)'; c.fillRect(0, 0, W, 50); this.text(TITLE[p], W - 20, 27, 29, this.pal.cockpit, 'right', 600); this.text(fa(i + 1), 28, 27, 26, '#7fa39a'); c.restore(); if (p === 'tgp') this.tgpRect = [(x + 4) / PANEL.tw, 74 / H, (W - 8) / PANEL.tw, (H - 126) / H]; });
    c.strokeStyle = '#1d4a48'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(clamp(i * W, 2, PANEL.tw - 2), 0); c.lineTo(clamp(i * W, 2, PANEL.tw - 2), H); c.stroke(); } c.strokeRect(1, 1, PANEL.tw - 2, H - 2);
  }
  /** نقشه رو به جلو. دایرهٔ سرخابی برد کشف رادار در همین لحظه است و سایهٔ کوه‌ها از آن بریده می‌شود. */
  private mapPage(W: number, H: number) {
    const c = this.ctx, s = this.sim, p = s.player, hd = heading(p.vel) * DEG, cx = W / 2, cy = H * 0.68, sc = H / 21000, X = (x: number) => (x - p.pos.x) * sc, Z = (z: number) => (z - p.pos.z) * sc; c.save(); c.translate(cx, cy); c.rotate(-hd); c.imageSmoothingEnabled = true; const k = SPAN * sc; c.drawImage(this.map, X(-SPAN / 2), Z(-SPAN / 2), k, k);
    for (const S of s.sams) { if (!S.radar.alive) continue; const E = S.eye, D = S.coverage.dist, n = S.coverage.rays; c.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.28318; c.lineTo(X(E.x + Math.sin(a) * D[i]), Z(E.z - Math.cos(a) * D[i])); } c.closePath(); c.fillStyle = 'rgba(255,79,163,0.2)'; c.fill(); c.strokeStyle = this.pal.danger; c.lineWidth = 2.5; c.stroke(); c.setLineDash([9, 9]); c.beginPath(); c.arc(X(E.x), Z(E.z), Math.min(S.data.maxEngage, S.range || 9000) * sc, 0, 6.3); c.stroke(); c.setLineDash([]); }
    c.strokeStyle = 'rgba(198,242,78,0.6)'; c.lineWidth = 3; c.setLineDash([4, 10]); c.beginPath(); MISSION.terrain.valley.forEach(v => c.lineTo(X(v[0]), Z(v[1]))); c.stroke(); c.setLineDash([]); const T = MISSION.town; c.strokeStyle = this.pal.city; c.lineWidth = 3; c.strokeRect(X(T.x) - 11, Z(T.z) - 11, 22, 22);
    for (const g of s.ground) { if (!g.alive || g.role === 'tank') continue; const r = g.role === 'radar' || g.role === 'tower' ? 12 : 6; if (g.role === 'aaa') { c.strokeStyle = this.pal.orange; c.lineWidth = 2; c.beginPath(); c.arc(X(g.pos.x), Z(g.pos.z), 5, 0, 6.3); c.stroke(); continue; } c.strokeStyle = c.fillStyle = this.pal.danger; c.beginPath(); c.moveTo(X(g.pos.x), Z(g.pos.z) - r); c.lineTo(X(g.pos.x) + r, Z(g.pos.z) + r); c.lineTo(X(g.pos.x) - r, Z(g.pos.z) + r); c.closePath(); if (g === p.target) c.fill(); else c.stroke(); }
    for (const e of s.contacts()) { c.save(); c.translate(X(e.pos.x), Z(e.pos.z)); c.rotate(heading(e.vel) * DEG); c.fillStyle = this.pal.enemy; c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(-10, 11); c.fill(); if (e === p.target) { c.strokeStyle = this.pal.cockpit; c.lineWidth = 3; c.strokeRect(-19, -19, 38, 38); } c.restore(); }
    for (const m of s.threats()) { c.fillStyle = this.pal.red; c.beginPath(); c.arc(X(m.pos.x), Z(m.pos.z), 6, 0, 6.3); c.fill(); } const g = s.director.goal().pos; if (g) { c.save(); c.translate(X(g.x), Z(g.z)); c.rotate(hd); c.strokeStyle = this.pal.cockpit; c.lineWidth = 3; c.strokeRect(-9, -9, 18, 18); c.restore(); } c.restore();
    c.strokeStyle = 'rgba(127,163,154,0.35)'; c.lineWidth = 1.5; for (const r of [5000, 10000]) { c.beginPath(); c.arc(cx, cy, r * sc, 0, 6.3); c.stroke(); this.text(fa(r / 1000), cx + r * sc * 0.72 + 12, cy - r * sc * 0.72, 22, '#7fa39a'); } c.fillStyle = this.pal.own; c.beginPath(); c.moveTo(cx, cy - 17); c.lineTo(cx + 12, cy + 13); c.lineTo(cx, cy + 6); c.lineTo(cx - 12, cy + 13); c.fill();
  }
  private tgp(W: number, H: number) {
    const c = this.ctx, T = this.view.tgp, p = this.sim.player, t = p.target, g = this.pal.cockpit, cy = 52 + (H - 126) / 2, cx = W / 2; c.strokeStyle = g; c.lineWidth = 2.5; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 16, cy); c.lineTo(cx + s * 70, cy); c.moveTo(cx, cy + s * 16); c.lineTo(cx, cy + s * 70); c.stroke(); }
    if (T.locked) { const b = 46; c.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(cx + sx * b, cy + sy * (b - 16)); c.lineTo(cx + sx * b, cy + sy * b); c.lineTo(cx + sx * (b - 16), cy + sy * b); } c.stroke(); }
    const cl = t?.alive ? -(t.vel.clone().sub(p.vel).dot(t.pos.clone().sub(p.pos).normalize())) : p.speed; const eta = cl > 20 ? T.dist / cl : 0; this.text(T.point ? 'نقطهٔ زمین' : t?.alive ? t.name : 'بدون هدف', W - 20, H - 50, 28, T.locked ? g : '#7fa39a', 'right', 600); this.text(km(T.dist), 20, H - 50, 28, g, 'left'); this.text(`${T.thermal ? 'حرارتی' : 'وایرفریم'}، ${fa([3, 8, 23][T.zoom])} برابر`, W - 20, H - 19, 23, '#a9c7bf', 'right'); this.text(eta && eta < 200 ? `رسیدن: ${fa(eta)} ثانیه` : '', 20, H - 19, 23, '#a9c7bf', 'left');
  }
  private stores(W: number, H: number) {
    const c = this.ctx, p = this.sim.player, g = this.pal.cockpit, M = MISSILES.aim9x, cx = W / 2; c.strokeStyle = '#6f8f96'; c.lineWidth = 2.5; c.beginPath(); for (const s of [1, -1]) { const L: [number, number][] = [[0, 78], [16, 110], [34, 165], [42, 185], [150, 262], [150, 288], [52, 290], [50, 312], [92, 350], [92, 366], [24, 356], [14, 372], [0, 372]]; L.forEach(([x, y], i) => i ? c.lineTo(cx + s * x, y) : c.moveTo(cx + s * x, y)); } c.stroke();
    const st: [number, number, boolean][] = [[-14, 215, p.internal > 0], [14, 215, p.internal > 1], [-14, 262, p.internal > 2], [14, 262, p.internal > 3], [-122, 262, p.external > 0], [122, 262, p.external > 1], [-88, 250, p.external > 2], [88, 250, p.external > 3]]; st.forEach(([x, y, on], i) => { if (i > 3 && this.sim.player.type.external && !on && p.external === 0 && !this.hadExternal) return; c.fillStyle = on ? g : 'transparent'; c.strokeStyle = on ? g : '#3c5558'; c.beginPath(); c.rect(cx + x - 5, y - 18, 10, 36); c.fill(); c.stroke(); }); if (p.external) this.hadExternal = true;
    if (p.bay > 0.05) this.text('محفظه باز است', cx, 78, 25, this.pal.danger, 'center', 600); const row = (y: number, a: string, b: string, col = g) => { this.text(a, W - 24, y, 28, '#cfe3dd', 'right'); this.text(b, 24, y, 30, col, 'left', 600); };
    row(400, M.name, fa(p.missiles), p.missiles ? g : this.pal.red); row(436, MISSILES.spear3.name, fa(p.agm), p.agm ? g : this.pal.red); row(472, `توپ ${GUNS.gau22.name}`, p.gunLocked ? 'داغ شده' : fa(p.rounds), p.rounds < 60 || p.gunLocked ? this.pal.orange : g); row(508, 'فلر و چف', fa(p.flares), p.flares < 10 ? this.pal.orange : g);
  }
  private hadExternal = false;
  private radar(W: number, H: number) {
    const c = this.ctx, s = this.sim, p = s.player, cx = W / 2, cy = H - 40, R = H - 110, max = p.type.sensors.range; c.strokeStyle = '#24565a'; c.lineWidth = 2; for (const k of [0.33, 0.66, 1]) { c.beginPath(); c.arc(cx, cy, R * k, -Math.PI * 0.82, -Math.PI * 0.18); c.stroke(); this.text(fa(max * k / 1000), cx + 14, cy - R * k + 18, 22, '#7fa39a'); } for (const a of [-58, -30, 0, 30, 58]) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(a * DEG) * R, cy - Math.cos(a * DEG) * R); c.stroke(); }
    const sw = Math.sin(s.time * 2.2) * 58 * DEG; c.strokeStyle = this.pal.cockpit; c.globalAlpha = 0.6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(sw) * R, cy - Math.cos(sw) * R); c.stroke(); c.globalAlpha = 1; const hd = heading(p.vel);
    for (const e of s.contacts()) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) / max, a = ((Math.atan2(dx, -dz) / DEG - hd + 540) % 360 - 180); if (Math.abs(a) > 62) continue; const x = cx + Math.sin(a * DEG) * R * d, y = cy - Math.cos(a * DEG) * R * d; c.fillStyle = this.pal.enemy; c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x + 12, y); c.lineTo(x, y + 12); c.lineTo(x - 12, y); c.fill(); if (e === p.target) { c.strokeStyle = this.pal.cockpit; c.strokeRect(x - 20, y - 20, 40, 40); } this.text(fa(e.pos.y / 1000, 1), x + 36, y, 22, '#e8b8b0'); }
  }
  private systems(W: number, H: number) {
    const c = this.ctx, p = this.sim.player, g = this.pal.cockpit, bar = (y: number, n: string, v: number, t: string, col: string) => { this.text(n, W - 24, y, 28, '#cfe3dd', 'right'); this.text(t, 24, y, 28, col, 'left', 600); c.fillStyle = '#12282b'; c.fillRect(24, y + 22, W - 48, 14); c.fillStyle = col; c.fillRect(24 + (W - 48) * (1 - clamp(v)), y + 22, (W - 48) * clamp(v), 14); }, hue = (v: number) => v > 0.5 ? g : v > 0.25 ? this.pal.orange : this.pal.red, f = p.fuel / p.type.fuel, h = p.hp / p.type.hp;
    bar(92, 'سوخت', f, `${fa(p.fuel)} کیلوگرم`, hue(f)); bar(168, 'موتور', p.engine, p.ab > 0.02 ? 'پس‌سوز' : `${fa(p.engine * 125)}٪`, p.ab > 0.02 ? this.pal.orange : g); bar(244, 'بدنه', h, `${fa(Math.ceil(p.hp))}٪`, hue(h)); const L: [string, boolean][] = [['موتور', !!p.dmg.engine], ['بال و کنترل', !!p.dmg.wing], ['مخزن سوخت', !!p.dmg.fuel], ['ارابهٔ فرود باز', p.gear > 0.1]]; L.forEach(([n, bad], i) => { const y = 336 + i * 46; c.fillStyle = bad ? this.pal.red : '#2d6b58'; c.fillRect(W - 44, y - 9, 18, 18); this.text(n, W - 58, y, 27, '#cfe3dd', 'right'); this.text(i === 3 ? (bad ? 'بله' : 'خیر') : bad ? 'آسیب' : 'سالم', 24, y, 27, bad ? this.pal.orange : '#7fa39a', 'left'); });
  }
}
