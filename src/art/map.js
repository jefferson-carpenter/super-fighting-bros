// The level select world map: a sea map of the five islands and, one zoom closer, a world's ten levels on a winding trail.
// Layout and hit testing live in ../mapgeom.js (pure). This file only paints.
// The static parts (ocean, islands, labels, trail, level nodes) are drawn once into an offscreen canvas and reused until the
// canvas size or the progress changes; each frame only adds the pulse, the bobbing hero marker, the dotted route march and the
// focus ring (all frozen when motion is reduced).
import {
  MAP_W, MAP_H, ISLANDS, COMPASS, worldOf, islandOutline, routeRuns, labelRect, bossMarkerPos, heroMarkerPos,
  levelNodes, trailPoints, worldSummary, worldUnlocked, PER_WORLD, WORLD_TOTAL,
} from '../mapgeom.js';
import { drawWorldIntroBackdrop } from './worlds.js';

const FONT = 'system-ui, "Segoe UI", Helvetica, Arial, sans-serif';
const TAU = Math.PI * 2;
const RIM = '#6fb4e8', TEXT = '#e8eef5', DIM = '#8a97a6', GOLD = '#f2c14e', CYAN = '#7fe0ff', GREEN = '#3fbf6a';
export const ZOOM_SCALE = { overviewMax: 1.9, islandMin: 0.78 };

// Land colours per world: [light, dark, edge, shallows]
const LAND = [
  ['#f6e3a1', '#d9b86a', '#8f6f35', 'rgba(110,235,230,0.34)'],
  ['#6a504a', '#2e2220', '#140c0b', 'rgba(255,120,60,0.20)'],
  ['#f7fcff', '#b5d9ee', '#5d86a6', 'rgba(190,235,255,0.36)'],
  ['#6fb257', '#2f6a2e', '#173a19', 'rgba(110,230,170,0.30)'],
  ['#7a7f9c', '#383d56', '#14172a', 'rgba(150,170,230,0.26)'],
];
const TINT = ['#f6e3a1', '#ff8a4a', '#cfeaff', '#7fe08a', '#a9b4ff']; // the world's accent (route, rings, banner glints)

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const usable = (img) => !!img && (img.width || img.naturalWidth) > 0 && img.complete !== false;
const ease = (p) => p * p * (3 - 2 * p);

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function txt(ctx, str, x, y, { size = 12, color = TEXT, align = 'center', weight = '600', base = 'middle' } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillText(str, x, y);
  ctx.restore();
}
function steel(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#e8eef5'); g.addColorStop(1, '#7d8b9a');
  return g;
}
function blobPath(ctx, pts, grow = 1, cx = 0, cy = 0) {
  ctx.beginPath();
  const P = pts.map(([x, y]) => [cx + (x - cx) * grow, cy + (y - cy) * grow]);
  const n = P.length;
  ctx.moveTo((P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  ctx.closePath();
}
function pill(ctx, x, y, w, h, { alpha = 0.86, stroke = null, glow = false } = {}) {
  ctx.save();
  rr(ctx, x, y, w, h, Math.min(10, h / 2));
  ctx.fillStyle = `rgba(9,14,22,${alpha})`; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = stroke ?? steel(ctx, y, y + h);
  if (glow) { ctx.shadowColor = RIM; ctx.shadowBlur = 8; }
  ctx.stroke();
  ctx.restore();
}

// ---- marks ----------------------------------------------------------------------------------
function star(ctx, cx, cy, ro, ri, fill, edge) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? ri : ro; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = edge; ctx.stroke();
}
function badgeDisc(ctx, cx, cy, r, fill) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#05080d'; ctx.stroke();
}
function checkMark(ctx, cx, cy, s, color = '#fff') {
  ctx.beginPath(); ctx.moveTo(cx - s * 0.5, cy + s * 0.05); ctx.lineTo(cx - s * 0.12, cy + s * 0.42); ctx.lineTo(cx + s * 0.55, cy - s * 0.4);
  ctx.lineWidth = Math.max(1.6, s * 0.28); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.stroke();
}
export function drawSkull(ctx, cx, cy, s, fill = '#f3ece0', dark = '#2a1216') {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy - s * 0.12, s * 0.62, Math.PI * 0.9, Math.PI * 2.1); ctx.lineTo(cx + s * 0.34, cy + s * 0.62); ctx.lineTo(cx - s * 0.34, cy + s * 0.62); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = dark; ctx.stroke();
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.arc(cx - s * 0.25, cy - s * 0.08, s * 0.17, 0, TAU); ctx.arc(cx + s * 0.25, cy - s * 0.08, s * 0.17, 0, TAU); ctx.fill();
  ctx.fillRect(cx - s * 0.05, cy + s * 0.14, s * 0.1, s * 0.16);
  ctx.restore();
}
// The marks on a level node, placed on the rim so none is hidden behind another: found power chest (gold star), found
// weapon chest (blue diamond), secret cache found (cyan star), cleared (green check). Only found things are drawn.
export function drawNodeMarks(ctx, nd) {
  const at = (deg, d = nd.r + 1) => [nd.x + Math.cos(deg * Math.PI / 180) * d, nd.y + Math.sin(deg * Math.PI / 180) * d];
  for (const m of nd.marks) {
    if (m === 'cleared') { const [x, y] = at(45); badgeDisc(ctx, x, y, 8, GREEN); checkMark(ctx, x, y + 0.5, 7.5); }
    else if (m === 'chest') { const [x, y] = at(-135); star(ctx, x, y, 9, 4, GOLD, '#4a3300'); }
    else if (m === 'weapon') {
      const [x, y] = at(-45);
      ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 7, y); ctx.closePath();
      ctx.fillStyle = '#9fd0ff'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#0b2040'; ctx.stroke();
    } else if (m === 'cache') { const [x, y] = at(135); star(ctx, x, y, 9, 4, CYAN, '#0b2433'); }
  }
}

