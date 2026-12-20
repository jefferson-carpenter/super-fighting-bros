// World scenery: painted backdrops + procedural per-level grade, ambient effects and foreground props.
// Everything is deterministic from its arguments (no Math.random in draw paths).
//
// GROUND ALIGNMENT MATH
// The logical canvas is 640x360 and heroes walk in a lane band whose feet are at y=200..340.
// Each painted backdrop is 16:9 with its flat walkable ground starting at `groundTop` (fraction of image
// height). We draw the image at scale s relative to "fit canvas": drawn size W=640*s, H=360*s.
//   groundY (screen) = y + groundTop*H, and we want groundY = GROUND_Y (205)  =>  y = GROUND_Y - groundTop*H
//   the image bottom (y + H) must reach 360  =>  H*(1-groundTop) >= 360-GROUND_Y  =>  s >= 155/(360*(1-groundTop))
// so scale = max(1.3, 156/(360*(1-groundTop))). Horizontal spare width (W-640) is used for parallax:
//   x = -(W-640) * (0.5*(1-p) + p*scrollX/960), p = parallax factor in [0,1] (always keeps x in [-(W-640), 0]).

import { WORLDS } from '../worlds.js';

export const SCREEN_W = 640;
export const SCREEN_H = 360;
export const GROUND_Y = 205; // screen y where the painted ground's top edge lands

const art = (i, file, groundTop, parallax, weather) => {
  const scale = Math.max(1.3, 156 / (SCREEN_H * (1 - groundTop)));
  return { file, groundTop, parallax, weather, scale, palette: WORLDS[i].palette };
};

// groundTop values estimated by eye from the 1920x1080 paintings.
export const WORLD_ART = [
  art(0, 'world-1-coral.jpg', 0.70, 0.7, 'gulls'),
  art(1, 'world-2-ember.jpg', 0.715, 0.6, 'embers'),
  art(2, 'world-3-frost.jpg', 0.73, 0.6, 'snow'),
  art(3, 'world-4-jungle.jpg', 0.735, 0.7, 'pollen'),
  art(4, 'world-5-storm.jpg', 0.74, 0.5, 'rain'),
];
export const TITLE_FILE = 'title.jpg';
export const GROUND = { coral: WORLD_ART[0].groundTop, ember: WORLD_ART[1].groundTop, frost: WORLD_ART[2].groundTop, jungle: WORLD_ART[3].groundTop, storm: WORLD_ART[4].groundTop };

