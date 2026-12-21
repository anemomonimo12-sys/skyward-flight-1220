// Lit instruments over the world: speed/altitude tapes, compass ribbon,
// artificial horizon, fuel & damage gauges, throttle quadrant, objective
// marker, island minimap, and the title / briefing / debrief panels.
import { WORLD } from './config.js';
import { headingDegrees, clamp, altitudeAboveGround } from './flight.js';
import { currentTarget } from './missions.js';

const INK = '#eaf6ff';
const AMBER = '#ffb52e';
const PANEL = 'rgba(10,22,32,0.62)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(150,210,235,0.35)'; ctx.lineWidth = 1; ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour; ctx.fillText(str, x, y);
}

export function drawHud(ctx, w, h, view, cam) {
  const { a, sortie, cameraMode } = view;
  drawCompass(ctx, w, a);
  drawTape(ctx, 26, h * 0.3, h * 0.4, a.speed * 1.944, 10, 'KT', a.speed * 1.944 < 47 && a.airborne ? '#ff6b5e' : INK);
  drawTape(ctx, w - 96, h * 0.3, h * 0.4, a.y * 3.281, 100, 'FT', INK);
  if (cameraMode !== 'cockpit') drawAttitude(ctx, w / 2, h - 92, 58, a);
  drawGauges(ctx, w, h, a, sortie, cameraMode);
  drawObjective(ctx, w, h, view, cam);
  drawMinimap(ctx, w, h, view);
  drawMessage(ctx, w, h, sortie);
  if (cameraMode === 'cockpit') drawCockpitPanel(ctx, w, h, a);
  if (a.airborne && a.speed < 27) {
    text(ctx, '⚠ STALL — nose down, add power', w / 2, h * 0.24, 24, '#ff6b5e', 'center', 800);
  }
  if (a.fuel < 18) text(ctx, '⚠ LOW FUEL', w / 2, h * 0.24 + 30, 20, AMBER, 'center', 800);
}

function drawCompass(ctx, w, a) {
  const cw = Math.min(460, w * 0.44), x = w / 2 - cw / 2, y = 16;
  panel(ctx, x, y, cw, 40, 8);
  const hdg = headingDegrees(a);
  ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + 2, cw - 8, 36); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = Math.round((hdg + d) / 5) * 5;
    const px = w / 2 + (deg - hdg) * (cw / 130);
    const norm = ((deg % 360) + 360) % 360;
    const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[norm];
    ctx.strokeStyle = 'rgba(234,246,255,0.75)'; ctx.lineWidth = label ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(px, y + 30); ctx.lineTo(px, y + (label ? 20 : 25)); ctx.stroke();
    if (label) text(ctx, label, px, y + 12, 14, label === 'N' ? AMBER : INK, 'center', 700);
    else if (norm % 30 === 0) text(ctx, String(norm / 10).padStart(2, '0'), px, y + 12, 11, 'rgba(234,246,255,0.8)', 'center');
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(w / 2 - 7, y + 40); ctx.lineTo(w / 2 + 7, y + 40); ctx.lineTo(w / 2, y + 49);
  ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill();
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2 + cw / 2 + 44, y + 20, 17, INK, 'center', 700);
}

function drawTape(ctx, x, y, height, value, step, unit, colour) {
  panel(ctx, x, y, 70, height, 8);
  ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 4, 66, height - 8); ctx.clip();
  const mid = y + height / 2;
  const first = Math.floor((value - step * 4) / step) * step;
  for (let v = first; v < value + step * 4.5; v += step) {
    if (v < 0) continue;
    const py = mid - ((v - value) / step) * (height / 8);
    ctx.strokeStyle = 'rgba(234,246,255,0.65)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 48, py); ctx.lineTo(x + 64, py); ctx.stroke();
    text(ctx, String(Math.round(v)), x + 44, py, 13, 'rgba(234,246,255,0.9)', 'right');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(x + 6, mid - 15); ctx.lineTo(x + 58, mid - 15); ctx.lineTo(x + 68, mid); ctx.lineTo(x + 58, mid + 15); ctx.lineTo(x + 6, mid + 15);
  ctx.closePath(); ctx.fillStyle = 'rgba(8,18,26,0.92)'; ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, String(Math.round(value)), x + 34, mid, 19, colour, 'center', 800);
  text(ctx, unit, x + 35, y + height + 14, 12, 'rgba(234,246,255,0.85)', 'center', 700);
}

function drawAttitude(ctx, cx, cy, r, a) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-a.roll);
  const pitchPx = clamp(a.pitch, -0.7, 0.7) * r * 1.15;
  ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
  for (const d of [-20, -10, 10, 20]) {
    const py = pitchPx - d * r * 0.035, len = d % 20 === 0 ? r * 0.34 : r * 0.2;
    ctx.beginPath(); ctx.moveTo(-len, py); ctx.lineTo(len, py); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(180,225,245,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + 7);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + 7);
  ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fillStyle = AMBER; ctx.fill();
}