// ---- the hero marker (a bobbing red-bandana head over a little arrow) ----------------------------
export function drawHeroMarker(ctx, x, y, t, reduced) {
  const bob = reduced ? 0 : Math.sin(t * 4.2) * 2.2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(5, 10); ctx.lineTo(0, 17); ctx.closePath();
  ctx.fillStyle = '#d9333f'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#05080d'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, TAU); ctx.fillStyle = '#f2c9a0'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#05080d'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(9, -2); ctx.lineTo(-9, -2); ctx.closePath();
  ctx.fillStyle = '#d9333f'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(8.5, -3.5); ctx.lineTo(15, -6); ctx.lineTo(13, 0); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#05080d'; ctx.stroke();
  ctx.fillStyle = '#05080d';
  ctx.beginPath(); ctx.arc(-3, 2.5, 1.3, 0, TAU); ctx.arc(3, 2.5, 1.3, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---- offscreen layers ------------------------------------------------------------------------
const layers = new Map(); // name -> { key, c }
function layerScale(ctx) {
  const w = ctx?.canvas?.width;
  const s = Number.isFinite(w) && w > 0 ? w / MAP_W : 1;
  return clamp(Math.round(s * 4) / 4, 1, 3);
}
// Draws `paint(g)` into a cached offscreen canvas (or straight into ctx when there is no DOM, as in the tests), then blits it.
export function cachedLayer(name, key, ctx, paint) {
  const scale = layerScale(ctx);
  const fullKey = `${scale}|${key}`;
  if (typeof document === 'undefined') return null;
  let e = layers.get(name);
  if (!e || e.key !== fullKey) {
    let c;
    try { c = document.createElement('canvas'); } catch { return null; }
    c.width = Math.round(MAP_W * scale); c.height = Math.round(MAP_H * scale);
    const g = c.getContext?.('2d');
    if (!g) return null;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    paint(g);
    e = { key: fullKey, c };
    layers.set(name, e);
  }
  return e.c;
}
export function resetMapCache() { layers.clear(); }
function blit(ctx, name, key, paint) {
  const c = cachedLayer(name, key, ctx, paint);
  if (c) ctx.drawImage(c, 0, 0, MAP_W, MAP_H);
  else paint(ctx);
}

// ---- overview: the sea -------------------------------------------------------------------------
function paintOcean(g) {
  const sea = g.createLinearGradient(0, 0, 0, MAP_H);
  sea.addColorStop(0, '#0a2748'); sea.addColorStop(0.5, '#0f4a70'); sea.addColorStop(1, '#082338');
  g.fillStyle = sea; g.fillRect(0, 0, MAP_W, MAP_H);
  const glow = g.createRadialGradient(320, 190, 20, 320, 190, 380);
  glow.addColorStop(0, 'rgba(90,190,230,0.30)'); glow.addColorStop(1, 'rgba(0,0,0,0.0)');
  g.fillStyle = glow; g.fillRect(0, 0, MAP_W, MAP_H);
  // chart graticule
  g.lineWidth = 1; g.strokeStyle = 'rgba(190,225,255,0.07)';
  for (let x = 40; x < MAP_W; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, MAP_H); g.stroke(); }
  for (let y = 40; y < MAP_H; y += 80) { g.beginPath(); g.moveTo(0, y); g.lineTo(MAP_W, y); g.stroke(); }
  // swell lines: small deterministic wave strokes
  g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const h1 = Math.sin(i * 12.9898) * 43758.5453, h2 = Math.sin(i * 78.233 + 1.7) * 24634.6345;
    const x = (h1 - Math.floor(h1)) * MAP_W, y = 74 + (h2 - Math.floor(h2)) * (MAP_H - 100);
    const len = 9 + (i % 4) * 4;
    g.strokeStyle = `rgba(170,225,255,${0.10 + (i % 3) * 0.04})`; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x - len, y); g.quadraticCurveTo(x - len / 2, y - 3.5, x, y); g.quadraticCurveTo(x + len / 2, y + 3.5, x + len, y); g.stroke();
  }
  // soft cloud shadows drifting over the water
  for (const [cx, cy, rx, ry] of [[180, 300, 90, 22], [470, 96, 80, 18], [585, 330, 70, 16]]) {
    g.fillStyle = 'rgba(0,10,28,0.16)'; g.beginPath(); g.ellipse(cx, cy, rx, ry, -0.12, 0, TAU); g.fill();
  }
}
function paintCompass(g) {
  const { x, y, r } = COMPASS;
  g.save(); g.translate(x, y);
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = 'rgba(9,18,30,0.55)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(190,215,240,0.6)'; g.stroke();
  g.beginPath(); g.arc(0, 0, r - 5, 0, TAU); g.lineWidth = 0.8; g.strokeStyle = 'rgba(190,215,240,0.35)'; g.stroke();
  for (let i = 0; i < 4; i++) {
    g.save(); g.rotate(i * Math.PI / 2);
    g.beginPath(); g.moveTo(0, -r + 3); g.lineTo(4.5, 0); g.lineTo(0, 0); g.closePath(); g.fillStyle = i === 0 ? '#e0434f' : '#dfe8f2'; g.fill();
    g.beginPath(); g.moveTo(0, -r + 3); g.lineTo(-4.5, 0); g.lineTo(0, 0); g.closePath(); g.fillStyle = i === 0 ? '#9e1f2b' : '#9fb0c2'; g.fill();
    g.restore();
  }
  g.restore();
  txt(g, 'N', x, y - r - 7, { size: 11, color: '#dfe8f2', weight: '700' });
}

