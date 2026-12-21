// Skyward Courier: fly three mail sorties over Ember Isle — takeoff, thread
// the rings, drop the cargo, land home — as light and weather close in.
import { SORTIES } from './config.js';
import { newAircraft, stepFlight } from './flight.js';
import { newSortie, stepSortie, dropCargo } from './missions.js';
import { drawWorld } from './render.js';
import { drawHud, drawTitle, drawDebrief } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const audio = createAudio();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const game = {
  screen: 'title', // title | flying | debrief | crashed | complete
  cameraMode: 'chase',
  paused: false,
  a: newAircraft(),
  sortie: newSortie(0, 0),
  best: loadBest(),
  time: 0,
};

function loadBest() {
  try { return Number(localStorage.getItem('skyward-courier-best')) || 0; } catch { return 0; }
}
function saveBest(score) {
  if (score <= game.best) return;
  game.best = score;
  try { localStorage.setItem('skyward-courier-best', String(score)); } catch { /* private mode */ }
}

function startSortie(index, carryScore, keepDamage = 0) {
  game.a = newAircraft();
  game.a.damage = keepDamage;
  game.sortie = newSortie(index, carryScore);
  game.screen = 'flying';
  game.paused = false;
  announce(`${SORTIES[index].name}. ${SORTIES[index].brief}`);
}

function announce(msg) { status.textContent = msg; }

const input = createInput(canvas, {
  onKey(code) {
    audio.start();
    if (code === 'KeyM') { announce(audio.toggleMute() ? 'Sound off' : 'Sound on'); return; }
    if (game.screen === 'title' && (code === 'Enter' || code === 'Click' || code === 'Space')) {
      startSortie(0, 0);
      return;
    }
    if (game.screen === 'debrief' && (code === 'Enter' || code === 'Click')) {
      startSortie(game.sortie.index + 1, game.sortie.score, Math.max(0, game.a.damage - 30));
      return;
    }
    if ((game.screen === 'crashed' || game.screen === 'complete') && (code === 'KeyR' || code === 'Enter' || code === 'Click')) {
      if (game.screen === 'crashed') startSortie(game.sortie.index, game.sortie.score - sortieEarned());
      else startSortie(0, 0);
      return;
    }
    if (game.screen !== 'flying') return;
    if (code === 'KeyC') game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
    if (code === 'KeyP') game.paused = !game.paused;
    if (code === 'KeyX' && dropCargo(game.sortie, game.a)) announce('Cargo away');
    if (code === 'KeyR') startSortie(game.sortie.index, game.sortie.score - sortieEarned());
  },
});

function sortieEarned() {
  // Points banked before this sortie began, so a refly never double-counts.
  return game.sortie.ringsHit * 250;
}

function step(dt) {
  game.time += dt;
  if (game.screen === 'title') {
    // Attract flight: the courier circles the island behind the title.
    const t = game.time * 0.045;
    Object.assign(game.a, {
      x: Math.sin(t) * 780, z: Math.cos(t) * 780 - 260, y: 235 + Math.sin(game.time * 0.4) * 22,
      heading: t + Math.PI / 2 + Math.PI, pitch: 0.02, roll: 0.34, speed: 56, throttle: 0.8, airborne: true,
    });
    game.a.propAngle += dt * 46;
    return;
  }
  if (game.screen !== 'flying' || game.paused) return;
  const a = game.a, sortie = game.sortie;
  stepFlight(a, input.stick(), dt, sortie.def.wind);
  if (a.touchdown) {
    sortie.landingQuality = a.touchdown.quality;
    announce(`Touchdown: ${a.touchdown.quality}`);
  }
  const event = stepSortie(sortie, a, dt);
  if (event) { audio.event(event); announce(sortie.message); }
  if (a.crashed) {
    game.screen = 'crashed';
    audio.event('crash');
    saveBest(sortie.score);
    announce(`Crashed. ${a.crashReason}`);
  } else if (sortie.phase === 'done') {
    saveBest(sortie.score);
    game.screen = sortie.index >= SORTIES.length - 1 ? 'complete' : 'debrief';
    announce(sortie.message);
  }
  audio.update(a);
}

function draw() {
  const w = canvas.width, h = canvas.height;
  const view = { a: game.a, sortie: game.sortie, cameraMode: game.cameraMode, time: game.time, screen: game.screen };
  const cam = drawWorld(ctx, w, h, view);
  if (game.screen === 'title') drawTitle(ctx, w, h, game.best);
  else {
    drawHud(ctx, w, h, view, cam);
    if (game.screen !== 'flying') drawDebrief(ctx, w, h, view);
    if (game.paused) {
      ctx.fillStyle = 'rgba(6,16,26,0.4)'; ctx.fillRect(0, 0, w, h);
      ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
      ctx.fillText('PAUSED — P to resume', w / 2, h / 2);
    }
  }
}

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

if (shot) {
  const staged = stageShot(shot);
  game.a = staged.a; game.sortie = staged.sortie;
  game.screen = staged.screen; game.cameraMode = staged.cameraMode;
  game.time = 12.4;
  game.a.propAngle = 0.7;
  // Redraw the staged frame continuously so it is presented like live play.
  const still = () => { draw(); requestAnimationFrame(still); };
  requestAnimationFrame(still);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