// Light grade per levelInWorld (index 0 = level 1): list of [compositeOp, color, alpha].
const BOSS_VIGNETTE = ['106,26,138', '255,74,0', '122,60,255', '212,160,23', '58,140,255'];
const GRADES = [
  [['source-over', '255,248,225', 0.05]],
  [['source-over', '255,248,225', 0.04]],
  [['source-over', '255,244,215', 0.02]],
  [['multiply', '255,190,130', 0.22], ['source-over', '255,150,60', 0.05]],
  [['multiply', '255,170,105', 0.34], ['source-over', '255,140,50', 0.07]],
  [['multiply', '255,150,90', 0.42], ['source-over', '255,120,40', 0.08]],
  [['multiply', '90,105,170', 0.36], ['source-over', '0,0,0', 0.08]],
  [['multiply', '65,80,150', 0.46], ['source-over', '0,0,0', 0.13]],
  [['multiply', '50,60,130', 0.55], ['source-over', '0,0,0', 0.18]],
  [['multiply', '130,50,70', 0.32], ['source-over', '0,0,0', 0.36]],
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fract = (v) => v - Math.floor(v);
const hash = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const mod = (a, b) => ((a % b) + b) % b;
const rgba = (c, a) => `rgba(${c},${a})`;
const TAU = Math.PI * 2;

function dot(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}
function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
const num = (v) => (Number.isFinite(v) ? v : 0);
const usable = (img) => !!img && (img.width || img.naturalWidth) > 0 && img.complete !== false;

export function backdropLayout(world, scrollX) {
  world = clamp(Math.trunc(num(world)), 0, 4);
  scrollX = num(scrollX);
  const a = WORLD_ART[world];
  const W = SCREEN_W * a.scale;
  const H = SCREEN_H * a.scale;
  const f = clamp(scrollX / 960, 0, 1);
  const x = -(W - SCREEN_W) * (0.5 * (1 - a.parallax) + a.parallax * f);
  const y = GROUND_Y - a.groundTop * H;
  return { x, y, w: W, h: H, groundY: y + a.groundTop * H };
}

export function loadBackdrops(baseUrl = 'assets/backgrounds/', makeImage = () => new Image(), timeoutMs = 8000) {
  const load = (file) => new Promise((resolve) => {
    let timer = null;
    const done = (v) => { if (timer) clearTimeout(timer); timer = null; resolve(v); };
    let im;
    try { im = makeImage(); } catch { resolve(null); return; }
    timer = setTimeout(() => done(null), timeoutMs);
    im.onload = () => done(im);
    im.onerror = () => done(null);
    try { im.src = baseUrl + file; } catch { done(null); }
  });
  return Promise.all([...WORLD_ART.map((a) => load(a.file)), load(TITLE_FILE)])
    .then((all) => ({ worlds: all.slice(0, 5), title: all[5] }));
}

// Incremental loading: onUpdate({ worlds, title }) fires as each image arrives (no give-up timer), so a slow image is
// still used when it finally loads.
export function loadBackdropsInto(onUpdate, baseUrl = 'assets/backgrounds/', makeImage = () => new Image()) {
  const bag = { worlds: [null, null, null, null, null], title: null };
  const set = (i, im) => { if (i < 5) bag.worlds[i] = im; else bag.title = im; onUpdate({ worlds: bag.worlds.slice(), title: bag.title }); };
  [...WORLD_ART.map((a) => a.file), TITLE_FILE].forEach((file, i) => {
    let im;
    try { im = makeImage(); } catch { return; }
    im.onload = () => set(i, im);
    im.onerror = () => {};
    try { im.src = baseUrl + file; } catch { /* stays on the code-art fallback */ }
  });
  return bag;
}

// ---------------------------------------------------------------- lightning
export function lightningFlash(t, boss = false) {
  const period = boss ? 4 : 6;
  const q = mod(t, period) - (period - 0.9);
  if (q < 0) return 0;
  if (q < 0.07) return 0.6;
  if (q < 0.14) return 0.12;
  if (q < 0.30) return 0.85 * (1 - (q - 0.14) / 0.16) + 0.05;
  return 0;
}

// ---------------------------------------------------------------- fallback scenes (no image)
function fbCoral(ctx, p) {
  const { scrollX: sx, t, palette: pal } = p;
  ctx.fillStyle = vgrad(ctx, 0, 140, [[0, pal.sky], [1, '#d6f4ff']]); ctx.fillRect(0, 0, 640, 140);
  // far islands
  ctx.fillStyle = '#5a9a78';
  for (let i = 0; i < 3; i++) {
    const x = mod(80 + i * 240 - sx * 0.08, 760) - 60;
    poly(ctx, [[x - 50, 132], [x - 18, 112 - i * 4], [x + 6, 120], [x + 30, 104 + i * 3], [x + 62, 132]]);
  }
  // sea
  ctx.fillStyle = vgrad(ctx, 130, GROUND_Y, [[0, '#4cc8e0'], [1, pal.sea]]); ctx.fillRect(0, 130, 640, GROUND_Y - 130);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 9; i++) ctx.fillRect(mod(i * 83 - sx * 0.25 + Math.sin(t + i) * 6, 660) - 10, 140 + (i % 4) * 14, 22 + (i % 3) * 8, 1.5);
  // distant ship wreck silhouette
  ctx.fillStyle = '#4a3322';
  const wx = 40 - sx * 0.3;
  poly(ctx, [[wx, 190], [wx + 12, 150], [wx + 14, 150], [wx + 16, 190]]);
  poly(ctx, [[wx - 30, 196], [wx - 20, 178], [wx + 40, 176], [wx + 56, 196]]);
  // sand
  ctx.fillStyle = vgrad(ctx, GROUND_Y - 4, 360, [[0, '#f6e6b0'], [1, pal.ground]]); ctx.fillRect(0, GROUND_Y - 4, 640, 360 - GROUND_Y + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; // foam line
  for (let x = 0; x < 640; x += 8) ctx.fillRect(x, GROUND_Y - 5 + Math.sin(x * 0.07 + t) * 1.5, 8, 2);
  // palms
  for (let i = 0; i < 3; i++) {
    const x = mod(30 + i * 330 - sx * 0.55, 1000) - 120;
    ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y + 10); ctx.quadraticCurveTo(x + 14, 120, x + 30 - i * 4, 70); ctx.stroke();
    ctx.fillStyle = '#2f9a3a';
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI + k * 0.7;
      ctx.beginPath(); ctx.moveTo(x + 30 - i * 4, 70);
      ctx.quadraticCurveTo(x + 30 - i * 4 + Math.cos(a) * 26, 56 + Math.sin(a) * 20, x + 30 - i * 4 + Math.cos(a) * 44, 82 + Math.sin(a) * 8 + k * 2);
      ctx.fill();
    }
  }
}

