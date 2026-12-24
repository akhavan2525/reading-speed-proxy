import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtemp, writeFile, readdir } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import path from 'node:path';
import { ARSENAL, canCarry } from '../src/data/arsenal'; import { AIRCRAFT } from '../src/data/aircraft'; import { SaveFiles, isName } from '../electron/saves';
test('سازگاری سلاح: سنگرشکن سنگین فقط با B-2؛ هر هواپیما فقط سلاح مجاز خودش', () => {
  assert.deepEqual(ARSENAL.gbu57.platforms, ['b2']); for (const p of ['f35', 'f22', 'f15e', 'b52', 'mig29']) assert.ok(!canCarry(p, 'gbu57'));
  assert.ok(!canCarry('f22', 'gbu28')); assert.ok(canCarry('f14', 'aim54') && !canCarry('f16', 'aim54')); for (const [id, a] of Object.entries(AIRCRAFT)) { assert.ok(canCarry(id, a.missile)); assert.ok(ARSENAL[a.missile].ready); if (a.agm) assert.ok(canCarry(id, a.agm) && ARSENAL[a.agm].ready); }
});
test('ذخیره: پشتیبان، بازیابی فایل خراب، و نام‌های مجاز', async () => {
  const d = await mkdtemp(path.join(tmpdir(), 'sepehr-')), s = new SaveFiles(d); assert.equal((await s.read('slot1')).data, null);
  await s.write('slot1', { points: 1 }); await s.write('slot1', { points: 2 }); assert.deepEqual((await s.read('slot1')).data, { points: 2 });
  await writeFile(path.join(d, 'slot1.json'), '{"خراب'); let r = await s.read('slot1'); assert.ok(r.recovered); assert.deepEqual(r.data, { points: 1 });
  await s.write('slot1', { points: 3 }); await writeFile(path.join(d, 'slot1.json'), 'x'); r = await s.read('slot1'); assert.deepEqual(r.data, { points: 1 });    // فایل خراب جای پشتیبان سالم را نگرفته
  await writeFile(path.join(d, 'slot1.bak'), 'x'); r = await s.read('slot1'); assert.ok(r.broken && r.data === null);
  await Promise.all(Array.from({ length: 20 }, (_, i) => s.write('slot2', { i }))); assert.deepEqual((await s.read('slot2')).data, { i: 19 }); assert.ok(!(await readdir(d)).some(f => f.endsWith('.tmp'))); assert.ok(!isName('../x'));
});
