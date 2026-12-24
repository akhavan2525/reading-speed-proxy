import type { TerrainParams } from '../world/heightfield';
import type { StrikeDef } from './strike';
// مأموریت‌ها. محورها: x شرق، y بالا، z جنوب. واحد متر.
type XZ = [number, number];
/** یک پایگاه دشمن: سامانهٔ پدافند (اختیاری)، انبارها، مخزن‌ها و ضدهوایی‌ها. جاها نسبت به مرکز پایگاه‌اند. tag: مرحله‌ای که این هدف لازمهٔ آن است */
export interface SiteDef { id: string; x: number; z: number; system?: 'hawk' | 'crotale'; radar?: XZ; command?: XZ; launchers?: XZ[]; tag?: string; depots?: { at: XZ; tag?: string; name?: string }[]; tanks?: XZ[]; aaa?: XZ[]; tower?: { at: XZ; tag?: string }; hangars?: { at: XZ; tag?: string }[]; power?: XZ }
export interface StageDef { id: string; name: string; kind: 'strike' | 'reach' | 'destroy' | 'air' | 'exit'; text: string; say?: string; site?: number }
export interface MissionDef {
  id: string; name: string; seed: number; story: string; brief: string; terrain: TerrainParams & { valley: number[][] };
  start: { x: number; y: number; z: number; heading: number; speed: number }; sites: SiteDef[]; town: { x: number; z: number; r: number; count: number; block: number; rot: number; /** بلندی مرکز شهر */ tall: number };
  /** ستون خودرویی روی جاده؛ اگر به مقصد برسد مأموریت شکست می‌خورد */
  convoy?: { tag: string; n: number; from: number; to: number; speed: number };
  /** پیام‌های ویژهٔ این مأموریت به‌جای پیام همگانی */
  lines?: Record<string, string>; goalWin: string;
  patrol: { x: number; z: number; alt: number; r: number }; reinforcement: { x: number; z: number; alt: number; delay: number }; exit: { x: number; z: number; r: number };
  bounds: number; siteApproach: number; stages: StageDef[]; bonus: string; note: string; place: string;
  /** مأموریت ترکیبی: اول اتاق جنگ و حملهٔ موشکی، بعد پرواز */
  strike?: StrikeDef;
}
const ZAGROS: MissionDef = {
  id: 'zagros-gate', name: 'دروازهٔ زاگرس', seed: 2041,
  story: 'سال ۲۰۴۱. سه شب پیش ماهواره‌ها خاموش شدند و پایگاه مرزی بی‌خبر بمباران شد. فرمانده زنده نماند. حالا فرمان پایگاه با توست، شاهین، و هیچ کشوری حمله را گردن نمی‌گیرد. نوا ردی پیدا کرده: سامانهٔ هاوکِ خودمان، در دل زاگرس، دارد از کسی دستور می‌گیرد که ما نیستیم.',
  brief: 'از دره پایین پرواز کن و پشت کوه پنهان بمان. رادار هاوک را بزن، انبار مهمات کنارش را منفجر کن، بعد برو سراغ آتشبار دوم و زاغهٔ بزرگ در غرب. ضدهوایی‌ها از زاغه‌ها محافظت می‌کنند. آخر کار جنگنده‌ها را بزن و از دهانهٔ دره بیرون بیا.',
  terrain: {
    seed: 2041, coastZ: 11200,
    ridge: { wavelength: 5400, height: 1550, detail: 430 },
    valley: [[-300, 11500, 60], [-900, 8200, 70], [900, 5200, 110], [-600, 2200, 160], [1300, -700, 210], [200, -3600, 260], [1500, -6400, 300]],
    valleyWidth: 520, river: { w: 24, amp: 150, source: -6300, dir: 1 }, road: { off: 215, amp: 90 }, biome: 'dry',
    pads: [
      { x: 1700, z: -7000, r: 1250, blend: 1500, h: 330 },   // محوطهٔ هاوک
      { x: -5600, z: -6200, r: 950, blend: 1500, h: 430 },    // آتشبار دوم و زاغهٔ بزرگ
      { x: -4200, z: 9300, r: 900, blend: 900, h: 45 },       // شهر ساحلی
    ],
  },
  start: { x: 350, y: 1250, z: 16500, heading: 358, speed: 265 },
  sites: [
    { id: 'hawk', x: 1700, z: -7000, system: 'hawk', tag: 'sead', radar: [0, 0], command: [150, 70], launchers: [[-330, -60], [260, -270], [130, 380]],
      depots: [{ at: [-560, 430], tag: 'depot' }], tanks: [[-480, 520], [-440, 480], [-515, 555]], aaa: [[-640, 300], [-420, 330], [-640, 600]] },
    { id: 'west', x: -5600, z: -6200, system: 'crotale', tag: 'second', radar: [0, 0], launchers: [[-190, 120], [180, 160]],
      depots: [{ at: [-90, -330], tag: 'second', name: 'زاغهٔ بزرگ' }, { at: [60, -350], tag: 'second', name: 'زاغهٔ بزرگ' }], tanks: [[210, -300], [240, -270]], aaa: [[-210, -260], [170, -420], [-60, -200], [330, 40]] },
  ],
  town: { x: -4200, z: 9300, r: 750, count: 150, block: 78, rot: 0.35, tall: 70 },
  patrol: { x: 600, z: -8500, alt: 1900, r: 2600 },
  reinforcement: { x: -13000, z: -9500, alt: 2600, delay: 14 },
  exit: { x: -300, z: 10800, r: 2600 },
  bounds: 24000, siteApproach: 7800,
  stages: [
    { id: 'ingress', name: 'نفوذ', kind: 'reach', text: 'از دره به سامانه نزدیک شو', site: 0 },
    { id: 'sead', name: 'رادار هاوک', kind: 'destroy', text: 'رادار هاوک را نابود کن', say: 'approachSite' },
    { id: 'depot', name: 'انبار مهمات', kind: 'destroy', text: 'انبار مهمات را منفجر کن', say: 'radarDown' },
    { id: 'second', name: 'آتشبار دوم', kind: 'destroy', text: 'آتشبار دوم و زاغه‌ها را بزن', say: 'toSecond' },
    { id: 'air', name: 'برتری هوایی', kind: 'air', text: 'جنگنده‌های دشمن را بزن', say: 'secondDown' },
    { id: 'egress', name: 'خروج', kind: 'exit', text: 'از دهانهٔ دره خارج شو', say: 'airClear' },
  ],
  bonus: 'همهٔ توپ‌های ضدهوایی را خاموش کن', note: 'شهر ساحلی هدف نیست؛ زدن خانه‌ها امتیاز کم می‌کند.', place: 'کوهستان زاگرس، از ساحل تا دل دره', goalWin: 'راه ساحل تا زاگرس باز است.',
};
const FOREST: MissionDef = {
  id: 'green-shadow', name: 'سایه در جنگل', seed: 2117,
  story: 'داخل مرکز فرماندهی هاوک، نوا یک فرکانس ناشناس پیدا کرد. فرستنده‌اش آن طرف کوه است، کنار بندر نیلدار؛ شهری که گروه مزدور «سایه» یک هفته است رویش سایه انداخته. مردم هنوز در خانه‌هایشان‌اند. اگر ستون خودرویی سایه با پدافند تازه به شهر برسد، دیگر هیچ هواپیمایی نزدیک نیلدار نمی‌شود.',
  brief: 'از کوه سرازیر شو و روی رودخانه، چسبیده به جنگل پرواز کن. آتشبار پنهان میان درخت‌ها را بزن، بعد ستون خودرویی را پیش از رسیدن به شهر متوقف کن. آخر سر برج فرمان سایه در حاشیهٔ شهر را بخوابان و از روی دریا خارج شو.',
  terrain: {
    seed: 2117, coastZ: -11800, coastDir: -1, fade: [1000, 13500, 0.17],
    ridge: { wavelength: 5000, height: 1650, detail: 430 },
    valley: [[600, 20000, 880], [-300, 15500, 620], [900, 11200, 350], [-500, 7200, 190], [700, 3400, 105], [-300, -600, 58], [300, -4600, 26], [-200, -8200, 11], [200, -12600, 1]],
    valleyWidth: 480, river: { w: 38, amp: 190, source: 21500, dir: -1 }, road: { off: 290, amp: 110 }, biome: 'forest',
    pads: [
      { x: -1750, z: 2300, r: 430, blend: 700, h: 150 },     // آتشبار میان جنگل
      { x: -3300, z: -6900, r: 620, blend: 700, h: 26 },     // پایگاه سایه
      { x: 1750, z: -8300, r: 2050, blend: 900, h: 13 },     // شهر نیلدار
    ],
  },
  start: { x: 500, y: 2350, z: 20500, heading: 356, speed: 260 },
  sites: [
    { id: 'forest', x: -1750, z: 2300, system: 'crotale', tag: 'forest', radar: [0, 0], launchers: [[-150, 110], [160, 90]], depots: [{ at: [-40, -200], tag: 'forest', name: 'انبار پنهان' }], aaa: [[-190, -130], [150, -170]] },
    { id: 'shadow', x: -3300, z: -6900, system: 'crotale', tag: 'hq', radar: [170, 130], command: [-60, 130], launchers: [[300, -60], [-260, 40]], tower: { at: [0, 0], tag: 'hq' },
      tanks: [[-180, -230], [-145, -205], [-210, -200]], depots: [{ at: [150, -240], name: 'انبار سایه' }], aaa: [[90, 260], [-300, 220], [330, -260], [-60, -330]] },
  ],
  convoy: { tag: 'convoy', n: 6, from: 1700, to: -6300, speed: 11 },
  town: { x: 1750, z: -8300, r: 1850, count: 760, block: 92, rot: 0.12, tall: 150 },
  patrol: { x: -200, z: -7600, alt: 1700, r: 2600 },
  reinforcement: { x: 11000, z: -15500, alt: 2400, delay: 14 },
  exit: { x: 0, z: -18500, r: 3000 },
  bounds: 24000, siteApproach: 6800,
  stages: [
    { id: 'ingress', name: 'گذر از کوه', kind: 'reach', text: 'روی رودخانه تا جنگل پایین برو', site: 0 },
    { id: 'forest', name: 'آتشبار جنگل', kind: 'destroy', text: 'رادار و انبار پنهان را بزن', say: 'forestSite' },
    { id: 'convoy', name: 'ستون خودرویی', kind: 'destroy', text: 'ستون را پیش از رسیدن به شهر بزن', say: 'convoy' },
    { id: 'hq', name: 'برج سایه', kind: 'destroy', text: 'رادار و برج فرمان سایه را بزن', say: 'convoyDown' },
    { id: 'air', name: 'برتری هوایی', kind: 'air', text: 'جنگنده‌های سایه را بزن', say: 'towerDown' },
    { id: 'egress', name: 'خروج', kind: 'exit', text: 'از روی دریا خارج شو', say: 'airClear2' },
  ],
  bonus: 'همهٔ توپ‌های ضدهوایی را خاموش کن', note: 'مردم نیلدار هنوز در شهرند؛ ساختمان‌ها هدف نیستند و زدنشان امتیاز کم می‌کند.', place: 'از کوه تا جنگل، رودخانه و شهر ساحلی نیلدار', goalWin: 'نیلدار آزاد شد و صدای سایه از رادیو افتاد.',
  lines: { start: 'start2', valley: 'valley2', high: 'high2', win: 'win2', ace: 'ace2' },
};
const COAST: MissionDef = {
  id: 'silent-harbor', name: 'بندر خاموش', seed: 2203,
  story: 'رد رهبر سایه به بندر مهرگان می‌رسد. سکوهای موشکی‌اش را همان‌جا پنهان کرده و سه روز دیگر آمادهٔ شلیک می‌شوند. این بار فقط یک خلبان نیستی، شاهین: سرهنگ رستمی کلید اتاق جنگ را هم به تو داده. اول با موشک راه را باز کن، بعد خودت برو و کار را تمام کن.',
  brief: 'در اتاق جنگ دشمن را شناسایی کن، سکو و موشک و مسیر و زمان را بچین و شلیک کن. هر چه با موشک بخوابد، در پرواز دیگر سر راهت نیست. بعد با جت برو و زاغهٔ موشک و برج فرمان را، اگر هنوز سرپا هستند، بزن.',
  terrain: {
    seed: 2203, coastZ: 11300, fade: [5200, -4200, 0.16],
    ridge: { wavelength: 5200, height: 1500, detail: 420 },
    valley: [[300, 12500, 1], [100, 9000, 6], [-200, 6500, 22], [700, 3000, 60], [-300, -600, 140], [600, -4600, 270], [-300, -8800, 420], [500, -14500, 600]],
    valleyWidth: 470, river: { w: 26, amp: 160, source: -14000, dir: 1 }, road: { off: 230, amp: 95 }, biome: 'dry',
    pads: [
      { x: -1900, z: 900, r: 620, blend: 1000, h: 190 },     // هاوک
      { x: 6600, z: 2600, r: 1350, blend: 1300, h: 70 },     // فرودگاه
      { x: 2900, z: 6300, r: 430, blend: 600, h: 24 },       // نیروگاه
      { x: -6200, z: 4500, r: 640, blend: 1000, h: 80 },     // زاغهٔ موشک
      { x: -2500, z: 7800, r: 420, blend: 600, h: 20 },      // برج فرمان
      { x: 800, z: 7900, r: 1450, blend: 900, h: 11 },       // شهر مهرگان
      { x: -6900, z: -9800, r: 260, blend: 900, h: 640 },    // سکوی سیاه‌کوه
      { x: 1700, z: -11600, r: 260, blend: 800, h: 560 },    // سکوی دره
      { x: 7200, z: -8800, r: 260, blend: 900, h: 600 },     // سکوی سپیدکوه
    ],
  },
  start: { x: 200, y: 1500, z: -9800, heading: 180, speed: 260 },
  sites: [
    { id: 'hawk', x: -1900, z: 900, system: 'hawk', tag: 'hawk', radar: [0, 0], command: [150, 70], launchers: [[-270, -60], [230, -230], [120, 300]], aaa: [[-220, 220], [260, 60]] },
    { id: 'field', x: 6600, z: 2600, hangars: [{ at: [-260, 210], tag: 'field' }, { at: [40, 210], tag: 'field' }], tanks: [[-520, 260], [-480, 300], [-560, 300]], aaa: [[-420, -190], [420, 230]] },
    { id: 'power', x: 2900, z: 6300, power: [0, 0], aaa: [[-190, -150], [180, 160]] },
    { id: 'depot', x: -6200, z: 4500, system: 'crotale', radar: [0, 0], launchers: [[-190, 120], [200, 150]],
      depots: [{ at: [-110, -260], tag: 'depot', name: 'زاغهٔ موشک' }, { at: [50, -290], tag: 'depot', name: 'زاغهٔ موشک' }, { at: [200, -240], tag: 'depot', name: 'سکوی موشک' }], tanks: [[-260, -120], [-300, -150]], aaa: [[-320, -260], [330, -120], [60, 320]] },
    { id: 'hq', x: -2500, z: 7800, system: 'crotale', tower: { at: [0, 0], tag: 'hq' }, radar: [170, 120], launchers: [[250, -90], [-220, 60]], aaa: [[-120, -230], [90, 260]] },
  ],
  town: { x: 800, z: 7900, r: 1300, count: 470, block: 90, rot: 0.2, tall: 110 },
  patrol: { x: -400, z: 4200, alt: 1500, r: 2500 },
  reinforcement: { x: 12500, z: 11000, alt: 2300, delay: 12 },
  exit: { x: 200, z: -8500, r: 3200 },
  bounds: 24000, siteApproach: 7000,
  stages: [
    { id: 'strike', name: 'حملهٔ موشکی', kind: 'strike', text: 'حمله را در اتاق جنگ بچین' },
    { id: 'depot', name: 'زاغهٔ موشک', kind: 'destroy', text: 'زاغه‌های موشک را منفجر کن', say: 'toDepot3' },
    { id: 'hq', name: 'برج فرمان', kind: 'destroy', text: 'برج فرمان سایه را بخوابان', say: 'toHq3' },
    { id: 'air', name: 'برتری هوایی', kind: 'air', text: 'جنگنده‌های سایه را بزن', say: 'toAir3' },
    { id: 'egress', name: 'بازگشت', kind: 'exit', text: 'به سمت کوه برگرد', say: 'airClear3' },
  ],
  bonus: 'همهٔ توپ‌های ضدهوایی را خاموش کن', note: 'نیروگاه برق مردم هم هست: خاموشش کن، منفجرش نکن. سرجنگی‌های بالستیک کنار شهر ممکن است به خانه‌ها بخورند.', place: 'ساحل خلیج فارس، از سکوهای کوهستان تا بندر مهرگان', goalWin: 'سکوهای سایه از کار افتاد و بندر مهرگان آزاد شد.',
  lines: { start: 'start3', win: 'win3', ace: 'ace3' },
  strike: {
    launchers: [
      { id: 'west', name: 'سکوی سیاه‌کوه', x: -6900, z: -9800, heading: 170, weapons: ['drone', 'cruise'] },
      { id: 'mid', name: 'سکوی دره', x: 1700, z: -11600, heading: 180, weapons: ['multi', 'drone'] },
      { id: 'east', name: 'سکوی سپیدکوه', x: 7200, z: -8800, heading: 190, weapons: ['cruise', 'graphite'] },
    ],
    targets: [
      { id: 'hawk', name: 'رادار هاوک', site: 0, known: true, effect: 'در پرواز هیچ موشک هاوکی دنبالت نمی‌آید.', ifLeft: 'رادار هاوک از دوازده کیلومتری به تو شلیک می‌کند.' },
      { id: 'field', name: 'آشیانهٔ جنگنده‌ها', site: 1, known: true, effect: 'نصف جنگنده‌هایشان از زمین بلند نمی‌شوند.', ifLeft: 'همهٔ جنگنده‌ها در آسمان منتظرت‌اند.' },
      { id: 'power', name: 'نیروگاه برق', site: 2, known: true, effect: 'رادارها در شروع پرواز خاموش‌اند و توپ‌ها کورکورانه می‌زنند.', ifLeft: 'پدافند برق دارد و بیدار است.' },
      { id: 'depot', name: 'زاغهٔ موشک', site: 3, known: false, suspect: { x: -5400, z: 5000, r: 2200 }, must: true, effect: 'هدف اصلی خوابید؛ لازم نیست سراغش بروی.', ifLeft: 'باید خودت با جت بزنی‌اش.' },
      { id: 'hq', name: 'برج فرمان سایه', site: 4, known: false, suspect: { x: -1900, z: 7300, r: 1700 }, must: true, effect: 'رهبر سایه خبردار نمی‌شود و نمی‌آید.', ifLeft: 'باید خودت بزنی‌اش، و رهبر سایه هم می‌آید.' },
    ],
    view: { x: 0, z: -900, yaw: Math.PI, pitch: 0.88, dist: 21000 },
    runway: { x: 6600, z: 2520, l: 1900, w: 46, heading: 0 },
  },
};
for (const m of [ZAGROS, FOREST, COAST]) m.terrain.town = m.town;
export const MISSIONS: MissionDef[] = [ZAGROS, FOREST, COAST];
/** مأموریت جاری؛ پیش از ساختن Sim با setMission عوض می‌شود */
export let MISSION: MissionDef = ZAGROS;
export const setMission = (id: string) => { MISSION = MISSIONS.find(m => m.id === id) ?? MISSIONS[0]; return MISSION; };
export const SCORE = { air: 350, ace: 600, noDamage: 300, accuracy: 250, civilian: -400, complete: 800, bonus: 400,
  /** حملهٔ موشکی: هر هدف اصلی که با موشک بخوابد، هر واحد بودجهٔ مانده، و سهم پرواز وقتی خلبان خودکار برده باشد */
  strikeTarget: 450, budget: 6, autopilot: 0.75 };
