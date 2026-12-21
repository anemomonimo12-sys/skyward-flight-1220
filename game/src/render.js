// Chase/cockpit renderer: a hand-rolled perspective projection over the
// analytic heightfield — shaded terrain mesh, sea, runway, town, lighthouse,
// trees, clouds, mission rings and a low-poly courier plane. No assets.
import { SKIES, WORLD } from './config.js';
import { terrainHeight, TREES, HOUSES, CLOUDS } from './terrain.js';
import { forwardVector, clamp } from './flight.js';

class Camera {
  constructor(a, mode, w, h) {
    const f = forwardVector(a);
    this.focal = h * 0.92;
    this.cx = w / 2; this.cy = h / 2;
    if (mode === 'cockpit') {
      this.eye = { x: a.x + f.x * 2.2, y: a.y + 1.15, z: a.z + f.z * 2.2 };
      this.look = { x: a.x + f.x * 120, y: a.y + f.y * 120 - 4, z: a.z + f.z * 120 };
    } else {
      const back = 26, up = 8;
      this.eye = { x: a.x - f.x * back, y: a.y - f.y * back + up, z: a.z - f.z * back };
      const groundY = terrainHeight(this.eye.x, this.eye.z) + 3;
      if (this.eye.y < groundY) this.eye.y = groundY;
      this.look = { x: a.x + f.x * 90, y: a.y + f.y * 90 - 6, z: a.z + f.z * 90 };
    }
    this.fwd = norm(sub(this.look, this.eye));
    const worldUp = { x: Math.sin(a.roll) * 0.55, y: 1, z: 0 };
    this.right = norm(cross(this.fwd, worldUp));
    this.up = cross(this.right, this.fwd);
    this.roll = a.roll;
  }
  /** Project a world point; null when behind the camera. */
  project(p) {
    const d = sub(p, this.eye);
    const z = dot(d, this.fwd);
    if (z < 1.2) return null;
    const x = dot(d, this.right), y = dot(d, this.up);
    return { x: this.cx + (x / z) * this.focal, y: this.cy - (y / z) * this.focal, z, scale: this.focal / z };
  }
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a) => { const m = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / m, y: a.y / m, z: a.z / m }; };

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function mix(c1, c2, t) {
  return [0, 1, 2].map((i) => Math.round(c1[i] + (c2[i] - c1[i]) * t));
}
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

function terrainColor(h, slope, sunAmount, skyName) {
  let base;
  if (h < 2.5) base = [214, 196, 150]; // sand
  else if (h < 26) base = [104, 160, 78]; // meadow
  else if (h < 85) base = [74, 128, 66]; // pasture/forest floor
  else if (h < 170) base = [62, 102, 66]; // pine slopes
  else if (h < 255) base = [122, 112, 100]; // rock
  else base = [238, 240, 244]; // snow cap
  if (slope > 0.85 && h > 40) base = mix(base, [128, 116, 102], 0.65);
  const shade = 0.58 + 0.5 * clamp(sunAmount, 0, 1);
  let c = base.map((v) => clamp(Math.round(v * shade), 0, 255));
  if (skyName === 'dusk') c = mix(c, [96, 58, 74], 0.28);
  return c;
}

export function drawWorld(ctx, w, h, view) {
  const { a, sortie, cameraMode, time } = view;
  const sky = SKIES[sortie.def.sky];
  const cam = new Camera(a, cameraMode, w, h);

  // Sky gradient and sun.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, sky.top); grad.addColorStop(0.55, sky.mid); grad.addColorStop(0.78, sky.horizon);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  const sunDir = { x: sky.sunDir[0], y: sky.sunDir[1], z: sky.sunDir[2] };
  const sunP = cam.project({ x: cam.eye.x + sunDir.x * 4000, y: cam.eye.y + sunDir.y * 4000, z: cam.eye.z + sunDir.z * 4000 });
  if (sunP) {
    const glow = ctx.createRadialGradient(sunP.x, sunP.y, 4, sunP.x, sunP.y, h * 0.34);
    glow.addColorStop(0, sky.sun); glow.addColorStop(0.12, 'rgba(255,240,200,0.55)'); glow.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    ctx.beginPath(); ctx.arc(sunP.x, sunP.y, h * 0.032, 0, Math.PI * 2); ctx.fillStyle = sky.sun; ctx.fill();
  }

  drawSea(ctx, cam, sky);
  drawTerrain(ctx, cam, a, sky, sortie.def.sky);
  drawRunway(ctx, cam, time, sortie.def.sky);
  drawTownAndLight(ctx, cam, time, sortie.def.sky);
  drawTrees(ctx, cam, a);
  drawCargoTarget(ctx, cam, sortie, time);
  drawRings(ctx, cam, sortie, time);
  if (sortie.cargo.falling) drawCrate(ctx, cam, sortie.cargo.falling);
  drawClouds(ctx, cam, time, sortie.def.sky);
  drawPlaneShadow(ctx, cam, a);
  if (cameraMode === 'cockpit') drawCockpitNose(ctx, w, h, a, time);
  else drawPlane(ctx, cam, a, time);
  return cam;
}

