// تولید صداها با ElevenLabs، فقط هنگام توسعه. بازی خودش آفلاین است و کلید داخلش نیست.
// کلید را فقط پروکسی محیط روی درخواست می‌گذارد؛ اینجا هیچ کلیدی خوانده یا فرستاده نمی‌شود. فایل موجود دوباره ساخته نمی‌شود (برای ساخت مجدد پاکش کن).
import { build } from 'esbuild'; import { mkdirSync, existsSync, writeFileSync, readdirSync, rmSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const OUT = 'static/audio', API = 'https://api.elevenlabs.io/v1'; mkdirSync(OUT, { recursive: true }); mkdirSync('dist', { recursive: true });
await build({ entryPoints: ['src/data/text.ts'], outfile: 'dist/text.mjs', format: 'esm', logLevel: 'warning' }); const { RADIO } = await import(pathToFileURL(path.resolve('dist/text.mjs')));
await build({ entryPoints: ['src/data/text_en.ts'], outfile: 'dist/text_en.mjs', format: 'esm', logLevel: 'warning' }); const { RADIO_EN, CHATTER, BANTER } = await import(pathToFileURL(path.resolve('dist/text_en.mjs')));
const EN = { 'نوا': 'EXAVITQu4vr4xnSDxMaL', 'سرهنگ رستمی': 'nPczCjzI2devNBz1zQrb', 'سایه ۲': 'iP95p4xoKVk53GoZ742B', 'سایه ۳': 'TX3LPaxmHKxFdv7VOQHJ', 'رهبر سایه': 'pNInz6obpgDQGcFmaJgB', 'پدافند سایه': 'CwhRBWXzGAHq8TQ4Fs17', 'شاهین': 'fvCP6Z9Dzulf2E6NsM8a' }, FOE = { two: 'سایه ۲', three: 'سایه ۳', lead: 'رهبر سایه', sam: 'پدافند سایه' };
const tts = (voice, text, lang) => post(`/text-to-speech/${voice}?output_format=mp3_44100_128`, { text, model_id: 'eleven_v4', language_code: lang, voice_settings: { stability: 0.5, similarity_boost: 0.8 } });
const VOICE = { 'نوا': 'RBEKbcQ62sKk2tsmPsAU', 'سرهنگ رستمی': 'PEdcOLzbXYhL8IKOswXB', 'شاهین': 'fvCP6Z9Dzulf2E6NsM8a' };
// عدد زنده در صدا گفته نمی‌شود
const spoken = t => t.replace(/ ?\{n\} تا/g, ' چند تا');
const SFX = {
  flak: [2, 'Heavy twin 35mm anti-aircraft autocannon firing a short rapid burst from the ground, deep thumping rhythmic shots with metallic echo, no music'],
  explosion_near1: [3.5, 'Massive close-range aerial explosion of a fighter jet, sharp crack, deep powerful boom, debris, cinematic, no music'], explosion_near2: [3.5, 'Huge ground explosion, bomb impact very close, deep sub bass boom, dirt and debris falling, cinematic, no music'],
  explosion_far1: [4, 'Distant explosion rumble rolling through mountains, low frequency boom with long echo, no music'], explosion_big: [5, 'Ammunition depot exploding with secondary detonations, enormous deep blast, rolling rumble, no music'],
  missile1: [2.5, 'Air to air missile launching from a fighter jet rail, violent rocket motor ignition whoosh, fading into distance'], missile2: [3, 'Surface to air missile launch, thunderous rocket motor roar rising and fading into distance'],
  gun: [1.5, 'Fighter jet rotary cannon firing continuously, extremely fast 55 rounds per second brrrt, heavy, close, constant', true], flyby1: [3.5, 'Fighter jet flying past very fast at close range, doppler roar, afterburner'],
  engine_cockpit: [8, 'Constant steady jet fighter engine hum heard from inside a sealed cockpit, low rumble and soft turbine whine, no variation, seamless loop', true], engine_ext: [8, 'Constant fighter jet turbofan roar heard from close behind in flight, steady powerful, no variation, seamless loop', true], afterburner: [6, 'Constant fighter jet afterburner roar, crackling intense low rumble, steady, seamless loop', true],
  drone: [6, 'Constant small propeller drone piston engine buzzing heard from right beside it in flight, lawnmower-like steady buzz, seamless loop, no music', true], ballistic_launch: [7, 'Huge ballistic missile launch from a mobile launcher, violent ignition, earth-shaking rocket roar rising into the sky, cinematic, no music'], power_down: [3.5, 'Entire city power grid shutting down, electric crackle and arcs, deep descending electrical hum dying to silence, no music'],
  flare: [1, 'Aircraft countermeasure flare dispenser firing, two quick pyrotechnic pops with fizz'], hit: [1, 'Aircraft fuselage struck by cannon rounds heard inside cockpit, hard metallic impact and rattle'], ambience: [12, 'Dark military command center ambience, soft electronic hum, faint distant radio, seamless loop, no music, no voices', true],
};
const post = async (url, body) => { for (let i = 0; ; i++) { const r = await fetch(API + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (r.status === 429 && i < 5) { await new Promise(s => setTimeout(s, 3000 * (i + 1))); continue; } throw new Error(r.status + ' ' + (await r.text()).slice(0, 200)); } };
const jobs = []; const loops = Object.keys(SFX).filter(k => SFX[k][2]);
const add = (name, voice, text, lang) => { if (!voice) throw new Error('صدا ندارد: ' + name); if (!existsSync(`${OUT}/${name}.mp3`)) jobs.push([name, () => tts(voice, text, lang), -17]); };
for (const [k, [who, ...alts]] of Object.entries(RADIO)) { if (RADIO_EN[k]?.length !== alts.length) throw new Error('تعداد نسخه‌ها یکی نیست: ' + k); alts.forEach((t, i) => { add(`v_${k}_${i}`, VOICE[who], spoken(t), 'fa'); add(`v_en_${k}_${i}`, EN[who], RADIO_EN[k][i], 'en'); }); }
for (const [k, [, who, alts]] of Object.entries(CHATTER)) alts.forEach(([t], i) => add(`v_x_${k}_${i}`, EN[who], t, 'en'));
for (const b of BANTER) b.lines.forEach(([who, fa, en], i) => { if (!FOE[who]) add(`v_b_${b.id}_${i}`, VOICE[who], fa, 'fa'); add(`v_en_b_${b.id}_${i}`, EN[FOE[who] ?? who], en, 'en'); });
// صدای کابین
add('v_lock', 'erDXAXYfyESLe4hXMyU3', '[calm, crisp] قفل شد.', 'fa'); add('v_en_lock', EN['نوا'], '[calm, crisp] Locked.', 'en');
if (process.argv.includes('--plan')) { console.log(jobs.length, 'فایل'); process.exit(); }
for (const [k, [sec, text, loop]] of Object.entries(SFX)) if (!existsSync(`${OUT}/${k}.mp3`)) jobs.push([k, () => post('/sound-generation?output_format=mp3_44100_128', { text, duration_seconds: sec, prompt_influence: 0.45, loop: !!loop, model_id: 'eleven_text_to_sound_v2' }), -15]);
let bad = 0; const work = async () => { for (let j; (j = jobs.shift());) { try { const t = `dist/${j[0]}.raw.mp3`; writeFileSync(t, await j[1]()); const f = j[0].startsWith('v_') ? 'silenceremove=start_periods=1:start_threshold=-45dB,' : ''; const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', t, '-af', `${f}loudnorm=I=${j[2]}:TP=-1.5`, '-ar', '44100', '-ac', '1', '-b:a', '96k', `${OUT}/${j[0]}.mp3`]); if (r.status) throw new Error(String(r.stderr)); rmSync(t); } catch (e) { bad++; console.log('ناموفق', j[0], e.message); } } };
await Promise.all([work(), work(), work(), work()]);
// طول هر صدا در فهرست می‌آید تا بازی بتواند گفتارها را فقط هنگام نیاز باز کند
const files = readdirSync(OUT).filter(f => f.endsWith('.mp3')), len = Object.fromEntries(files.map(f => [f.slice(0, -4), +(+String(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${OUT}/${f}`]).stdout)).toFixed(2)]));
writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ files: files.map(f => f.slice(0, -4)), loops, len })); console.log('پایان، خطا:', bad);
