// آمار تقریبی و متعادل‌شده برای بازی. زاویه‌ها درجه، جرم کیلوگرم، نیرو نیوتن.
export const AIRCRAFT = {
  f35: {
    name: 'F-35', role: 'پنهان‌کار، بهترین حسگر', length: 15.7, span: 10.7, height: 4.4, radius: 7,
    mass: 15200, fuel: 6200, hp: 100,
    aero: { S: 42.7, cd0: 0.0205, k: 0.155, clA: 3.3, aCrit: 24, nMax: 9, nMin: -3, dragRise: 1.7,
      thrustMil: 128000, thrustAB: 195000, rollMax: 210, pitchMax: 42, yawMax: 16, tauRoll: 0.2, tauPitch: 0.22, spool: 1.5 },
    burn: { mil: 2.2, ab: 9.5 },             // کیلوگرم بر ثانیه، فشرده‌شده برای بازی
    rcs: { clean: 0.05, perStore: 0.024, bay: 0.55, gear: 0.6 },
    gunRounds: 540, gun: 'gau22', missile: 'aim9x', agm: 'spear3', agmCount: 8, external: 4, internal: 4, flares: 60,
    sensors: { range: 17000, lockCone: 38 },
  },
  mig29: {
    name: 'MiG-29', role: 'نبرد نزدیک', length: 17.3, span: 11.4, height: 4.7, radius: 7.5,
    mass: 12200, fuel: 3400, hp: 100,
    aero: { S: 38, cd0: 0.0245, k: 0.165, clA: 3.35, aCrit: 25, nMax: 9, nMin: -3, dragRise: 1.6,
      thrustMil: 100000, thrustAB: 160000, rollMax: 200, pitchMax: 40, yawMax: 16, tauRoll: 0.24, tauPitch: 0.26, spool: 1.7 },
    burn: { mil: 1.4, ab: 5 },
    rcs: { clean: 4, perStore: 0.2, bay: 0, gear: 1 },
    gunRounds: 300, gun: 'gsh30', missile: 'r73', agm: '', agmCount: 0, external: 4, internal: 0, flares: 24,
    sensors: { range: 14000, lockCone: 30 },
  },
};