function drawSea(ctx, cam, sky) {
  const R = 9000, y = WORLD.seaLevel;
  const corners = [
    { x: cam.eye.x - R, y, z: cam.eye.z - R }, { x: cam.eye.x + R, y, z: cam.eye.z - R },
    { x: cam.eye.x + R, y, z: cam.eye.z + R }, { x: cam.eye.x - R, y, z: cam.eye.z + R },
  ].map((p) => cam.project(p));
  // When a corner falls behind, fall back to a horizon band.
  if (corners.some((p) => !p)) {
    const horizon = cam.project({ x: cam.eye.x + cam.fwd.x * 8000, y: 0, z: cam.eye.z + cam.fwd.z * 8000 });
    const hy = horizon ? horizon.y : ctx.canvas.height * 0.62;
    ctx.fillStyle = '#2a6ea6';
    ctx.fillRect(0, hy, ctx.canvas.width, ctx.canvas.height - hy);
    return;
  }
  poly(ctx, corners, sky.top === '#2b2a5e' ? '#3d4a7a' : '#2a6ea6');
}

function drawTerrain(ctx, cam, a, sky, skyName) {
  const step = 52, extent = 2652;
  const cx = Math.round(a.x / step) * step, cz = Math.round(a.z / step) * step;
  const n = Math.floor(extent / step);
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    heights[j * (n + 1) + i] = terrainHeight(cx - extent / 2 + i * step, cz - extent / 2 + j * step);
  }
  const quads = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h00 = heights[j * (n + 1) + i], h10 = heights[j * (n + 1) + i + 1];
    const h01 = heights[(j + 1) * (n + 1) + i], h11 = heights[(j + 1) * (n + 1) + i + 1];
    const avg = (h00 + h10 + h01 + h11) / 4;
    if (avg < 0.4) continue; // seabed: the sea plane shows through
    const x0 = cx - extent / 2 + i * step, z0 = cz - extent / 2 + j * step;
    const pts = [
      cam.project({ x: x0, y: h00, z: z0 }), cam.project({ x: x0 + step, y: h10, z: z0 }),
      cam.project({ x: x0 + step, y: h11, z: z0 + step }), cam.project({ x: x0, y: h01, z: z0 + step }),
    ];
    if (pts.some((p) => !p)) continue;
    const depth = (pts[0].z + pts[2].z) / 2;
    if (depth > 3400) continue;
    const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
    const nx = (h00 - h10) / step, nz = (h00 - h01) / step;
    const sunAmt = clamp((nx * sky.sunDir[0] + sky.sunDir[1] + nz * sky.sunDir[2]) / Math.hypot(nx, 1, nz), 0, 1);
    quads.push({ pts, depth, color: terrainColor(avg, slope, sunAmt, skyName) });
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) {
    const fog = clamp((q.depth - 700) / 2600, 0, 0.72);
    poly(ctx, q.pts, rgb(mix(q.color, [196, 222, 240], fog * (skyName === 'dusk' ? 0.35 : 1))));
  }
}

function groundPoly(ctx, cam, points, y, fill) {
  poly(ctx, points.map(([x, z]) => cam.project({ x, y, z })), fill);
}

