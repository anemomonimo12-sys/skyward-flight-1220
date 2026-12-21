// Ember Isle: an analytic heightfield (no assets) with a flattened runway
// plateau, a lake basin, a town shelf and a lighthouse headland.
import { WORLD } from './config.js';

const PEAKS = [
  { x: -650, z: -1350, h: 330, r: 620 },
  { x: 250, z: -1550, h: 270, r: 560 },
  { x: 1050, z: -700, h: 210, r: 520 },
  { x: -1250, z: -250, h: 180, r: 480 },
  { x: 900, z: 500, h: 150, r: 520 },
  { x: -500, z: 850, h: 130, r: 560 },
  { x: 150, z: 1250, h: 95, r: 600 },
];

function smoothstep(a, b, t) {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

function rollingHills(x, z) {
  return (
    16 * Math.sin(x * 0.0042 + 1.7) * Math.cos(z * 0.0036 - 0.6) +
    9 * Math.sin(x * 0.011 - z * 0.007) +
    4.5 * Math.sin(x * 0.027 + z * 0.019)
  );
}

/** Terrain height in metres at world (x, z); below sea level is seabed. */
export function terrainHeight(x, z) {
  const dist = Math.hypot(x, z);
  const island = 1 - smoothstep(1250, WORLD.islandRadius, dist);
  let h = -14 + island * 46 + rollingHills(x, z) * island;
  for (const p of PEAKS) {
    const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r);
    if (d2 < 4) h += p.h * Math.exp(-d2 * 1.65) * (0.35 + 0.65 * island);
  }
  // Lake basin: carve a bowl whose floor sits under the water plane.
  const lakeD = Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z);
  h = h * smoothstep(WORLD.lake.radius * 0.55, WORLD.lake.radius, lakeD) +
    (-4) * (1 - smoothstep(WORLD.lake.radius * 0.55, WORLD.lake.radius, lakeD));
  // Town shelf and lighthouse headland: gentle flattening.
  const townD = Math.hypot(x - WORLD.town.x, z - WORLD.town.z);
  h = h * smoothstep(90, 320, townD) + 26 * (1 - smoothstep(90, 320, townD));
  const lightD = Math.hypot(x - WORLD.lighthouse.x, z - WORLD.lighthouse.z);
  h = h * smoothstep(40, 230, lightD) + 34 * (1 - smoothstep(40, 230, lightD));
  // Runway plateau: a long flat shelf the strip is painted on.
  const rw = WORLD.runway;
  const along = Math.abs(z - rw.z) / (rw.length / 2 + 130);
  const across = Math.abs(x - rw.x) / (rw.width / 2 + 95);
  const flat = 1 - smoothstep(0.72, 1.25, Math.max(along, across));
  h = h * (1 - flat) + rw.elevation * flat;
  return h;
}

/** True when (x, z) is on the paved strip itself. */
export function onRunway(x, z) {
  const rw = WORLD.runway;
  return Math.abs(x - rw.x) <= rw.width / 2 && Math.abs(z - rw.z) <= rw.length / 2;
}

/** Deterministic scatter helper so trees/houses never move between frames. */
export function scatter(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const treeRand = scatter(1220);
export const TREES = [];
for (let i = 0; i < 900; i++) {
  const x = (treeRand() - 0.5) * 3600;
  const z = (treeRand() - 0.5) * 3600;
  const h = terrainHeight(x, z);
  if (h > 9 && h < 190 && !onRunway(x, z) && Math.abs(x) > 70) {
    TREES.push({ x, z, h, size: 7 + treeRand() * 8, tone: treeRand() });
  }
}

const houseRand = scatter(77);
export const HOUSES = [];
for (let i = 0; i < 46; i++) {
  const a = houseRand() * Math.PI * 2;
  const r = 30 + houseRand() * 190;
  const x = WORLD.town.x + Math.cos(a) * r;
  const z = WORLD.town.z + Math.sin(a) * r * 0.8;
  HOUSES.push({
    x, z, h: terrainHeight(x, z),
    w: 12 + houseRand() * 12, d: 10 + houseRand() * 10,
    tall: 7 + houseRand() * 9, rot: houseRand() * Math.PI,
    roof: ['#b5502f', '#8c4a3a', '#c46a3d', '#7a5a44'][i % 4],
    wall: ['#f2e4c8', '#e8d5b5', '#f6efe0', '#dfc9a8'][i % 4],
  });
}

export const CLOUDS = [];
const cloudRand = scatter(4242);
for (let i = 0; i < 42; i++) {
  CLOUDS.push({
    x: (cloudRand() - 0.5) * 5200,
    y: 380 + cloudRand() * 260,
    z: (cloudRand() - 0.5) * 5200,
    r: 90 + cloudRand() * 190,
    puff: 4 + Math.floor(cloudRand() * 4),
    seed: cloudRand() * 10,
  });
}
