// Aircraft state and step: throttle, pitch/roll stick, stall, wind drift,
// ground roll, touchdown quality and crash/damage judgement.
import { PLANE, WORLD } from './config.js';
import { terrainHeight, onRunway } from './terrain.js';

export function newAircraft() {
  return {
    x: WORLD.runway.x, y: WORLD.runway.elevation + 1.6, z: WORLD.runway.z + 185,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    fuel: PLANE.fuelCapacity, damage: 0,
    airborne: false, crashed: false, crashReason: '',
    touchdown: null, // {quality, verticalSpeed} set on the frame of contact
    propAngle: 0, time: 0,
  };
}

/** Unit forward vector from heading/pitch. North is -z, heading 0. */
export function forwardVector(a) {
  const cp = Math.cos(a.pitch);
  return { x: Math.sin(a.heading) * cp, y: Math.sin(a.pitch), z: -Math.cos(a.heading) * cp };
}

export function altitudeAboveGround(a) {
  return a.y - terrainHeight(a.x, a.z);
}

/**
 * Advance the aircraft by dt seconds.
 * stick: {pitch: -1..1 (pull +), roll: -1..1, throttleDelta, brake}
 * wind: crosswind strength in m/s, gusting with time.
 */
export function stepFlight(a, stick, dt, wind) {
  a.touchdown = null;
  if (a.crashed) return;
  a.time += dt;
  a.throttle = clamp(a.throttle + stick.throttleDelta * dt * 0.55, 0, 1);
  if (a.fuel <= 0) a.throttle = 0;
  a.fuel = Math.max(0, a.fuel - a.throttle * PLANE.fuelBurn * dt);
  a.propAngle += dt * (4 + a.throttle * 55);

  const authority = clamp(a.speed / 46, 0.18, 1); // controls bite with airflow
  const stalled = a.airborne && a.speed < PLANE.stallSpeed;
  a.roll += (stick.roll * 1.05 - a.roll) * Math.min(1, dt * (2.2 + authority * 2.4));
  const pitchTarget = stick.pitch * 0.52 - (stalled ? 0.34 : 0);
  a.pitch += (pitchTarget - a.pitch) * Math.min(1, dt * (1.6 + authority * 1.8));
  if (a.airborne) a.heading += Math.sin(a.roll) * PLANE.turnFromRoll * authority * dt * (46 / Math.max(30, a.speed)) * 1.55;

  // Energy: thrust vs drag, gravity along the flight path, brake drag.
  const thrust = a.throttle * 15.5;
  const drag = 0.00185 * a.speed * a.speed + (stick.brake ? 11 : 0) + Math.abs(a.roll) * 1.6 + (a.airborne ? 0 : 2.4); // rolling resistance
  a.speed += (thrust - drag - Math.sin(a.pitch) * PLANE.gravity * 0.92) * dt;
  a.speed = clamp(a.speed, 0, 118);

  const f = forwardVector(a);
  const liftSink = stalled ? -(PLANE.stallSpeed - a.speed) * 0.55 : 0;
  const gust = wind * (0.7 + 0.5 * Math.sin(a.time * 0.9) + 0.3 * Math.sin(a.time * 2.7));
  const prevY = a.y;
  a.x += (f.x * a.speed + (a.airborne ? gust : 0)) * dt;
  a.z += f.z * a.speed * dt;
  a.y += (f.y * a.speed + liftSink) * dt;
  a.verticalSpeed = dt > 0 ? (a.y - prevY) / dt : 0;

  const ground = Math.max(terrainHeight(a.x, a.z), WORLD.seaLevel);
  const gearHeight = 1.6;
  if (!a.airborne) {
    a.y = ground + gearHeight;
    if (a.speed > 2 && a.speed < 24) a.heading += stick.roll * dt * 0.55; // taxi steering
    a.pitch *= Math.max(0, 1 - dt * 6);
    a.roll *= Math.max(0, 1 - dt * 6);
    // Rotate and lift off once the wing is flying and the pilot pulls.
    if (a.speed > PLANE.rotateSpeed && stick.pitch > 0.25) {
      a.airborne = true;
      a.pitch = 0.16;
      a.y += 0.4;
    } else if (a.speed > 64) {
      a.airborne = true; // rolled off the end / ground effect takes her up
      a.pitch = 0.05;
    }
    // Running off the plateau edge at speed is a very bad day.
    if (!onRunway(a.x, a.z) && a.speed > 26 && terrainHeight(a.x, a.z) < WORLD.runway.elevation - 6) {
      a.airborne = true;
    }
    return;
  }

  if (a.y <= ground + gearHeight) {
    const vs = a.verticalSpeed;
    const overWater = terrainHeight(a.x, a.z) < 1;
    const paved = onRunway(a.x, a.z);
    const aligned = Math.abs(Math.sin(a.heading)) < 0.34;
    a.y = ground + gearHeight;
    if (overWater) return crash(a, 'Ditched in the sea — the courier swims home.');
    if (vs < -7.5 || Math.abs(a.roll) > 0.9 || a.speed > 78) {
      return crash(a, vs < -7.5 ? 'Came down far too hard and the gear folded.' : 'Touched down sideways and ground-looped.');
    }
    if (!paved && a.speed > 50) return crash(a, 'Rough-field landing at speed tore the undercarriage off.');
    a.airborne = false;
    a.pitch = 0; a.roll = 0;
    const quality = vs > -1.6 && aligned && paved && Math.abs(a.roll) < 0.18 ? 'greased' : vs > -3.4 && paved && Math.abs(a.roll) < 0.45 ? 'firm' : 'rough';
    if (quality === 'rough') a.damage = Math.min(100, a.damage + 18);
    if (quality === 'firm') a.damage = Math.min(100, a.damage + 4);
    a.touchdown = { quality, verticalSpeed: vs, paved };
    if (a.damage >= 100) crash(a, 'The airframe had taken one landing too many.');
  }
  // Scraping a ridge at speed without quite landing on it.
  if (a.airborne && altitudeAboveGround(a) < 2.2 && a.speed > 55 && a.verticalSpeed < 1) {
    a.damage = Math.min(100, a.damage + dt * 26);
    if (a.damage >= 100) crash(a, 'Clipped the ridge once too often.');
  }
}

function crash(a, reason) {
  a.crashed = true;
  a.crashReason = reason;
  a.damage = 100;
  a.speed = 0;
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/** Heading in degrees 0..359 for the compass tape. */
export function headingDegrees(a) {
  return ((a.heading * 180) / Math.PI % 360 + 360) % 360;
}