function drawRunway(ctx, cam, time, skyName) {
  const rw = WORLD.runway, y = rw.elevation + 0.25;
  const hw = rw.width / 2, hl = rw.length / 2;
  groundPoly(ctx, cam, [[-hw - 7, -hl - 12], [hw + 7, -hl - 12], [hw + 7, hl + 12], [-hw - 7, hl + 12]], y - 0.12, '#5d6b52');
  groundPoly(ctx, cam, [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]], y, '#3c4148');
  // Threshold piano keys, centreline dashes, edge lines.
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      groundPoly(ctx, cam, [[i * 4.6 - 1.4, end * (hl - 26)], [i * 4.6 + 1.4, end * (hl - 26)], [i * 4.6 + 1.4, end * (hl - 6)], [i * 4.6 - 1.4, end * (hl - 6)]], y + 0.06, '#e8e6da');
    }
  }
  for (let z = -hl + 44; z < hl - 40; z += 46) {
    groundPoly(ctx, cam, [[-1.1, z], [1.1, z], [1.1, z + 24], [-1.1, z + 24]], y + 0.06, '#f4f1e2');
  }
  for (const side of [-1, 1]) {
    groundPoly(ctx, cam, [[side * (hw - 1.6), -hl], [side * (hw - 0.4), -hl], [side * (hw - 0.4), hl], [side * (hw - 1.6), hl]], y + 0.06, '#d8d4c2');
  }
  // Edge lights, brighter at dusk.
  const lit = skyName === 'dusk' || Math.sin(time * 2.4) > 0;
  for (let z = -hl; z <= hl; z += 57) for (const side of [-1, 1]) {
    const p = cam.project({ x: side * (hw + 3.4), y: y + 0.8, z });
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 0.55, 1, 5), 0, Math.PI * 2);
    ctx.fillStyle = lit ? '#ffd97a' : '#c9b98a'; ctx.fill();
  }
  // Hangar + fuel shed beside the strip.
  drawBox(ctx, cam, { x: 86, z: 150, h: terrainHeight(86, 150), w: 44, d: 30, tall: 13, rot: 0.12, wall: '#9aa3a8', roof: '#b5502f' });
  drawBox(ctx, cam, { x: -78, z: 196, h: terrainHeight(-78, 196), w: 22, d: 16, tall: 8, rot: -0.08, wall: '#c8b490', roof: '#6d7c84' });
}

function drawBox(ctx, cam, b) {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const corner = (dx, dy, dz) => cam.project({ x: b.x + dx * c - dz * s, y: b.h + dy, z: b.z + dx * s + dz * c });
  const hw = b.w / 2, hd = b.d / 2;
  const base = [corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, 0, hd), corner(-hw, 0, hd)];
  const top = [corner(-hw, b.tall, -hd), corner(hw, b.tall, -hd), corner(hw, b.tall, hd), corner(-hw, b.tall, hd)];
  const ridge = [corner(0, b.tall + b.w * 0.22, -hd), corner(0, b.tall + b.w * 0.22, hd)];
  if ([...base, ...top, ...ridge].some((p) => !p)) return;
  const faces = [
    { pts: [base[0], base[1], top[1], top[0]], fill: shade(b.wall, 0.82) },
    { pts: [base[1], base[2], top[2], top[1]], fill: shade(b.wall, 0.62) },
    { pts: [base[2], base[3], top[3], top[2]], fill: shade(b.wall, 0.95) },
    { pts: [base[3], base[0], top[0], top[3]], fill: shade(b.wall, 0.72) },
    { pts: [top[0], top[1], ridge[0]], fill: shade(b.roof, 0.9) },
    { pts: [top[3], top[2], ridge[1]], fill: shade(b.roof, 0.7) },
    { pts: [top[1], top[2], ridge[1], ridge[0]], fill: shade(b.roof, 1.05) },
    { pts: [top[0], ridge[0], ridge[1], top[3]], fill: shade(b.roof, 0.8) },
  ];
  faces.sort((p, q) => avgZ(q.pts) - avgZ(p.pts));
  for (const f of faces) poly(ctx, f.pts, f.fill);
}

const avgZ = (pts) => pts.reduce((sum, p) => sum + p.z, 0) / pts.length;

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => clamp(Math.round(v * k), 0, 255));
  return rgb(c);
}

