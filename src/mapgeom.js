// World map layout for the level select screen. Pure data and maths: no window/document, no drawing.
// Logical 640x360 canvas. Two views share this file so drawing and tap handling can never drift apart:
//   overview: a sea map with the five islands (worlds) and a sailing route 1 -> 5
//   island:   one world's ten levels along a winding trail (the 10th is the boss)
import { TOTAL_LEVELS, SECRET_CACHE_LEVELS } from './levels.js';
import { WORLDS } from './worlds.js';

export const MAP_W = 640, MAP_H = 360;
export const WORLD_TOTAL = 5, PER_WORLD = 10;
export const TOP_BAR_H = 70;          // Back / Difficulty buttons live above this line
export const FOOTER_Y = 336;          // baseline of the key hint line
export const NODE_R = 23, BOSS_R = 30; // level node radii (logical px): 46 / 60 px touch targets
export const MAP_TOAST_LOCKED = 'Clear earlier islands first';

// Short one-line flavour per world (the level select header and the overview tooltip).
export const FLAVOUR = [
  'Warm shallows and shadow pirates',
  'Smoking cliffs and lava golems',
  'Frozen straits and hungry wolves',
  'Vines, ruins and silent ninjas',
  'Drones circle the last stronghold',
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toLevel = (n) => (Number.isFinite(n) ? clamp(Math.floor(n), 1, TOTAL_LEVELS) : 1);

// ---- level <-> world ---------------------------------------------------------------------
export const worldOf = (level) => Math.floor((toLevel(level) - 1) / PER_WORLD);     // 0..4
export const nodeOfLevel = (level) => (toLevel(level) - 1) % PER_WORLD;              // 0..9
export const levelOf = (world, node) => clamp(Math.floor(world), 0, WORLD_TOTAL - 1) * PER_WORLD + clamp(Math.floor(node), 0, PER_WORLD - 1) + 1;
export const firstLevelOf = (world) => levelOf(world, 0);
export const lastLevelOf = (world) => levelOf(world, PER_WORLD - 1);

// ---- progress ------------------------------------------------------------------------------
const highestOf = (progress) => toLevel(progress?.highestUnlocked);
export const worldUnlocked = (progress, world) => firstLevelOf(world) <= highestOf(progress);
export const unlockedWorlds = (progress) => [0, 1, 2, 3, 4].filter((w) => worldUnlocked(progress, w));

// A level below the highest unlocked one has been beaten (the same rule the old tiles used for 'open').
// Level 50 cannot be told apart from 'reached' once it is the highest: the save has no separate flag.
export const isCleared = (progress, n) => n < highestOf(progress) || (n === TOTAL_LEVELS && progress?.gameCleared === true);

export function levelStatus(progress, n) {
  const h = highestOf(progress);
  if (n > h) return 'locked';
  if (n === h) return isCleared(progress, n) ? 'cleared' : 'next';
  return 'cleared';
}

export function clearedCount(progress, world) {
  const h = highestOf(progress);
  return clamp(h - 1 - world * PER_WORLD + (progress?.gameCleared === true && world === WORLD_TOTAL - 1 ? 1 : 0), 0, PER_WORLD);
}

export function worldSummary(progress, world) {
  const h = highestOf(progress);
  const cleared = clearedCount(progress, world);
  const bossLevel = lastLevelOf(world);
  return {
    world, name: WORLDS[world].name, flavour: FLAVOUR[world],
    unlocked: worldUnlocked(progress, world),
    current: worldOf(h) === world,
    cleared, total: PER_WORLD, label: `${cleared} of ${PER_WORLD}`,
    bossName: WORLDS[world].bossName,
    bossUnlocked: h >= bossLevel,
    bossBeaten: h > bossLevel || (bossLevel === TOTAL_LEVELS && progress?.gameCleared === true),
  };
}

// The marks shown on a level node: only things that were actually found (an unfound chest or cache shows nothing).
export function nodeMarks(progress, n) {
  const marks = [];
  if (isCleared(progress, n)) marks.push('cleared');
  if ((progress?.chestsFound ?? []).includes(n)) marks.push('chest');
  if ((progress?.weaponChestsFound ?? []).includes(n)) marks.push('weapon');
  if (SECRET_CACHE_LEVELS.includes(n) && (progress?.cachesFound ?? []).includes(n)) marks.push('cache');
  return marks;
}
export const MARK_TEXT = { chest: 'Power chest found', weapon: 'Weapon chest found', cache: 'Secret cache found' };

// ---- overview: islands -----------------------------------------------------------------------
export const ISLANDS = [
  { cx: 92, cy: 234, rx: 48, ry: 42 },
  { cx: 205, cy: 138, rx: 50, ry: 42 },
  { cx: 322, cy: 234, rx: 50, ry: 42 },
  { cx: 448, cy: 138, rx: 52, ry: 42 },
  { cx: 562, cy: 234, rx: 46, ry: 42 },
];
export const LABEL_W = 128, LABEL_H = 36;

export function labelRect(world) {
  const i = ISLANDS[world];
  return { x: i.cx - LABEL_W / 2, y: i.cy + i.ry + 6, w: LABEL_W, h: LABEL_H };
}
export function islandBounds(world) {
  const i = ISLANDS[world];
  return { x: i.cx - i.rx, y: i.cy - i.ry, w: i.rx * 2, h: i.ry * 2 };
}
// Tap area of an island: its bounds plus the label under it, with a little slack.
export function islandHitRects(world) {
  const b = islandBounds(world), l = labelRect(world), s = 4;
  return [{ x: b.x - s, y: b.y - s, w: b.w + 2 * s, h: b.h + 2 * s }, l];
}
// Where the boss marker sits (top right of the island) and the hero marker floats (above it).
export const bossMarkerPos = (world) => ({ x: ISLANDS[world].cx + ISLANDS[world].rx * 0.72, y: ISLANDS[world].cy - ISLANDS[world].ry * 0.7 });
export const heroMarkerPos = (world) => ({ x: ISLANDS[world].cx, y: ISLANDS[world].cy - ISLANDS[world].ry - 9 });
export const COMPASS = { x: 62, y: 124, r: 28 };

const PHASES = [[0.4, 1.7, 2.9], [2.2, 0.6, 4.1], [4.4, 3.3, 1.1], [1.3, 5.0, 3.6], [3.1, 2.4, 0.2]];
// A deterministic organic outline (closed polygon, 44 points) that stays inside the island's ellipse bounds.
export function islandOutline(world, points = 44) {
  const i = ISLANDS[world], [a, b, c] = PHASES[world];
  const raw = [];
  let max = 0;
  for (let k = 0; k < points; k++) {
    const th = (k / points) * Math.PI * 2;
    const r = 1 + 0.13 * Math.sin(2 * th + a) + 0.1 * Math.sin(3 * th + b) + 0.06 * Math.sin(5 * th + c) + 0.03 * Math.sin(8 * th + a * b);
    raw.push([th, r]); if (r > max) max = r;
  }
  return raw.map(([th, r]) => [i.cx + (i.rx * r / max) * Math.cos(th), i.cy + (i.ry * r / max) * Math.sin(th)]);
}

// The sailing route from island w to island w+1: a gentle curve that leaves one shore and arrives at the next without
// crossing any island banner (the banners hang under the islands, so the route comes in from the side or the top).
export function routeCurve(w) {
  w = clamp(Number.isFinite(w) ? Math.floor(w) : 0, 0, WORLD_TOTAL - 2);
  const A = ISLANDS[w], B = ISLANDS[w + 1];
  const edge = 3;
  const legs = [
    { a: [A.cx, A.cy - A.ry - edge], c: [A.cx, B.cy], b: [B.cx - B.rx - edge, B.cy] },          // up the left of island 2
    { a: [A.cx + A.rx + edge, A.cy], c: [B.cx, A.cy], b: [B.cx, B.cy - B.ry - edge] },          // across and down onto island 3
    { a: [A.cx + A.rx + edge, A.cy], c: [A.cx + A.rx - 12, B.cy], b: [B.cx - B.rx - edge, B.cy] }, // up to island 4
    { a: [A.cx + A.rx + edge, A.cy], c: [B.cx, A.cy], b: [B.cx, B.cy - B.ry - edge] },          // across and down onto island 5
  ];
  const { a, b, c } = legs[w];
  const pts = [];
  const N = 24;
  for (let k = 0; k <= N; k++) {
    const t = k / N, u = 1 - t;
    pts.push({ x: u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y: u * u * a[1] + 2 * u * t * c[1] + t * t * b[1] });
  }
  return pts;
}
// The same route cut into runs that skip the banners (so the dotted line never runs across a label).
const runsCache = [];
export function routeRuns(w) {
  w = clamp(Number.isFinite(w) ? Math.floor(w) : 0, 0, WORLD_TOTAL - 2);
  if (runsCache[w]) return runsCache[w];
  const labels = [0, 1, 2, 3, 4].map(labelRect);
  const hidden = (p) => labels.some((l) => p.x > l.x - 4 && p.x < l.x + l.w + 4 && p.y > l.y - 4 && p.y < l.y + l.h + 4);
  const runs = [];
  let cur = [];
  for (const p of routeCurve(w)) { if (hidden(p)) { if (cur.length) runs.push(cur); cur = []; } else cur.push(p); }
  if (cur.length) runs.push(cur);
  return (runsCache[w] = runs.filter((r) => r.length >= 2));
}

// ---- island view: the trail --------------------------------------------------------------------
const TRAIL = { x0: 52, x1: 588, y: 192, amp: 48, freq: 0.72 };
const TRAIL_PHASE = [0.3, 1.9, 3.4, 5.0, 0.9];
const trailCache = [];
export function trailPoints(world) {
  if (trailCache[world]) return trailCache[world];
  const pts = [];
  for (let k = 0; k < PER_WORLD; k++) {
    const x = TRAIL.x0 + (TRAIL.x1 - TRAIL.x0) * k / (PER_WORLD - 1);
    const y = TRAIL.y + TRAIL.amp * Math.sin(k * TRAIL.freq + TRAIL_PHASE[world]);
    pts.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  return (trailCache[world] = pts);
}
export const nodeRadius = (k) => (k === PER_WORLD - 1 ? BOSS_R : NODE_R);

// Everything the island view draws for the nodes: one record per level, in trail order.
export function levelNodes(world, progress) {
  return trailPoints(world).map((p, k) => {
    const n = levelOf(world, k);
    return { n, node: k, x: p.x, y: p.y, r: nodeRadius(k), boss: k === PER_WORLD - 1, status: levelStatus(progress, n), marks: nodeMarks(progress, n) };
  });
}

// ---- hit testing (shared by drawing and tap handling) -------------------------------------------
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
export function islandAt(x, y) {
  for (let w = 0; w < WORLD_TOTAL; w++) for (const r of islandHitRects(w)) if (inRect(r, x, y)) return w;
  return -1;
}
export function nodeAt(world, x, y) {
  let best = null, bd = Infinity;
  for (const nd of levelNodes(world, null)) {
    const d = Math.hypot(x - nd.x, y - nd.y);
    if (d <= nd.r + 3 && d < bd) { best = nd; bd = d; }
  }
  return best ? best.n : 0;
}
// What a tap on the map itself means (the Back and Difficulty buttons are handled by ui.js).
export function mapTarget(view, world, x, y) {
  if (view === 'overview') { const w = islandAt(x, y); return w >= 0 ? { type: 'island', world: w } : null; }
  const n = nodeAt(world, x, y);
  return n ? { type: 'level', n } : null;
}

// The island that follows `from` in `dir` (-1 or 1) among the unlocked ones, or `from` when there is none.
export function stepWorld(progress, from, dir) {
  const open = unlockedWorlds(progress);
  const idx = open.indexOf(from);
  if (idx < 0) return open.includes(clamp(from, 0, WORLD_TOTAL - 1)) ? from : open[open.length - 1] ?? 0;
  return open[clamp(idx + dir, 0, open.length - 1)];
}

// Where the cursor goes when an island is opened: keep it if it is already in that world and playable,
// else the next level to play there (the highest unlocked one, or the boss when the world is done).
export function entryLevel(progress, world, cursor) {
  const h = highestOf(progress);
  if (cursor >= firstLevelOf(world) && cursor <= lastLevelOf(world) && cursor <= h) return cursor;
  return clamp(h, firstLevelOf(world), lastLevelOf(world));
}