function gauge(ctx, x, y, w, label, frac, colour) {
  text(ctx, label, x, y, 12, 'rgba(234,246,255,0.9)', 'left', 700);
  ctx.beginPath(); ctx.roundRect(x + 52, y - 7, w, 14, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x + 52, y - 7, Math.max(4, w * clamp(frac, 0, 1)), 14, 6);
  ctx.fillStyle = colour; ctx.fill();
}

function drawGauges(ctx, w, h, a, sortie, cameraMode) {
  const x = 26, y = cameraMode === 'cockpit' ? h - 196 : h - 118;
  panel(ctx, x - 8, y - 30, 272, 104, 10);
  gauge(ctx, x, y, 92, 'THR', a.throttle, '#57d977');
  gauge(ctx, x, y + 26, 92, 'FUEL', a.fuel / 100, a.fuel < 18 ? '#ff6b5e' : AMBER);
  gauge(ctx, x, y + 52, 92, 'HULL', 1 - a.damage / 100, a.damage > 55 ? '#ff6b5e' : '#5ed1e0');
  text(ctx, `SCORE ${sortie.score}`, x + 248, y, 15, INK, 'right', 800);
  text(ctx, `AGL ${Math.max(0, Math.round(altitudeAboveGround(a) * 3.281))} FT`, x + 248, y + 26, 12, 'rgba(234,246,255,0.9)', 'right');
  text(ctx, `V/S ${a.verticalSpeed >= 0 ? '+' : ''}${Math.round(a.verticalSpeed * 196.85)}`, x + 248, y + 52, 12, 'rgba(234,246,255,0.9)', 'right');
}

function drawObjective(ctx, w, h, view, cam) {
  const { a, sortie } = view;
  const target = currentTarget(sortie, a);
  const dist = Math.hypot(a.x - target.x, a.y - target.y, a.z - target.z);
  panel(ctx, w / 2 - 190, 66, 380, 34, 8);
  text(ctx, `➤ ${target.label} · ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}`, w / 2, 83, 16, AMBER, 'center', 700);
  const p = cam.project(target);
  const onScreen = p && p.x > 30 && p.x < w - 30 && p.y > 110 && p.y < h - 30;
  if (onScreen) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6;
    ctx.strokeRect(-11, -11, 22, 22); ctx.restore();
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fillStyle = AMBER; ctx.fill();
  } else {
    // Edge arrow pointing toward the objective.
    const bearing = Math.atan2(target.x - a.x, -(target.z - a.z));
    let rel = bearing - a.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ex = clamp(w / 2 + Math.sin(rel) * w * 0.42, 54, w - 54);
    const ey = clamp(h * 0.42 - Math.cos(rel) * h * 0.3, 130, h - 150);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(rel);
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 12); ctx.lineTo(0, 5); ctx.lineTo(-12, 12);
    ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill(); ctx.restore();
  }
}

