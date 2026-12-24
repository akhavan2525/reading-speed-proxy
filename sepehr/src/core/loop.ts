/** گام ثابت ۶۰ هرتز، جدا از نرخ تصویر. alpha سهم درون‌یابی بین دو گام آخر است. */
export const STEP = 1 / 60;
export class Loop {
  private acc = 0; private last = 0; private running = false; maxSteps = 5; fpsCap = 0;
  constructor(private step: (dt: number) => void, private render: (alpha: number, dt: number) => void) {}
  start() {
    this.running = true; this.last = performance.now();
    const f = (now: number) => {
      if (!this.running) return;
      requestAnimationFrame(f);
      if (this.fpsCap && now - this.last < 1000 / this.fpsCap - 1.5) return;
      const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n++ < this.maxSteps) { this.step(STEP); this.acc -= STEP; }
      if (this.acc > STEP) this.acc = 0;           // دستگاه کند: زمان بازی کند می‌شود، انباشته نمی‌شود
      this.render(this.acc / STEP, dt);
    };
    requestAnimationFrame(f);
  }
  stop() { this.running = false; }
}
