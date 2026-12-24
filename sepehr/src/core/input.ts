import { PAD } from '../data/controls';
import type { Settings } from './save';

/** کیبورد، ماوس (با قفل) و دستهٔ بازی را به «عمل» تبدیل می‌کند. بازی هیچ‌جا نام کلید نمی‌داند. */
export class Input {
  private down = new Set<string>(); private pressed = new Set<string>(); private padWas: boolean[] = []; dx = 0; dy = 0; locked = false; capture: ((code: string) => void) | null = null; enabled = false; onUnlock = () => {}; pad: Gamepad | null = null; axes = [0, 0, 0, 0]; private padDown = new Set<string>();
  constructor(private el: HTMLElement, public settings: Settings) {
    addEventListener('keydown', e => { if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; } if (this.enabled || ['Tab', 'F1', 'F3'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.press(e.code); });
    addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); if (this.enabled) this.onUnlock(); });
    addEventListener('mousedown', e => { if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f('Mouse' + e.button); return; } if (!this.enabled) return; if (!this.locked) { this.lock(); return; } this.press('Mouse' + e.button); }); addEventListener('mouseup', e => this.down.delete('Mouse' + e.button)); addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; } });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked && this.enabled) this.onUnlock(); });
  }
  private press(c: string) { this.down.add(c); this.pressed.add(c); }
  lock() { try { const r = this.el.requestPointerLock({ unadjustedMovement: true } as any) as unknown as Promise<void> | undefined; r?.catch?.(() => { try { (this.el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* با کلیک بعدی دوباره */ } }); } catch { /* با کلیک بعدی دوباره */ } }
  start() { this.enabled = true; this.down.clear(); this.pressed.clear(); this.dx = this.dy = 0; this.lock(); }
  stop() { this.enabled = false; this.down.clear(); if (document.pointerLockElement) document.exitPointerLock(); }
  poll() {
    this.pad = this.settings.pad ? [...navigator.getGamepads()].find(p => p?.connected) ?? null : null; this.padDown.clear(); if (!this.pad) { this.axes = [0, 0, 0, 0]; this.padWas = []; return; } const dz = (v = 0) => Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88; this.axes = [0, 1, 2, 3].map(i => dz(this.pad!.axes[i]));
    for (const [a, b] of Object.entries(PAD)) { const on = (this.pad.buttons[b]?.value ?? 0) > 0.4; if (on) this.padDown.add(a); if (on && !this.padWas[b]) this.pressed.add('Pad:' + a); } this.padWas = this.pad.buttons.map(b => b.value > 0.4);
  }
  held(a: string) { return this.padDown.has(a) || (this.settings.bindings[a] ?? []).some(c => this.down.has(c)); }
  hit(a: string) { return this.pressed.has('Pad:' + a) || (this.settings.bindings[a] ?? []).some(c => this.pressed.has(c)); }
  endFrame() { this.pressed.clear(); this.dx = this.dy = 0; }
}
const NAMES: Record<string, string> = { Space: 'فاصله', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Mouse0: 'کلیک چپ', Mouse1: 'کلیک وسط', Mouse2: 'کلیک راست', ShiftLeft: 'Shift', ShiftRight: 'Shift راست', ControlLeft: 'Ctrl', ControlRight: 'Ctrl راست', AltLeft: 'Alt', Backquote: '`', Enter: 'Enter', Tab: 'Tab' };
export const keyName = (c: string) => NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ').replace(/^Mouse(\d)/, 'دکمهٔ ماوس $1');
