import { promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

/**
 * ذخیره در فایل واقعی. نوشتن اتمی است: اول فایل موقت، بعد نسخهٔ سالم قبلی به .bak می‌رود و سپس نام عوض می‌شود.
 * اگر برق وسط نوشتن برود یا فایل دست بخورد، چک‌سام جور درنمی‌آید و نسخهٔ پشتیبان خوانده می‌شود.
 */
export const NAMES = ['settings', 'slot1', 'slot2', 'slot3'] as const;
export type SaveName = (typeof NAMES)[number];
const MAX = 4 * 1024 * 1024;
export const isName = (n: unknown): n is SaveName => typeof n === 'string' && (NAMES as readonly string[]).includes(n);
const sum = (t: string) => createHash('sha256').update(t).digest('hex');

export class SaveFiles {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(readonly dir: string) {}
  private file = (n: SaveName, ext = '.json') => path.join(this.dir, n + ext);
  private async parse(f: string): Promise<{ savedAt: number; data: unknown } | null> {
    try { const o = JSON.parse(await fs.readFile(f, 'utf8')); return typeof o.body === 'string' && o.sum === sum(o.body) ? { savedAt: o.savedAt, data: JSON.parse(o.body) } : null; } catch { return null; }
  }
  private exists = (f: string) => fs.access(f).then(() => true, () => false);
  /** recovered: فایل اصلی خراب بود و از پشتیبان خوانده شد. broken: هیچ‌کدام سالم نبود. */
  async read(n: SaveName) {
    await this.chain.catch(() => {}); const main = await this.parse(this.file(n)); if (main) return { ...main, recovered: false, broken: false };
    const had = await this.exists(this.file(n)), bak = await this.parse(this.file(n, '.bak')); if (bak) return { ...bak, recovered: had, broken: false };
    return { savedAt: 0, data: null, recovered: false, broken: had };
  }
  write(n: SaveName, data: unknown) {
    const body = JSON.stringify(data); if (body === undefined || body.length > MAX) return Promise.reject(new Error('bad save'));
    const job = async () => {
      await fs.mkdir(this.dir, { recursive: true }); const f = this.file(n), t = this.file(n, '.tmp'), h = await fs.open(t, 'w');
      try { await h.writeFile(JSON.stringify({ format: 1, savedAt: Date.now(), sum: sum(body), body })); await h.sync(); } finally { await h.close(); }
      if (await this.parse(f)) await fs.copyFile(f, this.file(n, '.bak'));                       // فقط نسخهٔ سالم پشتیبان می‌شود
      await fs.rename(t, f);
    };
    const r = this.chain.then(job, job); this.chain = r; return r;
  }
  remove(n: SaveName) { const job = async () => { for (const e of ['.json', '.bak', '.tmp']) await fs.rm(this.file(n, e), { force: true }); }; const r = this.chain.then(job, job); this.chain = r; return r; }
}