function decor(g, w, cx, cy, rx, ry) {
  const s = rx / 44;
  g.save(); g.translate(cx, cy); g.scale(s, s * (ry / rx) / (38 / 44));
  if (w === 0) { // palms on warm sand, a green tuft
    g.fillStyle = 'rgba(70,160,90,0.9)'; g.beginPath(); g.ellipse(2, 6, 17, 8, 0, 0, TAU); g.fill();
    for (const [px, py, k] of [[-14, 2, 1], [8, -6, 1.15], [18, 10, 0.85]]) {
      g.strokeStyle = '#7a5226'; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py + 12 * k); g.quadraticCurveTo(px + 2 * k, py + 3, px + 1, py - 9 * k); g.stroke();
      g.strokeStyle = '#2f9a46'; g.lineWidth = 2.4;
      for (let a = 0; a < 5; a++) { const th = -Math.PI / 2 + (a - 2) * 0.62; g.beginPath(); g.moveTo(px + 1, py - 9 * k); g.quadraticCurveTo(px + 1 + Math.cos(th) * 7 * k, py - 9 * k + Math.sin(th) * 7 * k - 2, px + 1 + Math.cos(th) * 12 * k, py - 9 * k + Math.sin(th) * 9 * k + 5); g.stroke(); }
    }
  } else if (w === 1) { // volcano with a lava crown and streams
    g.fillStyle = '#3a2a27'; g.beginPath(); g.moveTo(-26, 16); g.lineTo(-8, -20); g.lineTo(8, -20); g.lineTo(26, 16); g.closePath(); g.fill();
    g.fillStyle = '#ff7a2a'; g.beginPath(); g.moveTo(-9, -20); g.quadraticCurveTo(0, -14, 9, -20); g.quadraticCurveTo(0, -26, -9, -20); g.fill();
    g.strokeStyle = '#ff9a3a'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-3, -16); g.quadraticCurveTo(-8, -2, -12, 12); g.moveTo(4, -16); g.quadraticCurveTo(9, -4, 8, 14); g.stroke();
    g.fillStyle = 'rgba(210,200,195,0.55)'; for (const [x, y, r] of [[2, -29, 6], [8, -35, 5], [-1, -40, 4]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  } else if (w === 2) { // ice peaks
    for (const [x, h, wd] of [[-14, 24, 13], [2, 34, 15], [17, 20, 11]]) {
      g.fillStyle = '#8fc4e4'; g.beginPath(); g.moveTo(x - wd, 14); g.lineTo(x, 14 - h); g.lineTo(x + wd, 14); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x - wd * 0.42, 14 - h * 0.58); g.lineTo(x, 14 - h); g.lineTo(x + wd * 0.42, 14 - h * 0.58); g.lineTo(x, 14 - h * 0.5); g.closePath(); g.fill();
    }
  } else if (w === 3) { // canopy and a stepped temple
    g.fillStyle = '#1f5a28'; for (const [x, y, r] of [[-17, 2, 11], [-4, 9, 10], [15, 4, 12], [-8, -9, 9], [10, -10, 8]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.fillStyle = '#c9b27a'; g.fillRect(-9, -2, 18, 6); g.fillRect(-6.5, -7, 13, 5); g.fillRect(-4, -11, 8, 4);
    g.fillStyle = '#8a7340'; g.fillRect(-1.6, 0, 3.2, 4);
  } else { // storm fortress: towers, a rod and a bolt
    g.fillStyle = '#23283d'; g.fillRect(-22, -2, 44, 16); g.fillRect(-20, -12, 9, 12); g.fillRect(11, -14, 9, 14); g.fillRect(-4, -20, 8, 22);
    g.fillStyle = '#4a5072'; g.fillRect(-22, -2, 44, 3);
    g.strokeStyle = '#c9d3de'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -20); g.lineTo(0, -29); g.stroke();
    g.fillStyle = '#ffe36a'; g.beginPath(); g.moveTo(6, -36); g.lineTo(1, -27); g.lineTo(5, -27); g.lineTo(-1, -17); g.lineTo(10, -29); g.lineTo(5.5, -29); g.closePath(); g.fill();
    g.fillStyle = 'rgba(58,62,84,0.8)'; for (const [x, y] of [[-12, -30], [14, -26]]) { g.beginPath(); g.ellipse(x, y, 11, 5, 0, 0, TAU); g.fill(); }
  }
  g.restore();
}