function fbEmber(ctx, p) {
  const { scrollX: sx, t, palette: pal } = p;
  ctx.fillStyle = vgrad(ctx, 0, 190, [[0, '#2a1838'], [0.55, '#a8402e'], [1, '#f08a30']]); ctx.fillRect(0, 0, 640, 190);
  ctx.fillStyle = '#4a2a34';
  for (let i = 0; i < 3; i++) { const x = mod(i * 260 - sx * 0.08, 800) - 100; poly(ctx, [[x, 190], [x + 70, 128 + i * 6], [x + 150, 190]]); }
  const vx = 330 - sx * 0.14;
  ctx.fillStyle = '#3a2428'; poly(ctx, [[vx - 190, 196], [vx - 22, 80], [vx + 22, 80], [vx + 190, 196]]);
  ctx.fillStyle = rgba('255,150,40', 0.7 + 0.3 * Math.sin(t * 3)); poly(ctx, [[vx - 22, 80], [vx - 8, 70], [vx + 10, 72], [vx + 22, 80]]);
  ctx.strokeStyle = '#ff8a20'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(vx, 80); ctx.quadraticCurveTo(vx - 30, 130, vx - 10, 170); ctx.quadraticCurveTo(vx + 20, 190, vx - 40, 205); ctx.stroke();
  ctx.fillStyle = 'rgba(70,50,60,0.55)'; // smoke
  for (let i = 0; i < 6; i++) dot(ctx, vx + Math.sin(t * 0.4 + i) * 10 + i * 6, 70 - i * 10, 16 + i * 4);
  ctx.fillStyle = vgrad(ctx, GROUND_Y - 4, 360, [[0, '#4a3a38'], [1, '#1e1618']]); ctx.fillRect(0, GROUND_Y - 4, 640, 160);
  ctx.strokeStyle = rgba('255,110,30', 0.75); ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const x = mod(i * 130 - sx * 0.7, 780) - 60;
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y + 6 + (i % 3) * 24); ctx.lineTo(x + 30, GROUND_Y + 22 + (i % 3) * 24); ctx.lineTo(x + 52, GROUND_Y + 14 + (i % 3) * 24); ctx.stroke();
  }
  void pal;
}

function fbFrost(ctx, p) {
  const { scrollX: sx, t } = p;
  ctx.fillStyle = vgrad(ctx, 0, 190, [[0, '#2a2f6a'], [0.6, '#6a78b8'], [1, '#cfe9f7']]); ctx.fillRect(0, 0, 640, 190);
  ctx.fillStyle = '#9fc4e8';
  for (let i = 0; i < 4; i++) { const x = mod(i * 190 - sx * 0.1, 800) - 90; poly(ctx, [[x, 190], [x + 30, 130 - i * 5], [x + 70, 110], [x + 120, 190]]); }
  ctx.fillStyle = '#c9ecfa';
  for (let i = 0; i < 3; i++) { const x = mod(60 + i * 300 - sx * 0.25, 900) - 100; poly(ctx, [[x, 200], [x + 8, 120 - i * 8], [x + 46, 100], [x + 66, 130], [x + 90, 200]]); }
  ctx.fillStyle = vgrad(ctx, 170, GROUND_Y, [[0, '#6aa8d0'], [1, '#3f7aa8']]); ctx.fillRect(0, 170, 640, GROUND_Y - 170);
  ctx.fillStyle = vgrad(ctx, GROUND_Y - 6, 360, [[0, '#f4fbff'], [1, '#c3dcee']]); ctx.fillRect(0, GROUND_Y - 6, 640, 160);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 7; i++) { const x = mod(i * 110 - sx * 0.6, 760) - 60; ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 2, 46, 6 + (i % 3) * 2, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#2f6a58';
  for (let i = 0; i < 3; i++) { const x = mod(30 + i * 320 - sx * 0.4, 900) - 60; poly(ctx, [[x, GROUND_Y], [x + 14, 140 - i * 6], [x + 28, GROUND_Y]]); poly(ctx, [[x + 2, 170], [x + 14, 120 - i * 6], [x + 26, 170]]); }
  void t;
}

