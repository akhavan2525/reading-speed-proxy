import { build } from 'esbuild'; import { createRequire } from 'node:module'; const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
await build({ entryPoints: ['scripts/viewer.ts'], bundle: true, outfile: 'dist/viewer.js', logLevel: 'warning' });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 960, height: 540 } });
pg.on('console', m => console.log(m.text())); pg.on('pageerror', e => console.log('ERR', e.message));
await pg.setContent('<body style="margin:0"><canvas style="width:100vw;height:100vh"></canvas>'); await pg.addScriptTag({ path: 'dist/viewer.js' });
for (const [i, a] of JSON.parse(process.argv[2]).entries()) { console.log(a, await pg.evaluate(a => ['wire'].includes(a[0]) ? window.show(...a.slice(1)) : window.real(...a), a)); await pg.screenshot({ path: `${process.argv[3]}/v${i}.png` }); } await b.close();