function drawTownAndLight(ctx, cam, time, skyName) {
  const houses = HOUSES
    .map((house) => ({ house, d: Math.hypot(house.x - cam.eye.x, house.z - cam.eye.z) }))
    .filter((e) => e.d < 2400)
    .sort((p, q) => q.d - p.d);
  for (const e of houses) drawBox(ctx, cam, e.house);
  // Lighthouse: striped tower, lamp room, rotating beam at dusk.
  const L = WORLD.lighthouse, baseY = terrainHeight(L.x, L.z);
  const bands = 5, towerH = 52;
  for (let i = 0; i < bands; i++) {
    const y0 = baseY + (towerH / bands) * i, y1 = baseY + (towerH / bands) * (i + 1);
    const r0 = 7.5 - i * 0.7, r1 = 7.5 - (i + 1) * 0.7;
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const ang = (k / 8) * Math.PI - Math.PI / 2 + Math.atan2(cam.eye.x - L.x, cam.eye.z - L.z);
      pts.push(cam.project({ x: L.x + Math.sin(ang) * r1, y: y1, z: L.z + Math.cos(ang) * r1 }));
    }
    for (let k = 8; k >= 0; k--) {
      const ang = (k / 8) * Math.PI - Math.PI / 2 + Math.atan2(cam.eye.x - L.x, cam.eye.z - L.z);
      pts.push(cam.project({ x: L.x + Math.sin(ang) * r0, y: y0, z: L.z + Math.cos(ang) * r0 }));
    }
    poly(ctx, pts, i % 2 ? '#f2ede0' : '#c8432b');
  }
  const lamp = cam.project({ x: L.x, y: baseY + towerH + 4, z: L.z });
  if (lamp) {
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, clamp(lamp.scale * 4.4, 2, 16), 0, Math.PI * 2);
    ctx.fillStyle = '#2e3438'; ctx.fill();
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, clamp(lamp.scale * 2.6, 1.5, 9), 0, Math.PI * 2);
    ctx.fillStyle = skyName === 'dusk' ? '#ffe9a3' : '#cfd8dc'; ctx.fill();
    if (skyName === 'dusk') {
      const beamA = time * 0.55;
      const tip = cam.project({ x: L.x + Math.sin(beamA) * 420, y: baseY + towerH - 26, z: L.z + Math.cos(beamA) * 420 });
      if (tip) {
        ctx.beginPath(); ctx.moveTo(lamp.x, lamp.y); ctx.lineTo(tip.x, tip.y - 14); ctx.lineTo(tip.x, tip.y + 14);
        ctx.closePath(); ctx.fillStyle = 'rgba(255,233,163,0.20)'; ctx.fill();
      }
    }
  }
}

function drawTrees(ctx, cam, a) {
  const near = [];
  for (const t of TREES) {
    const d = Math.hypot(t.x - a.x, t.z - a.z);
    if (d < 1050) near.push({ t, d });
  }
  near.sort((p, q) => q.d - p.d);
  for (const { t } of near.slice(0, 260)) {
    const base = cam.project({ x: t.x, y: t.h, z: t.z });
    const top = cam.project({ x: t.x, y: t.h + t.size * 1.45, z: t.z });
    if (!base || !top) continue;
    const wHalf = clamp(t.size * 0.46 * base.scale, 0.6, 30);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - wHalf, base.y); ctx.lineTo(base.x + wHalf, base.y);
    ctx.closePath();
    ctx.fillStyle = t.tone > 0.6 ? '#2f6b3a' : t.tone > 0.3 ? '#3a7a42' : '#27592f';
    ctx.fill();
  }
}