function fbJungle(ctx, p) {
  const { scrollX: sx, t } = p;
  ctx.fillStyle = vgrad(ctx, 0, 200, [[0, '#f3d9a0'], [0.5, '#9cc890'], [1, '#2f6a3a']]); ctx.fillRect(0, 0, 640, 200);
  ctx.fillStyle = '#3d7a46';
  for (let i = 0; i < 9; i++) dot(ctx, mod(i * 90 - sx * 0.12, 760) - 50, 120 + (i % 3) * 10, 46);
  const tx = 420 - sx * 0.25;
  ctx.fillStyle = '#7e7a62';
  for (let k = 0; k < 5; k++) ctx.fillRect(tx - 70 + k * 10, 190 - k * 24, 140 - k * 20, 24);
  ctx.fillStyle = '#4a4a3c'; ctx.fillRect(tx - 10, 100, 20, 16);
  ctx.fillStyle = '#2a5a30';
  for (let i = 0; i < 12; i++) dot(ctx, mod(i * 64 - sx * 0.35, 760) - 40, 180 + (i % 4) * 6, 34);
  ctx.fillStyle = vgrad(ctx, GROUND_Y - 6, 360, [[0, '#a8884a'], [1, '#6e5a30']]); ctx.fillRect(0, GROUND_Y - 6, 640, 160);
  ctx.fillStyle = '#6a9a3a';
  for (let x = 0; x < 640; x += 10) ctx.fillRect(x, GROUND_Y - 8 + (hash(x) * 5), 10, 6);
  ctx.fillStyle = 'rgba(150,150,130,0.75)';
  for (let i = 0; i < 6; i++) { const x = mod(i * 120 - sx * 0.8, 780) - 70; ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 40 + (i % 3) * 30, 36, 8, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#4a3320'; // trunks
  ctx.fillRect(mod(-sx * 0.5, 1400) - 30, 0, 36, GROUND_Y + 8);
  ctx.fillRect(mod(560 - sx * 0.5, 1400) - 30, 0, 40, GROUND_Y + 8);
  void t;
}

function fbStorm(ctx, p) {
  const { scrollX: sx, t } = p;
  ctx.fillStyle = vgrad(ctx, 0, 170, [[0, '#14172a'], [1, '#3a3f58']]); ctx.fillRect(0, 0, 640, 170);
  ctx.fillStyle = 'rgba(70,60,100,0.5)';
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(mod(i * 130 - sx * 0.1 + t * 4, 780) - 70, 30 + (i % 3) * 22, 80, 22, 0, 0, TAU); ctx.fill(); }
  const fx = 320 - sx * 0.12;
  ctx.fillStyle = '#12141f';
  ctx.fillRect(fx - 110, 120, 220, 70);
  for (let k = 0; k < 6; k++) ctx.fillRect(fx - 110 + k * 40, 108, 24, 14);
  poly(ctx, [[fx - 22, 120], [fx - 10, 30], [fx, 18], [fx + 10, 30], [fx + 22, 120]]);
  ctx.fillStyle = 'rgba(90,200,255,0.9)'; ctx.fillRect(fx - 80, 100, 8, 12); ctx.fillRect(fx + 72, 100, 8, 12);
  ctx.fillStyle = vgrad(ctx, 170, GROUND_Y, [[0, '#1c3a52'], [1, '#0e1a2a']]); ctx.fillRect(0, 170, 640, GROUND_Y - 170);
  ctx.strokeStyle = 'rgba(200,230,255,0.5)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) { const x = mod(i * 70 - sx * 0.3 + t * 18, 700) - 30; ctx.beginPath(); ctx.moveTo(x, 190 + (i % 3) * 6); ctx.quadraticCurveTo(x + 14, 182 + (i % 3) * 6, x + 28, 190 + (i % 3) * 6); ctx.stroke(); }
  ctx.fillStyle = vgrad(ctx, GROUND_Y - 4, 360, [[0, '#6a7088'], [1, '#2c3042']]); ctx.fillRect(0, GROUND_Y - 4, 640, 160);
  ctx.strokeStyle = 'rgba(15,18,30,0.8)'; ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) { const x = mod(i * 100 - sx * 0.7, 800) - 60; ctx.beginPath(); ctx.moveTo(x, GROUND_Y); ctx.lineTo(x - 20, 360); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(0, 270); ctx.lineTo(640, 270); ctx.stroke();
  ctx.fillStyle = '#8a90a8'; ctx.fillRect(0, GROUND_Y - 12, 640, 3);
}