function paintIsland(g, w, progress) {
  const isl = ISLANDS[w], pts = islandOutline(w), [light, dark, edge, shallows] = LAND[w];
  const open = worldUnlocked(progress, w);
  g.save();
  // shallow water ring and a foam line
  blobPath(g, pts, 1.3, isl.cx, isl.cy); g.fillStyle = shallows; g.fill();
  blobPath(g, pts, 1.12, isl.cx, isl.cy); g.fillStyle = 'rgba(255,255,255,0.20)'; g.fill();
  blobPath(g, pts, 1.12, isl.cx, isl.cy); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]);
  // land
  const land = g.createLinearGradient(0, isl.cy - isl.ry, 0, isl.cy + isl.ry);
  land.addColorStop(0, light); land.addColorStop(1, dark);
  blobPath(g, pts); g.fillStyle = land; g.fill();
  g.lineWidth = 2.5; g.strokeStyle = edge; g.stroke();
  g.save(); blobPath(g, pts); g.clip();
  decor(g, w, isl.cx, isl.cy + 2, isl.rx, isl.ry);
  // soft light from the top left, shadow bottom right
  const sh = g.createLinearGradient(isl.cx - isl.rx, isl.cy - isl.ry, isl.cx + isl.rx, isl.cy + isl.ry);
  sh.addColorStop(0, 'rgba(255,255,255,0.20)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,20,0.28)');
  g.fillStyle = sh; g.fillRect(isl.cx - isl.rx - 10, isl.cy - isl.ry - 10, isl.rx * 2 + 20, isl.ry * 2 + 20);
  if (!open) { g.fillStyle = 'rgba(6,16,30,0.5)'; g.fillRect(isl.cx - isl.rx - 10, isl.cy - isl.ry - 10, isl.rx * 2 + 20, isl.ry * 2 + 20); }
  g.restore();
  if (!open) { blobPath(g, pts, 1.3, isl.cx, isl.cy); g.fillStyle = 'rgba(6,16,30,0.3)'; g.fill(); }
  g.restore();
}