function drawRings(ctx, cam, sortie, time) {
  if (sortie.phase !== 'rings' && sortie.phase !== 'takeoff') return;
  sortie.def.rings.forEach((r, i) => {
    const prev = sortie.def.rings[i - 1] || { x: 0, z: 260 };
    const axis = norm({ x: r.x - prev.x, y: 0, z: r.z - prev.z });
    const side = { x: -axis.z, y: 0, z: axis.x };
    const active = i === sortie.ringIndex && sortie.phase === 'rings';
    const done = i < sortie.ringIndex;
    const radius = sortie.def.ringRadius;
    const pts = [];
    for (let k = 0; k <= 36; k++) {
      const ang = (k / 36) * Math.PI * 2;
      pts.push(cam.project({
        x: r.x + side.x * Math.cos(ang) * radius,
        y: r.y + Math.sin(ang) * radius,
        z: r.z + side.z * Math.cos(ang) * radius,
      }));
    }
    if (pts.some((p) => !p)) return;
    const centre = cam.project(r);
    const width = clamp((centre ? centre.scale : 1) * 2.6, 2, 15);
    ctx.beginPath();
    pts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = done ? 'rgba(110,220,140,0.75)' : active ? '#ffb52e' : 'rgba(94,209,224,0.65)';
    ctx.lineWidth = width + (active ? Math.sin(time * 5) * 1.6 : 0);
    ctx.shadowColor = active ? 'rgba(255,181,46,0.9)' : 'transparent';
    ctx.shadowBlur = active ? 18 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Beacon posts so the ring reads from the side too.
    for (const s of [-1, 1]) {
      const top = cam.project({ x: r.x + side.x * radius * s, y: r.y, z: r.z + side.z * radius * s });
      const foot = cam.project({ x: r.x + side.x * radius * s, y: terrainHeight(r.x + side.x * radius * s, r.z + side.z * radius * s), z: r.z + side.z * radius * s });
      if (top && foot) {
        ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(foot.x, foot.y);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
  });
}

function drawCargoTarget(ctx, cam, sortie, time) {
  if (sortie.phase !== 'cargo' && sortie.phase !== 'landing') return;
  const c = sortie.def.cargo;
  const y = terrainHeight(c.x, c.z) + 0.6;
  for (const [frac, fill] of [[1, 'rgba(255,181,46,0.30)'], [0.62, 'rgba(255,255,255,0.35)'], [0.34, 'rgba(200,67,43,0.55)']]) {
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const ang = (k / 28) * Math.PI * 2;
      pts.push(cam.project({ x: c.x + Math.cos(ang) * c.radius * frac, y, z: c.z + Math.sin(ang) * c.radius * frac }));
    }
    poly(ctx, pts, fill);
  }
  // Smoke column so the zone is findable from altitude.
  for (let i = 0; i < 7; i++) {
    const p = cam.project({ x: c.x + Math.sin(time * 0.8 + i) * 3 + i * 2.4, y: y + 8 + i * 13, z: c.z });
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * (5 + i * 1.7), 2, 42), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,120,60,${0.34 - i * 0.04})`; ctx.fill();
  }
}

function drawCrate(ctx, cam, c) {
  const p = cam.project(c);
  if (!p) return;
  const s = clamp(p.scale * 2.4, 3, 30);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(c.spin) * 0.4);
  ctx.beginPath(); ctx.arc(0, -s * 1.15, s * 1.25, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = '#e8e2d0'; ctx.fill();
  ctx.strokeStyle = 'rgba(60,50,40,0.7)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-s * 1.2, -s * 1.15); ctx.lineTo(0, 0); ctx.moveTo(s * 1.2, -s * 1.15); ctx.lineTo(0, 0); ctx.stroke();
  ctx.fillStyle = '#a97c46'; ctx.fillRect(-s / 2, 0, s, s * 0.85);
  ctx.strokeStyle = '#6d4c26'; ctx.strokeRect(-s / 2, 0, s, s * 0.85);
  ctx.restore();
}

function drawClouds(ctx, cam, time, skyName) {
  const list = CLOUDS
    .map((c) => ({ c, p: cam.project({ x: c.x + Math.sin(time * 0.01 + c.seed) * 30, y: c.y, z: c.z }) }))
    .filter((e) => e.p && e.p.z < 5200)
    .sort((p, q) => q.p.z - p.p.z);
  for (const { c, p } of list) {
    const base = clamp(c.r * p.scale, 8, 340);
    ctx.fillStyle = skyName === 'dusk' ? 'rgba(255,196,168,0.82)' : 'rgba(255,255,255,0.88)';
    for (let i = 0; i < c.puff; i++) {
      const off = (i / (c.puff - 1) - 0.5) * base * 1.5;
      const r = base * (0.34 + 0.2 * Math.sin(c.seed + i * 2.1) ** 2);
      ctx.beginPath(); ctx.ellipse(p.x + off, p.y - Math.abs(off) * 0.08, r, r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = skyName === 'dusk' ? 'rgba(160,96,110,0.35)' : 'rgba(170,196,220,0.4)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + base * 0.13, base * 0.95, base * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlaneShadow(ctx, cam, a) {
  const groundY = Math.max(terrainHeight(a.x, a.z), 0);
  const p = cam.project({ x: a.x, y: groundY + 0.4, z: a.z });
  if (!p) return;
  const alt = a.y - groundY;
  const size = clamp(p.scale * 7 * (1 - clamp(alt / 700, 0, 0.8)), 2, 56);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, size, size * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(20,30,20,${0.26 * (1 - clamp(alt / 650, 0, 0.92))})`; ctx.fill();
}