const FALLBACKS = [fbCoral, fbEmber, fbFrost, fbJungle, fbStorm];

// ---------------------------------------------------------------- grade
function drawGrade(ctx, world, lvl) {
  const ops = GRADES[clamp(lvl, 1, 10) - 1];
  for (const [op, color, a] of ops) {
    ctx.globalCompositeOperation = op;
    ctx.fillStyle = rgba(color, a);
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }
  ctx.globalCompositeOperation = 'source-over';
  // soft vignette on every level; stronger and colored on the boss
  const boss = lvl === 10;
  const g = ctx.createRadialGradient(320, 190, 150, 320, 190, 420);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, boss ? rgba(BOSS_VIGNETTE[world], 0.55) : 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
}

// ---------------------------------------------------------------- ambient effects
function ambCoral(ctx, p) {
  const { scrollX: sx, t, boss, lay } = p;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < (lay ? 0 : 3); i++) { // painted clouds already exist when the backdrop is present
    const x = mod(hash(i + 5) * 900 + t * (4 + i * 2) - sx * 0.08, 820) - 120, y = 18 + hash(i + 9) * 55;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(x + k * 20, y + (k === 1 ? -5 : 0), 24, 9, 0, 0, TAU); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
  const gulls = boss ? 5 : 3;
  for (let i = 0; i < gulls; i++) {
    const x = mod(hash(i + 20) * 900 + t * (14 + hash(i) * 8) - sx * 0.15, 760) - 60;
    const y = 40 + hash(i + 30) * 50 + Math.sin(t * 2 + i) * 4;
    const w = Math.sin(t * 6 + i * 2) * 3;
    ctx.beginPath(); ctx.moveTo(x - 7, y - w); ctx.lineTo(x, y + 2); ctx.lineTo(x + 7, y - w); ctx.stroke();
  }
  const y0 = lay ? lay.y + lay.h * 0.5 : 135, y1 = lay ? Math.min(lay.y + lay.h * 0.66, 195) : 195;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < (boss ? 40 : 26); i++) {
    const a = Math.sin(t * 2.5 + hash(i + 50) * TAU);
    if (a < 0.3) continue;
    const x = mod(hash(i + 60) * 700 - sx * 0.2, 640), y = y0 + hash(i + 70) * Math.max(4, y1 - y0);
    ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5);
  }
}

function ambEmber(ctx, p) {
  const { scrollX: sx, t, boss } = p;
  const n = boss ? 70 : 44;
  for (let i = 0; i < n; i++) {
    const sp = 14 + hash(i) * 30;
    const y = SCREEN_H - mod(t * sp + hash(i + 100) * 420, 420) + 20;
    const x = mod(hash(i * 3 + 1) * 760 - sx * 0.4 + Math.sin(t * 0.8 + i) * 14, 700) - 30;
    const a = 0.45 + 0.45 * Math.sin(t * 6 + i);
    ctx.fillStyle = rgba(i % 3 ? '255,150,40' : '255,210,90', clamp(a, 0.1, 1));
    dot(ctx, x, y, 0.8 + hash(i + 7) * 1.6);
  }
  ctx.fillStyle = 'rgba(180,170,170,0.35)';
  for (let i = 0; i < (boss ? 36 : 22); i++) {
    const x = mod(hash(i + 200) * 760 + t * 12 - sx * 0.3, 700) - 30;
    const y = mod(hash(i + 300) * 360 + t * 8, 380) - 10;
    dot(ctx, x, y, 1 + hash(i + 400) * 1.2);
  }
}

