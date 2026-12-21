// Sortie objectives: takeoff, thread the rings in order, drop the cargo
// crate (it falls with the aircraft's momentum), then land back on the strip.
import { SORTIES, SCORE, WORLD } from './config.js';
import { forwardVector } from './flight.js';
import { onRunway, terrainHeight } from './terrain.js';

export function newSortie(index, carryScore) {
  const def = SORTIES[index];
  return {
    index, def,
    phase: 'takeoff', // takeoff -> rings -> cargo -> landing -> done
    ringIndex: 0,
    ringsHit: 0,
    cargo: { aboard: true, falling: null, result: null },
    score: carryScore,
    startedAt: 0,
    elapsed: 0,
    message: def.brief,
    messageAt: 0,
    landingQuality: null,
    prevSide: null,
  };
}

/** The world point the pilot should aim at right now, with a label. */
export function currentTarget(s, a) {
  if (s.phase === 'takeoff') return { x: 0, y: 120, z: -900, label: 'Climb out north' };
  if (s.phase === 'rings') {
    const r = s.def.rings[s.ringIndex];
    return { x: r.x, y: r.y, z: r.z, label: `Ring ${s.ringIndex + 1} of ${s.def.rings.length}` };
  }
  if (s.phase === 'cargo') return { x: s.def.cargo.x, y: 40, z: s.def.cargo.z, label: s.def.cargo.label };
  return { x: WORLD.runway.x, y: WORLD.runway.elevation + 30, z: WORLD.runway.z - 120, label: 'Land on the strip' };
}

function say(s, text) {
  s.message = text;
  s.messageAt = s.elapsed;
}

/** Release the crate; it keeps the aircraft's velocity and falls under gravity. */
export function dropCargo(s, a) {
  if (s.phase !== 'cargo' || !s.cargo.aboard) return false;
  const f = forwardVector(a);
  s.cargo.aboard = false;
  s.cargo.falling = {
    x: a.x, y: a.y - 2, z: a.z,
    vx: f.x * a.speed, vy: f.y * a.speed, vz: f.z * a.speed,
    spin: 0,
  };
  say(s, 'Cargo away!');
  return true;
}

/**
 * Advance objectives. Returns an event string ('ring', 'cargo-hit', 'landed',
 * 'takeoff') on the frame something completes, else null.
 */
export function stepSortie(s, a, dt) {
  s.elapsed += dt;
  if (s.phase === 'takeoff' && a.airborne && a.y > WORLD.runway.elevation + 45) {
    s.phase = 'rings';
    say(s, `Airborne. Thread ring 1 of ${s.def.rings.length} — follow the amber marker.`);
    return 'takeoff';
  }
  if (s.phase === 'rings') {
    const r = s.def.rings[s.ringIndex];
    const prev = s.def.rings[s.ringIndex - 1] || { x: 0, z: 260 };
    // Ring plane faces the incoming route: the dot-product sign flips as we pass.
    const axis = normalize(r.x - prev.x, 0, r.z - prev.z);
    const side = (a.x - r.x) * axis.x + (a.z - r.z) * axis.z;
    const dist = Math.hypot(a.x - r.x, a.y - r.y, a.z - r.z);
    if (s.prevSide !== null && ((s.prevSide < 0 && side >= 0) || (s.prevSide > 0 && side <= 0))) {
      const radial = Math.hypot(a.y - r.y, lateral(a, r, axis));
      if (radial <= s.def.ringRadius) {
        s.ringsHit += 1;
        s.score += SCORE.ring;
        s.ringIndex += 1;
        s.prevSide = null;
        if (s.ringIndex >= s.def.rings.length) {
          s.phase = 'cargo';
          say(s, `All rings threaded! Press X over ${s.def.cargo.label.toLowerCase()} to drop the crate.`);
        } else {
          say(s, `Ring threaded (+${SCORE.ring}). Next ring ahead.`);
        }
        return 'ring';
      }
      say(s, 'Missed the ring — loop back and thread it.');
    }
    if (dist < s.def.ringRadius * 0.8) { // forgiving centre pass
      s.prevSide = side;
    } else {
      s.prevSide = side;
    }
  }
  if (s.phase === 'cargo' && s.cargo.falling) {
    const c = s.cargo.falling;
    c.vy -= 9.81 * dt;
    c.vx *= 1 - dt * 0.12; c.vz *= 1 - dt * 0.12; // crate drag
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    c.spin += dt * 2.2;
    if (c.y <= terrainHeight(c.x, c.z) + 1) {
      const off = Math.hypot(c.x - s.def.cargo.x, c.z - s.def.cargo.z);
      const bullseye = off <= s.def.cargo.radius * 0.38;
      const hit = off <= s.def.cargo.radius;
      s.cargo.result = { off, bullseye, hit };
      s.cargo.falling = null;
      s.phase = 'landing';
      if (bullseye) { s.score += SCORE.cargoBullseye; say(s, `Bullseye! Crate ${Math.round(off)} m from centre (+${SCORE.cargoBullseye}). Now land home.`); }
      else if (hit) { s.score += SCORE.cargoHit; say(s, `Crate in the zone, ${Math.round(off)} m out (+${SCORE.cargoHit}). Now land home.`); }
      else say(s, `Crate missed by ${Math.round(off)} m. No points — land home anyway.`);
      return 'cargo';
    }
  }
  const onPlateau = Math.abs(a.x) < 200 && Math.abs(a.z) < 540;
  if (s.phase === 'landing' && !a.airborne && (onRunway(a.x, a.z) || onPlateau) && a.speed < 9) {
    s.phase = 'done';
    s.landingQuality = s.landingQuality || 'firm';
    s.score += SCORE.landing + (s.landingQuality === 'greased' ? SCORE.smoothLanding : 0);
    const fuelBonus = Math.round(a.fuel * 2);
    s.score += fuelBonus;
    say(s, `Down and stopped. Landing +${SCORE.landing}, fuel bonus +${fuelBonus}.`);
    return 'landed';
  }
  return null;
}

function lateral(a, r, axis) {
  // Horizontal distance from the ring centre, perpendicular to the route axis.
  const dx = a.x - r.x, dz = a.z - r.z;
  const along = dx * axis.x + dz * axis.z;
  return Math.hypot(dx - along * axis.x, dz - along * axis.z);
}

function normalize(x, y, z) {
  const m = Math.hypot(x, y, z) || 1;
  return { x: x / m, y: y / m, z: z / m };
}