function paintBanner(g, w, progress) {
  const L = labelRect(w), s = worldSummary(progress, w);
  const open = s.unlocked;
  g.save();
  rr(g, L.x, L.y, L.w, L.h, 9);
  const bg = g.createLinearGradient(0, L.y, 0, L.y + L.h);
  bg.addColorStop(0, '#202e42'); bg.addColorStop(1, '#0d1520');
  g.fillStyle = bg; g.globalAlpha = 0.95; g.fill(); g.globalAlpha = 1;
  g.lineWidth = 2; g.strokeStyle = steel(g, L.y, L.y + L.h); g.stroke();
  g.fillStyle = open ? TINT[w] : '#47525f'; g.fillRect(L.x + 10, L.y + 2, L.w - 20, 2); // glint along the top edge
  g.restore();
  txt(g, s.name, L.x + L.w / 2, L.y + 12.5, { size: 13, color: open ? TEXT : '#aab4c0', weight: '800' });
  const done = s.cleared >= PER_WORLD;
  txt(g, open ? `${s.label} cleared` : 'Locked', L.x + L.w / 2, L.y + 27, { size: 11, color: open ? (done ? GOLD : '#b6c6d8') : '#8a97a6', weight: '600' });
}

function paintBossMarker(g, w, progress) {
  const s = worldSummary(progress, w), p = bossMarkerPos(w), r = 10.5;
  g.save();
  g.beginPath(); g.arc(p.x, p.y, r, 0, TAU);
  if (s.bossBeaten) { g.fillStyle = '#e8b73a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#4a3300'; g.stroke(); checkMark(g, p.x, p.y + 0.5, 9, '#3a2600'); }
  else if (s.bossUnlocked) { g.fillStyle = '#5a1a22'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#ff9aa4'; g.stroke(); drawSkull(g, p.x, p.y, 7.4); }
  else { g.fillStyle = 'rgba(14,22,34,0.85)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#4a5664'; g.stroke(); drawSkull(g, p.x, p.y, 6.6, '#5b6674', '#1a222d'); }
  g.restore();
}

function paintOverview(g, progress) {
  paintOcean(g);
  paintCompass(g);
  // frame
  g.save(); rr(g, 5, 5, MAP_W - 10, MAP_H - 10, 12); g.lineWidth = 3; g.strokeStyle = steel(g, 0, MAP_H); g.stroke();
  rr(g, 8.5, 8.5, MAP_W - 17, MAP_H - 17, 9); g.lineWidth = 1; g.strokeStyle = 'rgba(111,180,232,0.55)'; g.stroke(); g.restore();
  for (let w = 0; w < WORLD_TOTAL; w++) paintIsland(g, w, progress);
  for (let w = 0; w < WORLD_TOTAL; w++) { paintBossMarker(g, w, progress); paintBanner(g, w, progress); }
}

// ---- island view: the trail --------------------------------------------------------------------------
function segmentPath(g, P, k) { // Catmull-Rom segment k -> k+1 as a bezier
  const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)];
  g.bezierCurveTo(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y);
}