/** Rotate a plane-local point (x right, y up, z aft) into world space. */
function planePoint(a, lx, ly, lz) {
  const cr = Math.cos(a.roll), sr = Math.sin(a.roll);
  let x = lx * cr - ly * sr, y = lx * sr + ly * cr, z = lz;
  const cp = Math.cos(a.pitch), sp = Math.sin(a.pitch);
  const y2 = y * cp + z * sp, z2 = -y * sp + z * cp;
  y = y2; z = z2;
  const ch = Math.cos(a.heading), sh = Math.sin(a.heading);
  return { x: a.x + x * ch + z * sh, y: a.y + y, z: a.z + x * sh - z * ch };
}

function drawPlane(ctx, cam, a, time) {
  const P = (lx, ly, lz) => cam.project(planePoint(a, lx, ly, lz));
  const faces = [];
  const add = (pts, fill) => { if (pts.every(Boolean)) faces.push({ pts, fill, z: avgZ(pts) }); };
  // Fuselage: three tapered sections, cream over teal cheatline.
  const sections = [
    { z: -5.4, w: 0.62, top: 0.72, bot: -0.62 },
    { z: -2.6, w: 0.95, top: 1.05, bot: -0.9 },
    { z: 1.4, w: 0.88, top: 1.0, bot: -0.82 },
    { z: 5.2, w: 0.34, top: 0.55, bot: -0.3 },
  ];
  for (let i = 0; i < sections.length - 1; i++) {
    const s0 = sections[i], s1 = sections[i + 1];
    add([P(-s0.w, s0.top, s0.z), P(s0.w, s0.top, s0.z), P(s1.w, s1.top, s1.z), P(-s1.w, s1.top, s1.z)], '#f4ead2');
    add([P(s0.w, s0.top, s0.z), P(s0.w, s0.bot, s0.z), P(s1.w, s1.bot, s1.z), P(s1.w, s1.top, s1.z)], '#1f7a7d');
    add([P(-s0.w, s0.bot, s0.z), P(-s0.w, s0.top, s0.z), P(-s1.w, s1.top, s1.z), P(-s1.w, s1.bot, s1.z)], '#19696c');
    add([P(-s0.w, s0.bot, s0.z), P(s0.w, s0.bot, s0.z), P(s1.w, s1.bot, s1.z), P(-s1.w, s1.bot, s1.z)], '#14585b');
  }
  // Main wing with amber tips, tailplane and fin.
  add([P(-7.6, 0.42, -0.9), P(7.6, 0.42, -0.9), P(7.6, 0.42, 0.85), P(-7.6, 0.42, 0.85)], '#e9dfc6');
  add([P(-7.6, 0.44, -0.9), P(-6.1, 0.44, -0.9), P(-6.1, 0.44, 0.85), P(-7.6, 0.44, 0.85)], '#e8842c');
  add([P(6.1, 0.44, -0.9), P(7.6, 0.44, -0.9), P(7.6, 0.44, 0.85), P(6.1, 0.44, 0.85)], '#e8842c');
  add([P(-2.9, 0.62, 4.6), P(2.9, 0.62, 4.6), P(2.9, 0.62, 5.7), P(-2.9, 0.62, 5.7)], '#e9dfc6');
  add([P(0, 0.5, 4.1), P(0, 2.5, 5.1), P(0, 2.5, 5.85), P(0, 0.5, 5.85)], '#c8432b');
  // Canopy glass.
  add([P(-0.62, 1.02, -2.2), P(0.62, 1.02, -2.2), P(0.55, 1.62, -0.7), P(-0.55, 1.62, -0.7)], 'rgba(140,210,235,0.92)');
  add([P(-0.55, 1.62, -0.7), P(0.55, 1.62, -0.7), P(0.6, 1.05, 0.9), P(-0.6, 1.05, 0.9)], 'rgba(110,190,225,0.9)');
  faces.sort((p, q) => q.z - p.z);
  for (const f of faces) poly(ctx, f.pts, f.fill);
  // Fixed gear legs and wheels.
  ctx.strokeStyle = '#333a3e'; ctx.lineWidth = 2.4;
  for (const s of [-1, 1]) {
    const hip = P(s * 0.8, -0.8, -0.7), wheel = P(s * 1.25, -1.95, -0.7);
    if (hip && wheel) { ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(wheel.x, wheel.y); ctx.stroke(); }
    if (wheel) { ctx.beginPath(); ctx.arc(wheel.x, wheel.y, clamp(wheel.scale * 0.42, 1.5, 9), 0, Math.PI * 2); ctx.fillStyle = '#22262a'; ctx.fill(); }
  }
  // Propeller blur disc + spinner at the nose.
  const nose = P(0, 0.05, -5.7);
  if (nose) {
    const r = clamp(nose.scale * 2.35, 4, 64);
    ctx.beginPath(); ctx.ellipse(nose.x, nose.y, r * 0.92, r, a.roll * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(40,44,48,0.20)'; ctx.fill();
    ctx.strokeStyle = 'rgba(40,44,48,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
    for (let i = 0; i < 2; i++) {
      const ang = a.propAngle + i * Math.PI;
      ctx.beginPath();
      ctx.moveTo(nose.x - Math.cos(ang) * r * 0.9, nose.y - Math.sin(ang) * r * 0.9);
      ctx.lineTo(nose.x + Math.cos(ang) * r * 0.9, nose.y + Math.sin(ang) * r * 0.9);
      ctx.strokeStyle = 'rgba(52,40,30,0.55)'; ctx.lineWidth = clamp(r * 0.09, 1.4, 5); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(nose.x, nose.y, clamp(r * 0.16, 2, 8), 0, Math.PI * 2);
    ctx.fillStyle = '#c8432b'; ctx.fill();
  }
  // Navigation lights: red left, green right, blinking tail strobe.
  const lights = [[-7.6, 0.5, 0, '#ff4444'], [7.6, 0.5, 0, '#3dff7a']];
  if (Math.sin(time * 6) > 0.72) lights.push([0, 0.8, 5.9, '#ffffff']);
  for (const [lx, ly, lz, colour] of lights) {
    const p = P(lx, ly, lz);
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 0.3, 1.6, 6), 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.shadowColor = colour; ctx.shadowBlur = 9; ctx.fill(); ctx.shadowBlur = 0;
  }
}

function drawCockpitNose(ctx, w, h, a, time) {
  // Engine cowling, spinning prop arc and canopy frame over the view.
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h); ctx.quadraticCurveTo(w * 0.42, h * 0.8, w * 0.47, h * 0.78);
  ctx.lineTo(w * 0.53, h * 0.78); ctx.quadraticCurveTo(w * 0.58, h * 0.8, w * 0.64, h);
  ctx.closePath(); ctx.fillStyle = '#1f7a7d'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(w / 2, h * 0.79, w * 0.055, h * 0.045, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#175f62'; ctx.fill();
  const r = h * 0.21;
  ctx.beginPath(); ctx.arc(w / 2, h * 0.79, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,44,48,0.10)'; ctx.fill();
  for (let i = 0; i < 2; i++) {
    const ang = a.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(w / 2 - Math.cos(ang) * r, h * 0.79 - Math.sin(ang) * r);
    ctx.lineTo(w / 2 + Math.cos(ang) * r, h * 0.79 + Math.sin(ang) * r);
    ctx.strokeStyle = 'rgba(52,40,30,0.4)'; ctx.lineWidth = 5; ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(24,30,34,0.92)'; ctx.lineWidth = Math.max(10, w * 0.012);
  ctx.beginPath(); ctx.moveTo(w * 0.06, h); ctx.lineTo(w * 0.2, h * 0.1); ctx.lineTo(w * 0.8, h * 0.1); ctx.lineTo(w * 0.94, h); ctx.stroke();
  void time;
}
