// آزمون‌ها را با esbuild به JS تبدیل و با node --test اجرا می‌کند (فایل‌ها موازی اجرا می‌شوند)
import { build } from 'esbuild';
import { readdirSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const out = 'dist/test'; mkdirSync(out, { recursive: true });
const files = readdirSync('test').filter(f => f.endsWith('.test.ts'));
await build({ entryPoints: files.map(f => 'test/' + f), outdir: out, bundle: true, platform: 'node', format: 'esm', outExtension: { '.js': '.mjs' }, logLevel: 'warning', external: ['electron'] });
process.exit(spawnSync(process.execPath, ['--test', ...files.map(f => `${out}/${f.replace('.ts', '.mjs')}`)], { stdio: 'inherit' }).status ?? 1);
