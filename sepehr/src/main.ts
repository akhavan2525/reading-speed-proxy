import * as THREE from 'three';
import { Loop } from './core/loop';
import { Input } from './core/input';
import { store, native, activeDifficulty } from './core/save';
import { Engine } from './render/engine';
import { AIR, LOOK } from './render/real';
import { G } from './render/wire';
import { View } from './render/view';
import { Cockpit } from './render/cockpit';
import { Sim } from './combat/sim';
import { PilotControl } from './flight/pilotControl';
import { steer } from './flight/autopilot'; import { demoStart, demoFly } from './flight/demo';
import { Panel } from './ui/panel';
import { Hud } from './ui/hud';
import { Menus } from './ui/menus';
import { Audio } from './audio/audio';
import { QUALITY } from './data/quality';
import { PALETTE, PALETTE_CB, SCHEMES, type MOODS } from './data/palette';
import { LOADOUTS } from './data/arsenal';
import { DIFFICULTY } from './data/difficulty';
import { MISSION, setMission } from './data/mission';
import { Radio } from './audio/radio';
import { Strike, type StrikeOutcome } from './combat/strike'; import { WarRoom } from './ui/warroom'; import { WarView, setPower } from './render/war'; import { Copilot } from './ai/copilot';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
type Mode = 'menu' | 'loading' | 'war' | 'flight' | 'paused' | 'result';

class Game {
  mode: Mode = 'loading'; engine = new Engine($<HTMLCanvasElement>('#gl')); audio = new Audio(); input!: Input; menus!: Menus; hud!: Hud; loop: Loop;
  sim!: Sim; view!: View; ctl!: PilotControl; panel!: Panel; cockpit: Cockpit | null = null; radio!: Radio; private tex: THREE.CanvasTexture | null = null; private panelT = 0; private pip!: { scene: THREE.Scene; cam: THREE.OrthographicCamera; mat: THREE.ShaderMaterial }; private slow = 0; private fps = 60; private debug = $('#debug'); private endHold = 0; private demoT = 0; private demoDir = new THREE.Vector3(0, 0, -1); private inset: { x: number; y: number; w: number; h: number } | null = null;
  /** مأموریت ترکیبی: اتاق جنگ، نتیجهٔ حمله و خلبان خودکار */
  war: WarRoom | null = null; strike: Strike | null = null; private outcome: { id: string; o: StrikeOutcome } | null = null; auto: Copilot | null = null; private autoSpeed = 1; private skipping = false; private lit = true;
  constructor() { this.loop = new Loop(dt => this.step(dt), (a, dt) => this.render(a, dt)); }
  get pal() { return store.settings.colorblind ? PALETTE_CB as typeof PALETTE : PALETTE; }

