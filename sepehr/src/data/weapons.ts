export const GUNS = {
  gau22: { name: 'GAU-22', caliber: 25, rate: 50, speed: 1050, life: 2.6, spread: 0.0026, damage: 11, splash: 7, heatUp: 0.3, heatDown: 0.34, offset: [-0.9, 0.55, -3.6] },
  gsh30: { name: 'GSh-30-1', caliber: 30, rate: 24, speed: 900, life: 2.4, spread: 0.004, damage: 11, splash: 4, heatUp: 0.4, heatDown: 0.4, offset: [-1, 0.3, -4] },
};

// شتاب‌ها متر بر مجذور ثانیه. ccm: مقاومت در برابر فریب (۰ تا ۱)
export const MISSILES = {
  aim9x: { name: 'AIM-9X', kind: 'ir', delay: 0.28, burn: 3.6, accel: 235, drag: 0.00016, induced: 2.6, gMax: 38, nav: 4, tau: 0.09,
    gimbal: 75, seekerFov: 7, fuze: 9, damage: 125, life: 14, range: 6500, minRange: 350, groundRange: 4200, ccm: 0.55, dud: 0.05, lockTime: 1.0, length: 3 },
  r73: { name: 'R-73', kind: 'ir', delay: 0.25, burn: 3.3, accel: 220, drag: 0.00017, induced: 3.4, gMax: 15, nav: 3.2, tau: 0.34,
    gimbal: 60, seekerFov: 8, fuze: 7, damage: 100, life: 14, range: 5200, minRange: 450, groundRange: 0, ccm: 0.35, dud: 0.08, lockTime: 1.4, length: 2.9 },
  hawk: { name: 'هاوک', kind: 'radar', delay: 0.1, burn: 5.5, accel: 190, drag: 0.00017, induced: 3.4, gMax: 17, nav: 3.4, tau: 0.3,
    gimbal: 80, seekerFov: 10, fuze: 13, damage: 95, life: 24, range: 13000, minRange: 1200, groundRange: 0, ccm: 0.45, dud: 0.06, lockTime: 0, length: 5 },
};

export const COUNTERMEASURE = { perPress: 2, cooldown: 0.45, flareLife: 3.6, flareHot: 2.6, chaffLife: 4.5 };