function drawMinimap(ctx, w, h, view) {
  const { a, sortie } = view;
  const size = 150, x = w - size - 26, y = h - size - 26, r = size / 2;
  ctx.save();
  ctx.beginPath(); ctx.arc(x + r, y + r, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#1d5c8f'; ctx.fillRect(x, y, size, size);
  ctx.beginPath(); ctx.ellipse(x + r, y + r, r * 0.82, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#5d9463'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + r + 16, y + r - 24, 26, 20, 0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#7d8f6a'; ctx.fill();
  const toMap = (wx, wz) => [x + r + (wx / 2300) * r, y + r + (wz / 2300) * r];
  const [lx, ly] = toMap(WORLD.lake.x, WORLD.lake.z);
  ctx.beginPath(); ctx.ellipse(lx, ly, 13, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#3f8fd2'; ctx.fill();
  const [tx, ty] = toMap(WORLD.town.x, WORLD.town.z);
  ctx.fillStyle = '#e8d5b5'; ctx.fillRect(tx - 6, ty - 5, 12, 10);
  const [rx, ry] = toMap(0, 0);
  ctx.fillStyle = '#2e3438'; ctx.fillRect(rx - 2.4, ry - 15, 4.8, 30);
  ctx.strokeStyle = '#f4f1e2'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(rx, ry - 15); ctx.lineTo(rx, ry + 15); ctx.stroke();
  const target = currentTarget(sortie, a);
  const [gx, gy] = toMap(target.x, target.z);
  ctx.beginPath(); ctx.arc(gx, gy, 5.5, 0, Math.PI * 2);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2.4; ctx.stroke();
  const [px, py] = toMap(a.x, a.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(a.heading);
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(180,225,245,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'N', x + r, y + 12, 13, AMBER, 'center', 800);
  text(ctx, sortie.def.name, x + r, y - 14, 13, INK, 'center', 700);
}

function drawMessage(ctx, w, h, sortie) {
  if (sortie.elapsed - sortie.messageAt > 9) return;
  const msg = sortie.message;
  ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
  const tw = Math.min(w - 80, ctx.measureText(msg).width + 44);
  panel(ctx, w / 2 - tw / 2, h - 178, tw, 38, 9);
  text(ctx, msg, w / 2, h - 159, 17, INK, 'center');
}

function drawCockpitPanel(ctx, w, h, a) {
  // Glareshield with three lit dials under the windscreen.
  ctx.beginPath();
  ctx.moveTo(w * 0.14, h); ctx.lineTo(w * 0.2, h * 0.86); ctx.lineTo(w * 0.8, h * 0.86); ctx.lineTo(w * 0.86, h);
  ctx.closePath(); ctx.fillStyle = '#141c22'; ctx.fill();
  ctx.strokeStyle = 'rgba(150,210,235,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  const dials = [
    [`${Math.round(a.speed * 1.944)}`, 'KNOTS'],
    [`${Math.round(a.y * 3.281)}`, 'FEET'],
    [`${String(Math.round(headingDegrees(a))).padStart(3, '0')}°`, 'HEADING'],
  ];
  dials.forEach(([value, label], i) => {
    const cx = w * (0.36 + i * 0.14), cy = h * 0.935, r = h * 0.045;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0a141c'; ctx.fill();
    ctx.strokeStyle = '#8fd8e8'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, value, cx, cy - 4, 19, '#bdf0ff', 'center', 800);
    text(ctx, label, cx, cy + r * 0.52, 10, 'rgba(189,240,255,0.85)', 'center', 700);
  });
}

export function drawTitle(ctx, w, h, best) {
  ctx.fillStyle = 'rgba(6,16,26,0.34)'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'SKYWARD COURIER', w / 2, h * 0.2, Math.min(76, w * 0.062), '#ffffff', 'center', 900);
  text(ctx, 'Thread the rings · drop the cargo · land her home', w / 2, h * 0.2 + 56, 23, AMBER, 'center', 700);
  const bw = Math.min(680, w - 60), bx = w / 2 - bw / 2, by = h * 0.42;
  panel(ctx, bx, by, bw, 238, 14);
  const lines = [
    ['W / S', 'throttle up / down'],
    ['↑ ↓ or mouse', 'pitch (pull up gently at 60 kt)'],
    ['← → / A D', 'bank and turn'],
    ['X', 'drop cargo crate over the zone'],
    ['Space', 'wheel brakes / air brake'],
    ['C', 'chase ⇄ cockpit camera'],
  ];
  lines.forEach(([key, what], i) => {
    text(ctx, key, bx + 42, by + 38 + i * 33, 18, AMBER, 'left', 800);
    text(ctx, what, bx + 218, by + 38 + i * 33, 18, INK, 'left');
  });
  text(ctx, '▶  Press ENTER or click to fly Sortie 1', w / 2, by + 278, 25, '#ffffff', 'center', 800);
  if (best > 0) text(ctx, `Best score ${best}`, w / 2, by + 316, 17, 'rgba(234,246,255,0.9)', 'center');
}

export function drawDebrief(ctx, w, h, view) {
  const { sortie, a, screen } = view;
  ctx.fillStyle = 'rgba(6,16,26,0.45)'; ctx.fillRect(0, 0, w, h);
  const bw = Math.min(620, w - 60), bx = w / 2 - bw / 2, by = h * 0.24;
  panel(ctx, bx, by, bw, 300, 14);
  if (screen === 'crashed') {
    text(ctx, '✈  SORTIE LOST', w / 2, by + 52, 40, '#ff6b5e', 'center', 900);
    text(ctx, a.crashReason, w / 2, by + 104, 19, INK, 'center');
  } else if (screen === 'complete') {
    text(ctx, '🏆  ALL SORTIES FLOWN', w / 2, by + 52, 38, AMBER, 'center', 900);
    text(ctx, 'Ember Isle mail delivered, dawn to dusk. The courier rests.', w / 2, by + 104, 19, INK, 'center');
  } else {
    text(ctx, `✓  ${sortie.def.name.split('·')[1].trim().toUpperCase()} COMPLETE`, w / 2, by + 52, 34, '#57d977', 'center', 900);
    text(ctx, sortie.message, w / 2, by + 104, 17, INK, 'center');
  }
  const rows = [
    ['Rings threaded', `${sortie.ringsHit} / ${sortie.def.rings.length}`],
    ['Cargo', sortie.cargo.result ? (sortie.cargo.result.bullseye ? 'Bullseye' : sortie.cargo.result.hit ? 'In the zone' : `Missed by ${Math.round(sortie.cargo.result.off)} m`) : '—'],
    ['Landing', sortie.landingQuality || '—'],
    ['Score', String(sortie.score)],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, bx + 70, by + 152 + i * 34, 18, 'rgba(234,246,255,0.85)', 'left');
    text(ctx, v, bx + bw - 70, by + 152 + i * 34, 18, INK, 'right', 800);
  });
  const prompt = screen === 'crashed' ? 'Press R to refly this sortie' : screen === 'complete' ? 'Press R to fly the whole day again' : 'Press ENTER for the next sortie';
  text(ctx, prompt, w / 2, by + 338, 22, '#ffffff', 'center', 800);
}