function paintNode(g, nd, w) {
  const open = nd.status !== 'locked', next = nd.status === 'next';
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 8;
  g.beginPath(); g.arc(nd.x, nd.y, nd.r, 0, TAU);
  const fill = g.createLinearGradient(0, nd.y - nd.r, 0, nd.y + nd.r);
  if (nd.boss) { fill.addColorStop(0, open ? '#5a2a34' : '#2a2026'); fill.addColorStop(1, open ? '#2a1218' : '#14101a'); }
  else if (open) { fill.addColorStop(0, next ? '#35506f' : '#2d4058'); fill.addColorStop(1, '#16212f'); }
  else { fill.addColorStop(0, '#1c2530'); fill.addColorStop(1, '#0d131b'); }
  g.fillStyle = fill; g.fill();
  g.shadowBlur = 0;
  g.lineWidth = nd.boss ? 4 : 3.2;
  g.strokeStyle = !open ? '#34404d' : next ? RIM : nd.boss ? '#ffb0b8' : steel(g, nd.y - nd.r, nd.y + nd.r);
  g.stroke();
  g.restore();
  if (nd.boss) {
    drawSkull(g, nd.x, nd.y - 8, open ? 9 : 8, open ? '#f3ece0' : '#566170', open ? '#2a1216' : '#161d27');
    txt(g, String(nd.n), nd.x, nd.y + 15, { size: 13, color: open ? '#ffd9dd' : '#8a97a6', weight: '800' });
  } else {
    txt(g, String(nd.n), nd.x, nd.y + 0.5, { size: 17, color: open ? TEXT : '#8a97a6', weight: '800' });
  }
  if (!open) { // a small plain 'lock' bar under the number: no padlock, the state is also in the info line
    g.save(); g.fillStyle = '#3a4653'; rr(g, nd.x - 6, nd.y + (nd.boss ? 21 : 10), 12, 3, 1.5); g.fill(); g.restore();
  }
  drawNodeMarks(g, nd);
}