  async boot() {
    await Promise.all([store.load(), document.fonts.load('600 20px Vazirmatn', 'سپهر۱')]); const s = store.settings;
    this.input = new Input($('#hud'), s); this.input.onUnlock = () => { if (this.mode === 'flight') this.pause(); }; this.hud = new Hud($<HTMLCanvasElement>('#hud'), this.pal);
    this.menus = new Menus($('#ui'), { refly: () => void this.fly(true), warResume: () => { this.menus.hide(); this.audio.mute(false); this.audio.volumes(s); this.war?.resume(); }, auto: k => this.autoCmd(k), fly: () => void this.fly(), resume: () => this.resume(), restart: () => void this.fly(), toMenu: () => void this.menu(true), applyVideo: () => this.applyVideo(), applyAudio: () => this.audio.volumes(s), applyLook: () => this.applyLook(), applyDifficulty: () => { if (this.mode === 'paused') this.sim.autoLock = s.autoLock; if (this.mode === 'paused') this.sim.diff = { ...activeDifficulty(store.profile), enemies: this.sim.diff.enemies }; }, sound: k => this.audio.ui(k), gpu: () => this.engine.gpu }, this.input);
    store.onSaved = () => { this.hud.saveT = 2; }; store.onError = () => { store.notice = 'ذخیره انجام نشد. فضای دیسک و دسترسی پوشه را بررسی کن.'; };
    this.applyVideo(); addEventListener('resize', () => this.engine.resize()); void native.applyWindow(s.display.mode === 'window' ? s.display : { ...s.display, mode: location.hash === '#w' ? 'window' : 'fullscreen' }); native.onToggleWindow(() => { s.display.mode = s.display.mode === 'window' ? 'fullscreen' : 'window'; void store.saveSettings(); void native.applyWindow(s.display); });
    this.audio.init(s); void this.audio.load(); this.pip = this.makePip(); await this.menu(false); void this.menus.slots(true); this.loop.start();
  }
  private makePip() { const mat = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 u; void main() { gl_FragColor = vec4(texture2D(t, u).rgb * vec3(0.78, 1.0, 0.85), 1.0); \n#include <colorspace_fragment>\n }' }), scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)); return { scene, cam: new THREE.OrthographicCamera(), mat }; }
  applyVideo() { const s = store.settings, r = s.display.render === 'native' ? null : s.display.render.split('x').map(Number) as [number, number]; if (!s.autoScale) this.engine.dynScale = 1; this.engine.configure(QUALITY[s.quality] ?? QUALITY.high, s.bloom, r); this.loop.fpsCap = s.display.fpsCap; if (this.view) { this.view.shakeScale = s.shake; this.view.flashScale = s.flash; } }
  applyLook() { if (this.mode === 'menu') this.buildDemo(); }

  private makeView(mood: keyof typeof MOODS) { const s = store.settings, sch = SCHEMES.find(x => x.id === store.profile.scheme) ?? SCHEMES[0]; this.view?.dispose(); LOOK.real = s.look !== 'wire'; document.body.classList.toggle('real', LOOK.real); this.view = new View(this.engine, this.sim, QUALITY[s.quality] ?? QUALITY.high, this.pal, { ...sch, paint: store.profile.paint }, mood, s.shake, s.flash); }
  // ---------- منو: صحنهٔ زنده
  private buildDemo() {
    setMission(store.profile.mission);
    this.sim = new Sim({ ...DIFFICULTY.easy, enemies: 0, limited: false }, MISSION.seed); const p = this.sim.player; this.sim.sams.forEach(s => { s.radar.alive = false; }); this.sim.flak.off = true; demoStart(this.sim); this.sim.director.step = () => {}; this.sim.missiles.length = 0; p.internal = 0; p.missiles = p.external; this.makeView(store.profile.mood as keyof typeof MOODS); this.view.mode = 'orbit'; this.demoDir.copy(p.vel).normalize();
  }
  private demoStep(dt: number) { this.demoT += dt; if (!this.sim.player.alive || demoFly(this.sim, this.demoDir, dt)) this.buildDemo(); }
  async menu(fromFlight: boolean) { this.input.stop(); this.audio.mute(false); this.audio.volumes(store.settings); this.audio.stopFlight(); this.dropWar(); this.mode = 'menu'; this.hud.clear(); this.engine.dynScale = 1; this.engine.resize(); this.buildDemo(); if (fromFlight) this.menus.main(); }

  // ---------- پرواز
  async fly(replay = false) {
    this.mode = 'loading'; this.input.stop(); this.audio.mute(false); this.audio.volumes(store.settings); this.dropWar(); this.audio.stopFlight(); this.hud.clear(); this.menus.loading('زمین و مدل‌ها ساخته می‌شوند'); await new Promise(r => setTimeout(r, 40)); const s = store.settings, pr = store.profile; setMission(pr.mission);
    this.sim = new Sim(activeDifficulty(pr), MISSION.seed + pr.records.flights * 17, LOADOUTS[this.menus.loadout]); this.sim.autoLock = s.autoLock; this.makeView(pr.mood as keyof typeof MOODS); this.panel = new Panel(this.sim, this.view, this.pal); this.ctl = new PilotControl(this.input, this.sim, this.view, s); this.view.mode = 'cockpit';
    this.engine.cockpit.clear(); this.tex?.dispose(); this.tex = new THREE.CanvasTexture(this.panel.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.cockpit = new Cockpit(this.tex, this.view.tgpRT.texture, this.pal.cockpit, AIR[pr.mood as keyof typeof AIR]?.expo); this.engine.cockpit.add(this.cockpit.group); this.hud = new Hud($<HTMLCanvasElement>('#hud'), this.pal); this.wire();
    this.strike = MISSION.strike ? new Strike(this.sim) : null; this.lit = true; const K = this.strike;
    if (K && replay && this.outcome?.id === MISSION.id) { K.restore(this.outcome.o); new WarView(this.view, K).end(); K.beginFlight(); }
    else if (K) { this.war = new WarRoom($('#ui'), this.view, K, { hud: this.hud, radio: this.radio, pal: this.pal, sound: k => this.audio.ui(k), pause: () => { if (!this.war) return; this.war.paused = true; this.hud.clear(); this.audio.mute(true); this.menus.warPause(); }, fly: auto => void this.takeoff(auto) }); this.menus.loading('نقشهٔ منطقه ساخته می‌شود'); }
    await this.warm(); if (K && this.war) { this.view.frame(1, 0.016, false); this.engine.render(false); this.audio.startWar(this.sim, this.view); this.menus.hide(); this.war.draw(); this.mode = 'war'; return; }
    this.begin(false);
  }
  private dropWar() { this.war?.dispose(); this.war = null; this.auto = null; this.skipping = false; this.autoSpeed = 1; }
  /** پایان اتاق جنگ: نتیجهٔ حمله روی همان دنیا می‌ماند و جت راه می‌افتد */
  private async takeoff(auto: boolean) { const K = this.strike!, war = this.war!; this.mode = 'loading'; this.audio.stopWar(); this.outcome = { id: MISSION.id, o: K.outcome() }; war.dispose(); this.war = null; war.view3.end(); this.hud.clear(); this.hud.subtitle = null; this.radio.flush(); this.menus.loading('جت آمادهٔ پرواز می‌شود'); K.beginFlight(); await new Promise(r => setTimeout(r, 40)); await this.warm(); this.begin(auto); }
  private autoCmd(k: 'camera' | 'speed' | 'speed0' | 'take' | 'skip') {
    if (k === 'speed') this.autoSpeed = this.autoSpeed >= 4 ? 1 : this.autoSpeed * 2; if (k === 'camera') { this.view.cycleCamera(); if (this.view.mode === 'cockpit') this.view.mode = 'chase'; } if (k === 'skip') { this.audio.stopFlight(); this.skipping = true; } if (k === 'take' && this.auto) { this.auto = null; this.autoSpeed = 1; this.sim.director.auto = false; this.sim.autoLock = store.settings.autoLock; this.ctl.throttle = this.sim.player.ctrl.throttle; this.view.aim.copy(this.sim.player.vel).normalize(); this.view.mode = 'cockpit'; this.menus.hide(); this.input.start(); } return this.autoSpeed;
  }
  private async warm() {
    const total = Math.max(1, this.view.preload()); let peak = total; for (let i = 0; i < 600; i++) { const n = this.view.preload(); peak = Math.max(peak, n); this.menus.progress(1 - n / peak); if (!n && i > 3) break; await new Promise(r => setTimeout(r, 16)); }
  }
  private begin(auto: boolean) {
    this.auto = auto ? new Copilot(this.sim) : null; this.sim.director.auto = auto; if (auto) { this.sim.autoLock = false; this.view.mode = 'chase'; } this.panel.draw(); this.view.frame(1, 0.016, false); this.view.renderTgp(1); this.engine.render(true);                                      // کامپایل شیدرها پیش از شروع
    this.audio.startFlight(this.sim, this.view); this.menus.hide(); this.endHold = 0; this.slow = 0; this.mode = 'flight'; if (auto) { this.menus.autobar(() => this.pause()); this.radio.say('auto3'); } else this.input.start();
  }
  private wire() {
    this.radio = new Radio(this.audio, this.hud, store.settings); this.radio.wire(this.sim);
    const b = this.sim.bus; b.on('stage', e => { const n = MISSION.stages.find(t => t.id === e.done)?.name; this.hud.flash(`${n} کامل شد`); const p = this.sim.player; if (!p.target?.alive) p.target = this.sim.director.targets()[0] ?? null; });
    b.on('radio', ({ key }) => { if (key === 'bonus') this.hud.flash('همهٔ ضدهوایی‌ها خاموش شدند'); });
    b.on('launch', d => { if (d.m.owner === this.sim.player) this.panel.draw(); });
  }
  pause() { if (this.mode !== 'flight') return; this.mode = 'paused'; this.input.stop(); this.audio.mute(true); this.menus.pause(); }
  resume() { this.menus.hide(); this.audio.mute(false); this.audio.volumes(store.settings); this.mode = 'flight'; if (this.auto) this.menus.autobar(() => this.pause()); else this.input.start(); }
  private finish() {
    this.mode = 'result'; this.input.stop(); this.audio.stopFlight(); this.hud.clear(); const s = this.sim, r = s.director.result(), p = store.profile, best = r.total > p.records.best; p.records.flights++; if (s.status === 'win') { p.records.wins++; p.missions[MISSION.id] = Math.max(p.missions[MISSION.id] ?? 0, r.total); } p.records.airKills += s.stats.airKills + s.stats.aceKills; p.records.best = Math.max(p.records.best, r.total); p.points += r.total; p.playTime += s.time; p.log.unshift({ at: Date.now(), win: s.status === 'win', score: r.total, time: Math.round(s.time), difficulty: p.difficulty }); p.log.length = Math.min(p.log.length, 50); void store.saveProfile(); this.menus.result(s, r, best && r.total > 0);
  }
  private actions() {
    const i = this.input, s = this.sim, p = s.player, v = this.view; if (i.hit('pause')) { this.pause(); return; } if (i.hit('debug')) this.debug.hidden = !this.debug.hidden; if (i.hit('view')) v.cycleCamera(); if (!p.alive) return;
    if (i.hit('missile')) { if (!s.weaponFor(p, p.target).left) this.hud.flash('موشک تمام شد، با توپ بزن'); else if (p.target?.alive && p.lock >= 1) { s.fireMissile(p, p.target); if (s.autoLock) s.release(); } else this.hud.flash(p.target?.alive ? 'هنوز قفل نشده؛ دماغه را روی هدف نگه دار' : 'دماغه را سمت هدف ببر تا قفل شود'); } if (i.hit('flare')) s.dropFlares(p); if (i.hit('gear')) p.gearDown = !p.gearDown;
    if (i.hit('targetAir') && !s.cycle('air')) this.hud.flash('هدف هوایی در دید نیست'); if (i.hit('targetGround')) { v.tgp.point = null; if (!s.cycle('ground')) this.hud.flash('هدف زمینی نمانده'); } if (i.hit('seeThrough')) v.seeThrough = v.seeThrough ? 0 : 1; if (i.hit('tgpZoom')) v.tgp.zoom = (v.tgp.zoom + 1) % 3; if (i.hit('tgpThermal')) v.tgp.thermal = !v.tgp.thermal;
    if (i.hit('tgpPoint')) { if (v.tgp.point) v.tgp.point = null; else { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(v.camQuat), t = s.hf.ray(v.camPos, d, 16000); if (t) v.tgp.point = v.camPos.clone().addScaledVector(d, t); else this.hud.flash('به سمت زمین نگاه کن'); } } for (let k = 0; k < 3; k++) if (i.hit('mfd' + (k + 1))) { this.panel.cycle(k); this.panelT = 0; } if (!p.target?.alive && s.alerted) { const c = s.contacts(); if (c.length) s.cycle('air'); }
  }
  private step(dt: number) {
    if (this.mode === 'menu') { this.demoStep(dt); return; } if (this.mode === 'war') { this.war!.step(dt); if (!this.war!.paused) this.radio.step(dt); return; } if (this.mode !== 'flight') return;
    if (this.auto) { const n = this.skipping ? 600 : this.autoSpeed; for (let i = 0; i < n && this.sim.status !== 'win' && this.sim.status !== 'lose'; i++) { this.auto.step(dt); this.sim.step(dt); if (this.sim.time > 900) this.sim.finish('lose', 'auto'); } if (!this.skipping) this.radio.step(dt); } else { this.ctl.step(dt); this.sim.step(dt); this.radio.step(dt); }
    if (this.skipping) this.view.calm();
    if (this.strike?.dark && this.lit && this.sim.flak.dark <= 0 && !this.strike.dead('power')) { this.lit = false; setPower(2); this.radio.say('power3'); } if (this.sim.status === 'win' || this.sim.status === 'lose') { if ((this.endHold += dt) > (this.skipping ? 0 : this.sim.status === 'win' ? 2.6 : 0.2)) this.finish(); }
  }
  private render(alpha: number, dt: number) {
    if (this.mode === 'loading') return; const fly = this.mode === 'flight', v = this.view, R = this.engine.renderer; R.info.reset(); this.input.poll(); if (this.mode === 'war') { const w = this.war!; v.frame(w.speed > 1 ? 1 : alpha, dt * (w.phase === 'strike' ? w.speed : 1), w.paused); this.engine.render(false); w.render(dt); const f = w.view3.focus; this.audio.updateWar(w.view3.mode === 'map', f, w.strike.running, 0.75); this.input.endFrame(); return; } if (fly && this.auto) v.aim.copy(this.sim.player.vel).normalize(); else if (fly) { this.actions(); if (this.mode === 'flight') this.ctl.look(); }
    if (this.mode === 'menu') { const t = this.demoT; v.orbit.yaw = -0.62 + Math.sin(t * 0.13) * 0.45; v.orbit.pitch = 0.33 + Math.sin(t * 0.09) * 0.14; v.orbit.dist = 27 + Math.sin(t * 0.11) * 4; v.orbit.shift = 9.5; this.audio.music(0.05, false); }
    const paused = this.mode === 'paused' || this.mode === 'result'; v.frame(alpha, dt * (this.auto && fly ? this.autoSpeed : 1), paused); const inFlight = fly || this.mode === 'paused', cock = inFlight && v.active === 'cockpit';
    if (inFlight && this.cockpit) { if (this.panel.showsTgp && !paused) v.renderTgp(dt); if ((this.panelT -= dt) <= 0) { this.panelT = 0.066; this.panel.draw(); this.tex!.needsUpdate = true; const r = this.panel.tgpRect; this.cockpit.panelMat.uniforms.uRect.value.set(...(r ?? [0, 0, 0, 0])); } this.cockpit.update(this.sim.player, v.seeThrough, this.sim.threats().length > 0 || this.sim.gcas, G.uTime.value); }
    this.engine.render(cock);
    if (inFlight) { this.hud.cock = cock; this.hud.draw(this.sim, v, this.ctl, store.settings.steering, dt, paused, !this.input.locked && fly && !this.input.pad && !this.auto); this.inset = !cock && v.active !== 'cinematic' ? this.hud.inset(this.panel) : null; if (this.inset) { const k = this.engine.width / innerWidth, q = this.inset; this.pip.mat.uniforms.t.value = v.tgpRT.texture; R.setRenderTarget(null); R.autoClear = false; R.setViewport(q.x * k, (innerHeight - q.y - q.h) * k, q.w * k, q.h * k); R.render(this.pip.scene, this.pip.cam); R.setViewport(0, 0, this.engine.width, this.engine.height); R.autoClear = true; } this.audio.update(this.sim, v, paused ? 0 : dt); }
    this.input.endFrame(); this.tune(dt);
  }
  /** وضوح پویا: اگر فریم افت کند وضوح کم می‌شود و با باز شدن جا برمی‌گردد */
  private tune(dt: number) {
    if (dt > 0) this.fps += (1 / dt - this.fps) * 0.05; if (!this.debug.hidden) { const i = this.engine.renderer.info; this.debug.textContent = `فریم ${this.fps.toFixed(0)} | رسم ${i.render.calls} | مثلث ${(i.render.triangles / 1000).toFixed(0)}k | ${this.engine.width}×${this.engine.height} | زمین ${this.view.terrain.pending} | برد رادار ${(this.sim.threat?.range ?? 0).toFixed(0)} | ${[...this.sim.pilots.values()].map(p => p.state).join(' ')}`; }
    if (!store.settings.autoScale || this.mode !== 'flight') return; const e = this.engine; if (this.fps < 54) this.slow += dt; else if (this.fps > 58.5) this.slow -= dt * 0.35; else this.slow *= 0.99; if (this.slow > 1.5 && e.dynScale > 0.6) { e.dynScale = Math.max(0.6, e.dynScale - 0.1); e.resize(); this.slow = 0; } else if (this.slow < -4 && e.dynScale < 1) { e.dynScale = Math.min(1, e.dynScale + 0.1); e.resize(); this.slow = 0; }
  }
}
const game = new Game();
void native.info().then((i: { dev: boolean }) => { if (i.dev) Object.assign(window, { game, THREE, steer, G }); return game.boot(); });
