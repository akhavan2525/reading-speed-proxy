// هر رنگ یک معنی ثابت دارد. فقط از همین‌جا خوانده شود.
export const PALETTE = {
  bg: '#020406', ally: '#6C9BFF', own: '#DDF4FF', ownAccent: '#35D6FF', cockpit: '#C6F24E',
  enemy: '#FF6B5E', danger: '#FF4FA3', neutral: '#8A949C',
  land: '#2FAF8F', desert: '#A8803A', sea: '#1F6FB5', city: '#9B7BFF',
  yellow: '#FFD84A', orange: '#FF8A2A', red: '#FF3B2A', white: '#FFFFFF',
};

// حالت کوررنگی: دشمن به نارنجی روشن و پدافند به زرد می‌رود؛ شکل نشانه‌ها هم در هر دو حالت فرق دارد.
export const PALETTE_CB = { ...PALETTE, enemy: '#FFB000', danger: '#FFF06A', cockpit: '#7FE8FF', ally: '#5A8DFF' };

export const SCHEMES = [
  { id: 'ice', name: 'یخ و فیروزه', body: '#DDF4FF', wing: '#35D6FF' },
  { id: 'gulf', name: 'خلیج فارس', body: '#9FD8FF', wing: '#2F86FF' },
  { id: 'desert', name: 'کویر', body: '#FFE9C4', wing: '#E0A94A' },
  { id: 'turquoise', name: 'کاشی', body: '#D6FFF6', wing: '#1FD1B0' },
  { id: 'dusk', name: 'شامگاه', body: '#EBDDFF', wing: '#A98BFF' },
  { id: 'ghost', name: 'خاکستر', body: '#C9D3DA', wing: '#7F93A3' },
  { id: 'saffron', name: 'زعفران', body: '#FFF6D8', wing: '#FFC83D' },
];

/** رنگ بدنه در ظاهر واقعی. tape نوار جاذب رادار روی درزهاست */
export const PAINTS = [
  { id: 'f35', name: 'خاکستری F-35', body: '#666b70', wing: '#5f6469', tape: '#83888c', metal: 0.32, rough: 0.4, carbon: 0 },
  { id: 'chrome', name: 'فلزی براق', body: '#b9c0c6', wing: '#b4bbc2', tape: '#9aa2a9', metal: 0.95, rough: 0.2, carbon: 0 },
  { id: 'carbon', name: 'کربنی سیاه', body: '#34373b', wing: '#303337', tape: '#4a4e53', metal: 0.35, rough: 0.3, carbon: 1 },
  { id: 'sand', name: 'کویری', body: '#a08a68', wing: '#957e5c', tape: '#b7a283', metal: 0.3, rough: 0.46, carbon: 0 },
  { id: 'sea', name: 'آبی خلیج فارس', body: '#5b7288', wing: '#4d667e', tape: '#8094a6', metal: 0.45, rough: 0.38, carbon: 0 },
];

// حال‌وهوای رنگی. زمینه در همه تیره می‌ماند.
export const MOODS = {
  day: { name: 'روز آفتابی', fog: '#0a1620', horizon: '#1f5a78', glow: '#3a6d80', sun: '#fff3d0', sunSize: 1.3, sunAz: 250, sunEl: 40, stars: 0, land: '#3cc79f', desert: '#c99a4a', peak: '#d8fff2', sea: '#2f86d8', gain: 1.15, cloud: '#5b8299' },
  night: { name: 'شب مهتابی', fog: '#04090f', horizon: '#0c2a3c', glow: '#103a4a', sun: '#cfe6ff', sunSize: 0.9, sunAz: 205, sunEl: 24, stars: 1, land: '#2FAF8F', desert: '#A8803A', peak: '#8fe8d2', sea: '#1F6FB5', gain: 1, cloud: '#35556b' },
  dusk: { name: 'غروب', fog: '#0a0608', horizon: '#54200f', glow: '#6b2b12', sun: '#ff9a4a', sunSize: 1.9, sunAz: 292, sunEl: 5, stars: 0.35, land: '#4e9e74', desert: '#C07F35', peak: '#ffc48a', sea: '#2a62a8', gain: 1.05, cloud: '#6b4335' },
  dawn: { name: 'سپیده‌دم', fog: '#070710', horizon: '#33235a', glow: '#4b2f6e', sun: '#ffc2dc', sunSize: 1.5, sunAz: 82, sunEl: 4, stars: 0.5, land: '#37a79c', desert: '#a97f58', peak: '#e2c6ff', sea: '#3b68c4', gain: 1, cloud: '#514b75' },
};