function paintIslandView(g, world, progress, backdrops) {
  drawWorldIntroBackdrop(g, world, 0, backdrops);
  const top = g.createLinearGradient(0, 0, 0, 90); top.addColorStop(0, 'rgba(5,8,13,0.75)'); top.addColorStop(1, 'rgba(5,8,13,0)');
  g.fillStyle = top; g.fillRect(0, 0, MAP_W, 90);
  const bot = g.createLinearGradient(0, 270, 0, MAP_H); bot.addColorStop(0, 'rgba(5,8,13,0)'); bot.addColorStop(1, 'rgba(5,8,13,0.75)');
  g.fillStyle = bot; g.fillRect(0, 270, MAP_W, MAP_H - 270);
  g.save(); rr(g, 5, 5, MAP_W - 10, MAP_H - 10, 12); g.lineWidth = 3; g.strokeStyle = steel(g, 0, MAP_H); g.stroke();
  rr(g, 8.5, 8.5, MAP_W - 17, MAP_H - 17, 9); g.lineWidth = 1; g.strokeStyle = 'rgba(111,180,232,0.55)'; g.stroke(); g.restore();
  const P = trailPoints(world), nodes = levelNodes(world, progress); // (painted once per cache rebuild)
  // the trail: a dark bed, then dots (bright up to the furthest level reached, dim after it)
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < P.length - 1; k++) {
    g.beginPath(); g.moveTo(P[k].x, P[k].y); segmentPath(g, P, k);
    g.lineWidth = 15; g.strokeStyle = 'rgba(6,10,16,0.72)'; g.stroke();
  }
  for (let k = 0; k < P.length - 1; k++) {
    const reached = nodes[k + 1].status !== 'locked';
    g.beginPath(); g.moveTo(P[k].x, P[k].y); segmentPath(g, P, k);
    g.setLineDash([0.1, 9]); g.lineWidth = 6.5; g.strokeStyle = reached ? TINT[world] : 'rgba(170,185,205,0.38)'; g.stroke();
  }
  g.setLineDash([]); g.restore();
  for (const nd of nodes) paintNode(g, nd, world);
}

// ---- dynamic overlays ---------------------------------------------------------------------------------
function dynamicOverview(ctx, state, t, reduced) {
  const progress = state.progress;
  // sailing route: dotted, marching toward the next island; bright where both ends are open
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let w = 0; w < WORLD_TOTAL - 1; w++) {
    const lit = worldUnlocked(progress, w + 1);
    for (const pts of routeRuns(w)) {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.setLineDash([0.1, 8]); ctx.lineDashOffset = reduced ? 0 : -(t * 9);
      ctx.lineWidth = 4.5; ctx.strokeStyle = lit ? '#ffe9a8' : 'rgba(190,210,230,0.35)'; ctx.stroke();
    }
  }
  ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.restore();
  const cur = worldOf(progress?.highestUnlocked ?? 1);
  const isl = ISLANDS[cur];
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3.2);
  ctx.save();
  ctx.beginPath(); ctx.ellipse(isl.cx, isl.cy, isl.rx * (1.2 + 0.06 * pulse), isl.ry * (1.2 + 0.06 * pulse), 0, 0, TAU);
  ctx.lineWidth = 2; ctx.strokeStyle = `rgba(255,226,140,${0.35 + 0.4 * (1 - pulse)})`; ctx.stroke();
  ctx.restore();
  const hp = heroMarkerPos(cur);
  drawHeroMarker(ctx, hp.x, hp.y - 4, t, reduced);
  if (!state.diffFocus) { // keyboard / pad focus
    const w = clamp(Math.trunc(num(state.mapWorld)), 0, WORLD_TOTAL - 1), L = labelRect(w), f = ISLANDS[w];
    ctx.save();
    ctx.shadowColor = RIM; ctx.shadowBlur = 12; ctx.lineWidth = 3; ctx.strokeStyle = RIM;
    ctx.beginPath(); ctx.ellipse(f.cx, f.cy, f.rx + 14, f.ry + 14, 0, 0, TAU); ctx.stroke();
    rr(ctx, L.x - 3, L.y - 3, L.w + 6, L.h + 6, 11); ctx.stroke();
    ctx.restore();
  }
}

