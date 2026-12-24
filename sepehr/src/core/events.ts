/** گذرگاه رویداد: شبیه‌سازی فقط خبر می‌دهد؛ تصویر، صدا و رابط گوش می‌دهند. */
export class Bus {
  private map = new Map<string, ((d: any) => void)[]>();
  on(type: string, fn: (d: any) => void) { if (!this.map.has(type)) this.map.set(type, []); this.map.get(type)!.push(fn); return this; }
  emit(type: string, data?: any) { const l = this.map.get(type); if (l) for (const f of l) f(data); }
}
