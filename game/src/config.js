// Skyward Courier: shared tuning for the aircraft, the island and the three sorties.
export const WORLD = {
  seaLevel: 0,
  islandRadius: 2100,
  runway: { x: 0, z: 0, length: 460, width: 38, heading: 0, elevation: 7 },
  town: { x: 620, z: -520 },
  lighthouse: { x: -980, z: -760 },
  lake: { x: 430, z: 640, radius: 330 },
};

export const PLANE = {
  maxSpeed: 92, // m/s at full throttle, level
  stallSpeed: 24,
  rotateSpeed: 31,
  maxThrottle: 1,
  pitchRate: 0.85, // rad/s at full stick
  rollRate: 1.9,
  turnFromRoll: 0.62,
  gravity: 9.81,
  fuelCapacity: 100,
  fuelBurn: 0.3, // units/s at full throttle
};

// Each sortie: rings to thread, one cargo drop, then land back on the strip.
// Later sorties add wind, tighter rings, less light and a longer route.
export const SORTIES = [
  {
    name: 'Sortie 1 · Morning Post',
    brief: 'Take off north, thread 3 rings, drop the mail over the meadow, land home.',
    sky: 'morning',
    wind: 0,
    ringRadius: 34,
    rings: [
      { x: -180, y: 150, z: -760 },
      { x: 260, y: 305, z: -1250 },
      { x: 700, y: 250, z: -820 },
    ],
    cargo: { x: 520, z: -240, radius: 95, label: 'Meadow drop zone' },
  },
  {
    name: 'Sortie 2 · Harbour Run',
    brief: 'Crosswind is up. 4 rings, drop medicine by the lighthouse, mind the ridge.',
    sky: 'afternoon',
    wind: 5.5,
    ringRadius: 28,
    rings: [
      { x: -520, y: 190, z: -620 },
      { x: -1050, y: 240, z: -980 },
      { x: -700, y: 300, z: -1500 },
      { x: 60, y: 260, z: -1650 },
    ],
    cargo: { x: -900, z: -660, radius: 80, label: 'Lighthouse drop zone' },
  },
  {
    name: 'Sortie 3 · Dusk Delivery',
    brief: 'Last light, gusting wind, 5 tight rings and a town drop. Bring her home.',
    sky: 'dusk',
    wind: 9,
    ringRadius: 23,
    rings: [
      { x: 420, y: 170, z: -560 },
      { x: 980, y: 230, z: -1050 },
      { x: 520, y: 330, z: -1620 },
      { x: -420, y: 345, z: -1450 },
      { x: -260, y: 190, z: -700 },
    ],
    cargo: { x: 620, z: -430, radius: 70, label: 'Town green drop zone' },
  },
];

export const SKIES = {
  morning: { top: '#2e6fb8', mid: '#7db6e4', horizon: '#f6d9a8', sun: '#fff3c4', fog: 'rgba(214,232,245,', sunDir: [-0.55, 0.42, -0.72] },
  afternoon: { top: '#1f5fae', mid: '#5ea3dd', horizon: '#cfe8f2', sun: '#ffffff', fog: 'rgba(198,226,242,', sunDir: [0.35, 0.78, -0.45] },
  dusk: { top: '#2b2a5e', mid: '#8a4f7d', horizon: '#ff9a56', sun: '#ffb347', fog: 'rgba(238,176,140,', sunDir: [-0.82, 0.16, -0.42] },
};

export const SCORE = { ring: 250, cargoBullseye: 600, cargoHit: 350, landing: 400, smoothLanding: 250 };