function dynamicIsland(ctx, state, t, reduced, world) {
  const nodes = nodesFor(world, state.progress);
  const next = nodes.find((n) => n.status === 'next');
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3.4);
  if (next) {
    ctx.save();
    ctx.beginPath(); ctx.arc(next.x, next.y, next.r + 5 + 4 * pulse, 0, TAU);
    ctx.lineWidth = 2.5; ctx.strokeStyle = `rgba(255,226,140,${0.4 + 0.5 * (1 - pulse)})`; ctx.stroke();
    ctx.restore();
    drawHeroMarker(ctx, next.x, next.y - next.r - 17, t, reduced);
  }
  if (!state.diffFocus) {
    const cur = nodes.find((n) => n.n === state.cursor);
    if (cur) {
      ctx.save();
      ctx.shadowColor = RIM; ctx.shadowBlur = 12; ctx.lineWidth = 3.5; ctx.strokeStyle = '#bfe3ff';
      ctx.beginPath(); ctx.arc(cur.x, cur.y, cur.r + 7, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }
}

// ---- public -------------------------------------------------------------------------------------------
let lastKey = null;
const progKey = (p) => { // memoised on the progress object's parts: steady-state frames build no strings
  const parts = [p, p?.difficulty, p?.highestUnlocked, p?.chestsFound, p?.weaponChestsFound, p?.cachesFound, p?.gameCleared];
  if (lastKey && lastKey.parts.every((v, i) => v === parts[i])) return lastKey.key;
  lastKey = { parts, key: `${p?.difficulty ?? ''}|${p?.highestUnlocked}|${p?.gameCleared === true ? 1 : 0}|${(p?.chestsFound ?? []).join(',')}|${(p?.weaponChestsFound ?? []).join(',')}|${(p?.cachesFound ?? []).join(',')}` };
  return lastKey.key;
};
export const progressKey = progKey; // for tests: what makes the cached map layers rebuild
let lastNodes = null;
function nodesFor(world, progress) { // levelNodes only changes with the world or the progress key
  const key = progKey(progress);
  if (lastNodes && lastNodes.world === world && lastNodes.key === key) return lastNodes.nodes;
  lastNodes = { world, key, nodes: levelNodes(world, progress) };
  return lastNodes.nodes;
}

let islandKey = null;
function overviewLayer(ctx, progress) { blit(ctx, 'overview', progKey(progress), (g) => paintOverview(g, progress)); }
function islandLayer(ctx, world, progress, backdrops) {
  const img = backdrops?.worlds?.[world];
  const base = progKey(progress), ready = usable(img) ? 1 : 0;
  if (!islandKey || islandKey.base !== base || islandKey.world !== world || islandKey.ready !== ready) islandKey = { base, world, ready, key: `${world}|${base}|${ready}` };
  blit(ctx, 'island', islandKey.key, (g) => paintIslandView(g, world, progress, backdrops));
}

// Draws the whole map (no buttons, no text chrome: ui.js adds those). opts: { backdrops, reduced }.
export function drawWorldMap(ctx, state, t, opts = {}) {
  t = num(t);
  const reduced = !!opts.reduced;
  const backdrops = opts.backdrops ?? null;
  const progress = state.progress;
  const z = state.zoom;
  if (z && !reduced) {
    const p = clamp(num(z.t) / 0.3, 0, 1), q = ease(z.dir === 'in' ? p : 1 - p);
    const world = clamp(Math.trunc(num(z.world)), 0, WORLD_TOTAL - 1);
    const isl = ISLANDS[world];
    if (q < 1) {
      ctx.save(); ctx.globalAlpha = 1 - q;
      const s = 1 + (ZOOM_SCALE.overviewMax - 1) * q;
      ctx.translate(isl.cx, isl.cy); ctx.scale(s, s); ctx.translate(-isl.cx, -isl.cy);
      overviewLayer(ctx, progress);
      ctx.restore();
    }
    if (q > 0) {
      ctx.save(); ctx.globalAlpha = q;
      const s = ZOOM_SCALE.islandMin + (1 - ZOOM_SCALE.islandMin) * q;
      ctx.translate(MAP_W / 2, MAP_H / 2); ctx.scale(s, s); ctx.translate(-MAP_W / 2, -MAP_H / 2);
      islandLayer(ctx, world, progress, backdrops);
      ctx.restore();
    }
    return;
  }
  if (state.mapView === 'overview') {
    overviewLayer(ctx, progress);
    dynamicOverview(ctx, state, t, reduced);
  } else {
    const world = worldOf(state.cursor);
    islandLayer(ctx, world, progress, backdrops);
    dynamicIsland(ctx, state, t, reduced, world);
  }
}
