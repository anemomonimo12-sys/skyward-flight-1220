// Staged screenshot scenes (?shot=cover|runway|cockpit|title): each sets the
// real aircraft/sortie state mid-flight so the frame is the game's own render.
import { newAircraft } from './flight.js';
import { newSortie } from './missions.js';

export function stageShot(name) {
  const a = newAircraft();
  if (name === 'runway') {
    const sortie = newSortie(0, 1450);
    sortie.phase = 'landing'; sortie.ringIndex = 3; sortie.ringsHit = 3;
    sortie.cargo.aboard = false;
    sortie.cargo.result = { off: 24, bullseye: true, hit: true };
    sortie.message = 'Crate bullseye! Line up on the strip, 70 kt, gentle flare.';
    Object.assign(a, { x: 26, y: 74, z: 640, heading: -0.045, pitch: -0.055, roll: 0.06, speed: 37, throttle: 0.32, airborne: true, fuel: 61 });
    return { a, sortie, screen: 'flying', cameraMode: 'chase' };
  }
  if (name === 'cockpit') {
    const sortie = newSortie(2, 3900);
    sortie.phase = 'rings'; sortie.ringIndex = 1; sortie.ringsHit = 1;
    sortie.message = 'Dusk run: ring 2 over the east ridge, wind gusting.';
    Object.assign(a, { x: 742, y: 224, z: -812, heading: 0.79, pitch: 0.01, roll: -0.1, speed: 58, throttle: 0.78, airborne: true, fuel: 44 });
    return { a, sortie, screen: 'flying', cameraMode: 'cockpit' };
  }
  if (name === 'title') {
    const sortie = newSortie(0, 0);
    Object.assign(a, { x: 300, y: 210, z: 260, heading: -0.5, pitch: 0.03, roll: 0.22, speed: 54, throttle: 0.8, airborne: true, fuel: 88 });
    return { a, sortie, screen: 'title', cameraMode: 'chase' };
  }
  // cover: banking toward the first amber ring over the coast, town beyond.
  const sortie = newSortie(0, 500);
  sortie.phase = 'rings'; sortie.ringIndex = 0;
  sortie.message = 'Airborne. Thread ring 1 of 3 — follow the amber marker.';
  Object.assign(a, { x: -64, y: 162, z: -392, heading: -0.27, pitch: 0.015, roll: -0.19, speed: 56, throttle: 0.82, airborne: true, fuel: 84 });
  return { a, sortie, screen: 'flying', cameraMode: 'chase' };
}