function ambFrost(ctx, p) {
  const { scrollX: sx, t, boss } = p;
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 2; k++) {
    for (let x = 0; x < 640; x += 10) {
      const h = 40 + 30 * Math.sin(x * 0.02 + t * 0.6 + k * 2);
      const a = 0.035 + 0.03 * Math.sin(t + x * 0.05 + k) + (boss ? 0.02 : 0);
      ctx.fillStyle = rgba(k ? '170,90,255' : '80,255,180', clamp(a, 0.01, 0.12));
      ctx.fillRect(x, 8 + k * 16 + 10 * Math.sin(x * 0.01 + t * 0.3), 10, h);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  const layers = [[boss ? 60 : 40, 1.1, 18, 0.3], [boss ? 40 : 24, 2, 40, 0.8]];
  for (const [n, size, speed, par] of layers) {
    ctx.fillStyle = `rgba(255,255,255,${size > 1.5 ? 0.9 : 0.6})`;
    for (let i = 0; i < n; i++) {
      const x = mod(hash(i * 5 + size) * 760 - sx * par + Math.sin(t * 0.7 + i) * 12, 680) - 20;
      const y = mod(hash(i * 7 + size) * 400 + t * speed, 380) - 10;
      dot(ctx, x, y, size * (0.7 + hash(i + 3) * 0.6));
    }
  }
}

function ambJungle(ctx, p) {
  const { scrollX: sx, t, boss } = p;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < (boss ? 5 : 4); i++) {
    const x0 = mod(40 + i * 150 - sx * 0.1, 760) - 60;
    ctx.fillStyle = rgba('255,240,170', 0.05 + 0.04 * Math.sin(t * 0.5 + i));
    poly(ctx, [[x0, 0], [x0 + 40, 0], [x0 - 70, 290], [x0 - 150, 290]]);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(255,240,150,0.75)';
  for (let i = 0; i < (boss ? 40 : 28); i++) {
    const x = mod(hash(i) * 700 + t * 6 + Math.sin(t * 0.6 + i) * 20 - sx * 0.5, 680) - 20;
    const y = mod(hash(i + 90) * 380 - t * 5, 380);
    dot(ctx, x, y, 0.9 + hash(i + 5) * 0.8);
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < (boss ? 14 : 10); i++) {
    const x = mod(hash(i + 400) * 640 + Math.sin(t * 0.5 + i * 2) * 40 - sx * 0.3, 640);
    const y = 120 + hash(i + 500) * 150 + Math.sin(t * 0.7 + i) * 18;
    const a = clamp(0.5 + 0.5 * Math.sin(t * 2 + i * 3), 0.05, 1);
    ctx.fillStyle = rgba('200,255,120', 0.12 * a); dot(ctx, x, y, 6);
    ctx.fillStyle = rgba('240,255,170', 0.9 * a); dot(ctx, x, y, 1.4);
  }
  ctx.globalCompositeOperation = 'source-over';
}

export const LIGHTNING_REDUCED_ALPHA = 0.12;
function ambStorm(ctx, p) {
  const { scrollX: sx, t, boss, lay, reduced } = p;
  ctx.strokeStyle = 'rgba(190,210,255,0.4)'; ctx.lineWidth = 1;
  ctx.beginPath();
  const n = boss ? 130 : 85;
  for (let i = 0; i < n; i++) {
    const x = mod(hash(i) * 800 - sx * 0.5 - t * 60, 760) - 60 + 40;
    const y = mod(hash(i + 100) * 400 + t * 420, 400) - 20;
    ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 16);
  }
  ctx.stroke();
  const yb = lay ? Math.min(lay.y + lay.h * 0.7, 200) : 190;
  ctx.fillStyle = 'rgba(235,245,255,0.7)';
  for (let i = 0; i < 18; i++) {
    const ph = mod(t * 0.9 + hash(i + 11), 1);
    dot(ctx, mod(hash(i + 12) * 700 - sx * 0.4, 640), yb - ph * 26, 1 + (1 - ph) * 1.2);
  }
  const f = lightningFlash(t, boss);
  if (f > 0) {
    ctx.fillStyle = `rgba(214,228,255,${(Math.min(f * 0.55, reduced ? LIGHTNING_REDUCED_ALPHA : 1)).toFixed(3)})`; // reduced motion: a faint, capped flash
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    if (f > 0.3) { // jagged bolt, position fixed per flash
      const cyc = Math.floor(t / (boss ? 4 : 6));
      let x = 80 + hash(cyc + 3) * 480;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, 0);
      for (let y = 20; y < 200; y += 20) { x += (hash(cyc * 13 + y) - 0.5) * 36; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }
}

const AMBIENT = [ambCoral, ambEmber, ambFrost, ambJungle, ambStorm];

// ---------------------------------------------------------------- foreground props
function drawFgProps(ctx, world, level, lvl, sx) {
  const n = 5 + (level % 4) + (lvl === 10 ? 3 : 0);
  for (let i = 0; i < n; i++) {
    const key = level * 17 + world * 101 + i * 7;
    const x = mod(hash(key) * 2100 - sx * 1.6, 2100) - 150;
    if (x < -30 || x > 670) continue;
    const s = 0.7 + hash(key + 7) * 0.5;
    const v = Math.floor(hash(key + 3) * 3);
    const b = SCREEN_H; // bottom edge; every prop stays below y=342
    switch (world) {
      case 0:
        if (v === 0) { ctx.strokeStyle = '#3f9a3c'; ctx.lineWidth = 2; ctx.beginPath(); for (let k = -1; k <= 1; k++) { ctx.moveTo(x, b); ctx.lineTo(x + k * 6 * s, b - 15 * s); } ctx.stroke(); }
        else if (v === 1) { ctx.fillStyle = '#8a7a66'; ctx.beginPath(); ctx.ellipse(x, b, 14 * s, 9 * s, 0, Math.PI, TAU); ctx.fill(); }
        else { ctx.strokeStyle = '#ff6f8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, b); ctx.lineTo(x, b - 12 * s); ctx.moveTo(x, b - 6 * s); ctx.lineTo(x + 6 * s, b - 14 * s); ctx.moveTo(x, b - 8 * s); ctx.lineTo(x - 5 * s, b - 15 * s); ctx.stroke(); }
        break;
      case 1:
        ctx.fillStyle = '#1c1416'; poly(ctx, [[x - 14 * s, b], [x - 6 * s, b - 14 * s], [x + 8 * s, b - 11 * s], [x + 16 * s, b]]);
        if (v === 0) { ctx.strokeStyle = rgba('255,120,30', 0.8); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 4 * s, b - 12 * s); ctx.lineTo(x + 2 * s, b - 4 * s); ctx.stroke(); }
        break;
      case 2:
        ctx.fillStyle = v === 0 ? 'rgba(210,240,255,0.95)' : 'rgba(160,215,245,0.9)';
        poly(ctx, [[x - 6 * s, b], [x - 1 * s, b - (v === 2 ? 12 : 17) * s], [x + 6 * s, b]]);
        if (v === 1) poly(ctx, [[x + 5 * s, b], [x + 11 * s, b - 11 * s], [x + 16 * s, b]]);
        break;
      case 3:
        ctx.strokeStyle = v === 2 ? '#6aa82e' : '#2f8a3a'; ctx.lineWidth = 2; ctx.beginPath();
        for (let k = -2; k <= 2; k++) { ctx.moveTo(x, b); ctx.quadraticCurveTo(x + k * 5 * s, b - 10 * s, x + k * 9 * s, b - 16 * s + Math.abs(k) * 3); }
        ctx.stroke();
        break;
      default:
        if (v === 0) { ctx.fillStyle = '#3a3f52'; ctx.fillRect(x - 9 * s, b - 14 * s, 18 * s, 14 * s); ctx.strokeStyle = '#6a7088'; ctx.lineWidth = 1; ctx.strokeRect(x - 9 * s, b - 14 * s, 18 * s, 14 * s); }
        else if (v === 1) { ctx.fillStyle = '#4a4f62'; ctx.fillRect(x - 18 * s, b - 8 * s, 36 * s, 8 * s); ctx.fillStyle = '#6a7088'; ctx.fillRect(x - 18 * s, b - 8 * s, 36 * s, 2); }
        else { ctx.fillStyle = 'rgba(90,150,200,0.45)'; ctx.beginPath(); ctx.ellipse(x, b - 2, 18 * s, 3, 0, 0, TAU); ctx.fill(); }
    }
  }
}

// ---------------------------------------------------------------- public draw
export function drawBackground(ctx, info) {
  const { backdrops = null } = info;
  const w = clamp(Math.trunc(num(info.world)), 0, 4);
  const lvl = clamp(Math.trunc(num(info.levelInWorld)) || 1, 1, 10);
  const level = clamp(Math.trunc(num(info.level)), 0, 100000);
  const scrollX = num(info.scrollX), t = num(info.t);
  const boss = lvl === 10;
  ctx.save();
  try {
  const img = backdrops && backdrops.worlds ? backdrops.worlds[w] : null;
  let lay = null;
  if (usable(img)) {
    lay = backdropLayout(w, scrollX);
    ctx.drawImage(img, lay.x, lay.y, lay.w, lay.h);
  } else {
    FALLBACKS[w](ctx, { scrollX, t, palette: WORLD_ART[w].palette, lvl });
  }
  drawGrade(ctx, w, lvl);
  AMBIENT[w](ctx, { scrollX, t, boss, lay, reduced: !!info.reduced });
  drawFgProps(ctx, w, level, lvl, scrollX);
  } finally { ctx.restore(); }
}

export function drawTitleBackdrop(ctx, t, backdrops) {
  t = num(t);
  ctx.save();
  try {
  const img = backdrops ? backdrops.title : null;
  const sway = 0.5 + 0.5 * Math.sin(t * 0.07);
  if (usable(img)) {
    const z = 1.06 + 0.04 * Math.sin(t * 0.05);
    const w = SCREEN_W * z, h = SCREEN_H * z;
    ctx.drawImage(img, -(w - SCREEN_W) * sway, -(h - SCREEN_H) * 0.4, w, h);
  } else {
    ctx.fillStyle = vgrad(ctx, 0, SCREEN_H, [[0, '#1e2a5a'], [0.45, '#e07a5a'], [0.62, '#ffd27a'], [0.63, '#1b8fb8'], [1, '#0d3a5a']]);
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    ctx.fillStyle = '#ffe9a8'; dot(ctx, 320, 224 + Math.sin(t * 0.1) * 2, 34);
    ctx.fillStyle = '#16384a';
    for (let i = 0; i < 5; i++) poly(ctx, [[60 + i * 120, 232], [90 + i * 120, 206 - (i % 2) * 10], [130 + i * 120, 232]]);
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = rgba('255,230,170', 0.035 + 0.025 * Math.sin(t * 0.6 + i * 2));
    const x = 180 + i * 140 + Math.sin(t * 0.2 + i) * 20;
    poly(ctx, [[x, 0], [x + 50, 0], [x + 160, 360], [x + 40, 360]]);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.ellipse(mod(hash(i + 3) * 900 + t * (5 + i * 2), 820) - 90, 30 + i * 22, 60, 9, 0, 0, TAU); ctx.fill();
  }
  const g = ctx.createRadialGradient(320, 180, 140, 320, 180, 400);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,20,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  } finally { ctx.restore(); }
}

export function drawWorldIntroBackdrop(ctx, world, t, backdrops) {
  const w = clamp(Math.trunc(num(world)), 0, 4);
  t = num(t);
  ctx.save();
  try {
  const img = backdrops && backdrops.worlds ? backdrops.worlds[w] : null;
  const z = 1.02 + 0.03 * clamp(t / 6, 0, 1.5);
  const cw = SCREEN_W * z, ch = SCREEN_H * z;
  if (usable(img)) {
    // upper-middle focus so the landmark (not just the ground) is what pushes in
    ctx.drawImage(img, -(cw - SCREEN_W) * 0.5, -(ch - SCREEN_H) * 0.35, cw, ch);
  } else {
    const pal = WORLD_ART[w].palette;
    ctx.fillStyle = vgrad(ctx, 0, SCREEN_H, [[0, pal.sky], [0.6, pal.sea], [1, pal.ground]]);
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  }
  ctx.fillStyle = 'rgba(4,6,16,0.58)';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  const g = ctx.createRadialGradient(320, 180, 120, 320, 180, 380);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  } finally { ctx.restore(); }
}
