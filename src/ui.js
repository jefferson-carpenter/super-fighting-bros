// Canvas UI helpers in the style-guide look: dark slate panels, brushed-steel borders, steel-blue rim glow.
import { WORLDS } from './worlds.js';
import { TOTAL_LEVELS, levelConfig } from './levels.js';
import { POWERS } from './powers.js';
import { menuItems, currentDifficulty, activeWorld } from './scenes.js';
import { mapTarget, worldOf, nodeMarks, MARK_TEXT, FLAVOUR } from './mapgeom.js';
import { drawWorldMap } from './art/map.js';
import { CHEST_REVEAL, CHEST_REACH_X } from './session.js';
import { LANE_TOLERANCE } from './combat.js';
import { drawWeaponIcon } from './art/weapons.js';
import { WEAPONS } from './weapons.js';
import { canTakeWeapon } from './weapons.js';
import { stripRects, stripBounds, countRect, COUNT_H } from './stockhud.js';
import { KEYMAPS } from './input.js';
import { DIFFICULTIES, difficultyOf, DIFFICULTY_IDS } from './difficulty.js';
import { TIPS_PAGES, TIPS_COUNT, TIPS_LAYOUT, layoutPage } from './tips.js';

export const W = 640, H = 360;
export const FONT = 'system-ui, "Segoe UI", Helvetica, Arial, sans-serif';
export const COLORS = { p1: '#d9333f', p2: '#2f6fd0', rim: '#6fb4e8', steelHi: '#e8eef5', steelLo: '#7d8b9a', slateHi: '#1b2634', slateLo: '#0f1722', text: '#e8eef5', dim: '#8a97a6' };
const HEAL_FLASH_TIME = 0.5;
const POWER_LOOK = { fire: { c: '#ff8a2a', g: 'F' }, shield: { c: '#6fb4e8', g: 'S' }, speed: { c: '#7fe08a', g: 'W' } };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function steelGradient(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, COLORS.steelHi); g.addColorStop(1, COLORS.steelLo);
  return g;
}

export function drawPanel(ctx, x, y, w, h, { glow = true, radius = 10, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, COLORS.slateHi); g.addColorStop(1, COLORS.slateLo);
  roundRect(ctx, x, y, w, h, radius); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = steelGradient(ctx, y, y + h);
  roundRect(ctx, x, y, w, h, radius); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = COLORS.rim;
  if (glow) { ctx.shadowColor = COLORS.rim; ctx.shadowBlur = 6; }
  roundRect(ctx, x + 3.5, y + 3.5, w - 7, h - 7, Math.max(2, radius - 3)); ctx.stroke();
  ctx.restore();
}

export function text(ctx, str, x, y, { size = 14, color = COLORS.text, align = 'left', weight = '600', baseline = 'alphabetic' } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function drawWordmark(ctx, cx, cy, size = 44) {
  const str = 'SUPER FIGHTING BROS';
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const top = cy - size / 2, bot = cy + size / 2;
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size / 7); ctx.strokeStyle = '#05080d';
  ctx.strokeText(str, cx, cy);
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, '#f6f9fc'); g.addColorStop(0.48, '#aab6c3'); g.addColorStop(0.52, '#5f6c7b'); g.addColorStop(1, '#c9d3de');
  ctx.fillStyle = g; ctx.fillText(str, cx, cy);
  // highlight line along the bevel
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, W, size * 0.18); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText(str, cx, cy - 1);
  ctx.restore();
  ctx.shadowColor = COLORS.rim; ctx.shadowBlur = 8; ctx.lineWidth = 1; ctx.strokeStyle = COLORS.rim;
  ctx.strokeText(str, cx, cy);
  ctx.restore();
}

export function drawButton(ctx, label, x, y, w, h, selected, { disabled = false } = {}) {
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, selected ? '#2a3b52' : COLORS.slateHi); g.addColorStop(1, COLORS.slateLo);
  roundRect(ctx, x, y, w, h, 8); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = steelGradient(ctx, y, y + h); ctx.stroke();
  if (selected) {
    ctx.lineWidth = 1.5; ctx.strokeStyle = COLORS.rim; ctx.shadowColor = COLORS.rim; ctx.shadowBlur = 10;
    roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 6); ctx.stroke();
  }
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2, { size: 16, align: 'center', baseline: 'middle', color: disabled ? COLORS.dim : COLORS.text });
}

export function drawMenu(ctx, items, selected, cx, top, { w = 200, h = 34, gap = 10 } = {}) {
  items.forEach((label, i) => drawButton(ctx, label, cx - w / 2, top + i * (h + gap), w, h, i === selected));
}

// Shared geometry so drawing and tap hit-testing can never drift apart.
// title and paused use 44 px buttons (touch targets); the result screens keep the compact 34.
const MENU_GEOM = { title: { top: 112, w: 220, h: 44, gap: 6 }, results: { top: 150, w: 200 }, gameOver: { top: 150, w: 200 }, victory: { top: 200, w: 200 }, paused: { top: 80, w: 190, h: 44, gap: 6 } };
const MENU_H = 34, MENU_GAP = 10;
// Difficulty picker: tall buttons with a one-line description under each (pitch 66), then Back.
const PICKER = { top: 62, w: 280, h: 44, pitch: 66 };
export function menuRects(state) {
  if (state.scene === 'difficulty') return menuItems(state).map((label, index) => ({ index, label, x: W / 2 - PICKER.w / 2, y: PICKER.top + index * PICKER.pitch, w: PICKER.w, h: PICKER.h }));
  const g = MENU_GEOM[state.scene];
  if (!g) return [];
  return menuItems(state).map((label, index) => ({ index, label, x: W / 2 - g.w / 2, y: g.top + index * ((g.h ?? MENU_H) + (g.gap ?? MENU_GAP)), w: g.w, h: g.h ?? MENU_H }));
}
export const FINISH_RECT = { x: 250, y: 296, w: 140, h: 34 }; // touch 'Finish level' button, only during the end-of-level chest wait
export const BACK_RECT = { x: 40, y: 22, w: 70, h: 44 };
export const DIFFICULTY_RECT = { x: 428, y: 22, w: 168, h: 44 }; // level select: cycles Easy / Normal / Hard
export const FULLSCREEN_RECT = { x: 270, y: 264, w: 100, h: 44 };

// UI mode set by main.js: touch = on-screen controls active; fullscreen = the browser can go fullscreen.
export const view = { touch: false, fullscreen: false, pad: false }; // pad: the last input came from a gamepad

const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
// What a tap at logical (x, y) means in the current scene, or null.
export function tapTarget(state, x, y) {
  const s = state.scene;
  if (s === 'play') return null;
  if (s === 'worldIntro') return { type: 'confirm' };
  if (s === 'levelSelect') {
    if (view.touch && inRect(BACK_RECT, x, y)) return { type: 'back' };
    if (inRect(DIFFICULTY_RECT, x, y)) return { type: 'difficulty' };
    return mapTarget(state.mapView, activeWorld(state), x, y); // {type:'island', world} on the sea map, {type:'level', n} on a trail
  }
  if (s === 'howToPlay') { for (const r of tipsRects(state)) if (inRect(r, x, y)) return r.target; return null; }
  if (s === 'title' && view.touch && view.fullscreen && inRect(FULLSCREEN_RECT, x, y)) return { type: 'fullscreen' };
  for (const r of menuRects(state)) if (inRect(r, x, y)) return { type: 'item', index: r.index };
  return null;
}

export function drawTitle(ctx, state, t) {
  drawPanel(ctx, 70, 24, 500, 312, { alpha: 0.92 });
  drawWordmark(ctx, W / 2, 62, 38);
  text(ctx, 'Two heroes. One crew. Fifty islands.', W / 2, 100, { size: 14, align: 'center', color: COLORS.dim, weight: '500' });
  menuRects(state).forEach((r) => drawButton(ctx, r.label, r.x, r.y, r.w, r.h, r.index === state.index));
  if (view.touch && view.fullscreen) drawButton(ctx, 'Fullscreen', FULLSCREEN_RECT.x, FULLSCREEN_RECT.y, FULLSCREEN_RECT.w, FULLSCREEN_RECT.h, false);
  else text(ctx, view.touch ? 'Tap to choose' : 'Arrows or W A S D to choose, Enter to select', W / 2, 296, { size: 12, align: 'center', color: COLORS.dim, weight: '500' });
}

// How to play: Previous / Next buttons and one tap target per page dot, all 44 px tall. Page 1 has Back on the left, the last page Done on the right.
const TIPS_NAV = { y: 296, h: 44, btnW: 116, dotW: 36 };
export function tipsRects(state) {
  const page = state.tipsPage ?? 0, last = TIPS_COUNT - 1, n = TIPS_NAV;
  const out = [{ x: 40, y: n.y, w: n.btnW, h: n.h, label: page === 0 ? 'Back' : 'Previous', target: page === 0 ? { type: 'back' } : { type: 'left' } }];
  out.push({ x: W - 40 - n.btnW, y: n.y, w: n.btnW, h: n.h, label: page === last ? 'Done' : 'Next', target: page === last ? { type: 'back' } : { type: 'right' } });
  const x0 = W / 2 - (TIPS_COUNT * n.dotW) / 2;
  for (let i = 0; i < TIPS_COUNT; i++) out.push({ x: x0 + i * n.dotW, y: n.y, w: n.dotW, h: n.h, dot: i, target: { type: 'page', n: i } });
  return out;
}

const KEYCAP_FONT = (size, weight) => `${weight} ${size}px ${FONT}`;
function drawKeycap(ctx, label, x, y, w) {
  const h = TIPS_LAYOUT.capH;
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#2a3b52'); g.addColorStop(1, COLORS.slateLo);
  roundRect(ctx, x, y, w, h, 4); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = steelGradient(ctx, y, y + h); ctx.stroke();
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 0.5, { size: 12, align: 'center', baseline: 'middle', weight: '700' });
}

export function drawHowToPlay(ctx, state, t = 0) {
  const page = Math.min(TIPS_COUNT - 1, Math.max(0, state.tipsPage ?? 0)), p = TIPS_PAGES[page];
  if (state.tipsOrigin === 'paused') overlayShade(ctx, 0.6);
  drawPanel(ctx, 20, 12, 600, 336, { alpha: 0.96 });
  text(ctx, p.heading, TIPS_LAYOUT.x, 44, { size: 22, weight: '800' });
  text(ctx, `Page ${page + 1} of ${TIPS_COUNT}`, W - TIPS_LAYOUT.x, 44, { size: 12, align: 'right', color: COLORS.dim, weight: '500' });
  const measure = (str, size, weight = '600') => { ctx.save(); ctx.font = KEYCAP_FONT(size, weight); const w = ctx.measureText(str).width; ctx.restore(); return w; };
  const lay = layoutPage(p, measure), L = lay.L;
  for (const col of lay.columns) {
    if (col.title) text(ctx, col.title, col.x, col.titleY + L.lineH / 2, { size: L.size, baseline: 'middle', color: COLORS.rim, weight: '800' });
    for (const row of col.rows) {
      const mid = row.y + L.lineH / 2;
      if (row.keys) { let cx = col.x; row.keys.forEach((k, i) => { drawKeycap(ctx, k, cx, mid - L.capH / 2, row.capWs[i]); cx += row.capWs[i] + L.capGap; }); }
      else if (row.weapon) drawWeaponIcon(ctx, row.weapon, col.x + 12, mid + 2, 26, t);
      else if (row.power) drawPowerIcon(ctx, row.power, POWERS[row.power].duration, col.x + 10, mid, POWERS[row.power].duration);
      else if (row.bullet) { ctx.save(); ctx.fillStyle = COLORS.rim; ctx.beginPath(); ctx.arc(col.x + 4, mid, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      row.lines.forEach((line, i) => text(ctx, line, col.x + row.textX, mid + i * L.lineH, { size: L.size, baseline: 'middle', weight: '500' }));
    }
  }
  for (const r of tipsRects(state)) {
    if (r.dot === undefined) { drawButton(ctx, r.label, r.x, r.y, r.w, r.h, false); continue; }
    const cx = r.x + r.w / 2, cy = r.y + 12, on = r.dot === page;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, on ? 5 : 4, 0, Math.PI * 2);
    if (on) { ctx.fillStyle = COLORS.rim; ctx.shadowColor = COLORS.rim; ctx.shadowBlur = 6; ctx.fill(); }
    else { ctx.lineWidth = 1.5; ctx.strokeStyle = COLORS.steelLo; ctx.stroke(); }
    ctx.restore();
  }
  if (!view.touch) text(ctx, 'Left and right turn pages, Esc to go back', W / 2, 330, { size: 11, align: 'center', color: COLORS.dim, weight: '500' });
}

export function drawDifficultyPicker(ctx, state, t) {
  drawPanel(ctx, 100, 12, 440, 326, { alpha: 0.94 });
  text(ctx, state.players === 2 ? 'Two players: choose difficulty' : 'One player: choose difficulty', W / 2, 40, { size: 17, align: 'center' });
  menuRects(state).forEach((r) => {
    const id = DIFFICULTY_IDS[r.index];
    drawButton(ctx, r.label, r.x, r.y, r.w, r.h, r.index === state.index);
    if (id) text(ctx, DIFFICULTIES[id].description, W / 2, r.y + r.h + 15, { size: 12, align: 'center', color: COLORS.dim, weight: '500' });
  });
  if (view.touch) return;
  text(ctx, 'Enter to select, Esc to go back', W / 2, 330, { size: 11, align: 'center', color: COLORS.dim, weight: '500' });
}

// A small cyan star: the secret cache of this level was found (a different colour from the gold 'Chest' label).
export function drawCacheMark(ctx, cx, cy) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.6 : 6; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = '#7fe0ff'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#0b2433'; ctx.stroke();
  ctx.restore();
}

// Level select = the world map. art/map.js paints the sea map / island trail; this adds the header, the buttons, the info line and the key hint.
const HEADER_CX = (BACK_RECT.x + BACK_RECT.w + DIFFICULTY_RECT.x) / 2;
export function levelInfoLines(state, n) {
  const cfg = levelConfig(n), w = WORLDS[cfg.world], p = state.progress;
  const marks = nodeMarks(p, n).filter((m) => m !== 'cleared').map((m) => MARK_TEXT[m]);
  let status;
  if (n > p.highestUnlocked) status = `Locked: clear level ${n - 1} first`;
  else if (n === p.highestUnlocked) status = 'Next to play';
  else status = 'Cleared';
  if (cfg.isBoss) status += ` · Boss: ${w.bossName}`;
  return { title: `Level ${n} · ${cfg.islandName}`, detail: [status, ...marks].join(' · ') };
}
function toastPill(ctx, toast) {
  const a = Math.min(1, toast.left / 0.5);
  ctx.save(); ctx.globalAlpha = a;
  ctx.font = `800 15px ${FONT}`;
  const tw = ctx.measureText ? num(ctx.measureText(toast.text)?.width, 200) : 200, w = Math.max(160, tw + 36);
  drawPanel(ctx, W / 2 - w / 2, 160, w, 34, { glow: false, radius: 9, alpha: 0.96 });
  text(ctx, toast.text, W / 2, 177, { size: 15, align: 'center', color: '#f2c14e', weight: '800', baseline: 'middle' });
  ctx.restore();
}
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
export function drawLevelSelect(ctx, state, t, opts = {}) {
  drawWorldMap(ctx, state, t, { backdrops: opts.backdrops, reduced: !!state.reducedMotion });
  const overview = state.mapView === 'overview';
  const p = state.progress, world = overview ? state.mapWorld : worldOf(state.cursor), zooming = !!state.zoom && !state.reducedMotion;
  // header
  drawPanelLite(ctx, HEADER_CX - 150, 16, 300, 48);
  if (overview) {
    text(ctx, 'Choose an island', HEADER_CX, 36, { size: 19, align: 'center', baseline: 'middle', weight: '800' });
    text(ctx, p.gameCleared ? 'All islands cleared' : `Reached level ${p.highestUnlocked} of ${TOTAL_LEVELS}`, HEADER_CX, 54, { size: 12, align: 'center', baseline: 'middle', color: COLORS.dim, weight: '500' });
  } else {
    text(ctx, WORLDS[world].name, HEADER_CX, 36, { size: 19, align: 'center', baseline: 'middle', weight: '800' });
    text(ctx, FLAVOUR[world], HEADER_CX, 54, { size: 12, align: 'center', baseline: 'middle', color: COLORS.dim, weight: '500' });
  }
  const dr = DIFFICULTY_RECT;
  drawButton(ctx, `Difficulty: ${difficultyOf(currentDifficulty(state)).name}`, dr.x, dr.y, dr.w, dr.h, !!state.diffFocus);
  if (view.touch) drawButton(ctx, 'Back', BACK_RECT.x, BACK_RECT.y, BACK_RECT.w, BACK_RECT.h, false);
  if (!overview && !zooming) { // info line for the level under the cursor
    const info = levelInfoLines(state, clampLevel(state.cursor));
    drawPanelLite(ctx, W / 2 - 230, 278, 460, 42);
    text(ctx, info.title, W / 2, 293, { size: 14, align: 'center', baseline: 'middle', weight: '800' });
    text(ctx, info.detail, W / 2, 310, { size: 11, align: 'center', baseline: 'middle', color: '#b6c6d8', weight: '500' });
  }
  const hint = view.touch ? (overview ? 'Tap an island to explore it' : 'Tap a level to play it')
    : (overview ? 'Left and right choose, Enter to open, Esc for the title, Tab for difficulty' : 'Left and right choose, Enter to play, Esc for the map, Tab for difficulty');
  text(ctx, hint, W / 2, 336, { size: 11, align: 'center', baseline: 'middle', color: '#c3d0de', weight: '500' });
  if (state.toast) toastPill(ctx, state.toast);
}
function clampLevel(n) { return Math.min(TOTAL_LEVELS, Math.max(1, Math.floor(num(n, 1)))); }
// A dark rounded plate behind text that sits on the map (keeps it readable on any backdrop).
function drawPanelLite(ctx, x, y, w, h) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 10); ctx.fillStyle = 'rgba(9,14,22,0.82)'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = steelGradient(ctx, y, y + h); ctx.stroke();
  ctx.restore();
}

export function drawWorldIntro(ctx, state, t) {
  const cfg = levelConfig(state.level);
  const w = WORLDS[cfg.world];
  const fade = Math.min(1, state.introTime / 0.4);
  ctx.save(); ctx.globalAlpha = fade;
  drawPanel(ctx, 100, 100, 440, 160);
  text(ctx, w.name, W / 2, 160, { size: 30, align: 'center', weight: '800' });
  text(ctx, cfg.islandName, W / 2, 195, { size: 20, align: 'center', color: COLORS.rim });
  text(ctx, `Level ${cfg.level} of ${TOTAL_LEVELS}${cfg.isBoss ? ' · Boss: ' + w.bossName : ''}`, W / 2, 225, { size: 13, align: 'center', color: COLORS.dim, weight: '500' });
  ctx.restore();
}

function overlayShade(ctx, a = 0.55) { ctx.save(); ctx.fillStyle = `rgba(5,8,13,${a})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }

export function drawResults(ctx, state) {
  overlayShade(ctx);
  drawPanel(ctx, 160, 60, 320, 250);
  text(ctx, 'Level clear!', W / 2, 105, { size: 26, align: 'center', weight: '800' });
  const cfg = levelConfig(state.level);
  text(ctx, `${cfg.islandName}${state.chestOpened || state.weaponChestOpened ? ' · Secret chest found' : ''}`, W / 2, 125, { size: 13, align: 'center', color: COLORS.dim, weight: '500' });
  text(ctx, `Difficulty: ${difficultyOf(state.session?.difficulty ?? currentDifficulty(state)).name}`, W / 2, 142, { size: 12, align: 'center', color: COLORS.dim, weight: '500' });
  drawMenu(ctx, menuItems(state), state.index, W / 2, 150);
  if (state.cacheOpened) text(ctx, 'Secret cache found', W / 2, 292, { size: 13, align: 'center', color: '#7fe0ff', weight: '700' });
}

export function drawGameOver(ctx, state) {
  overlayShade(ctx, 0.65);
  drawPanel(ctx, 160, 60, 320, 250);
  text(ctx, 'The bros are down', W / 2, 105, { size: 24, align: 'center', weight: '800' });
  text(ctx, 'Shake it off and try again.', W / 2, 130, { size: 13, align: 'center', color: COLORS.dim, weight: '500' });
  drawMenu(ctx, menuItems(state), state.index, W / 2, 150);
}

export function drawVictory(ctx, state, t) {
  overlayShade(ctx, 0.5);
  drawPanel(ctx, 100, 40, 440, 280);
  drawWordmark(ctx, W / 2, 95, 30);
  text(ctx, 'The Dark Overlord is beaten!', W / 2, 140, { size: 22, align: 'center', weight: '800' });
  text(ctx, 'All 50 islands are safe. Great teamwork, bros.', W / 2, 168, { size: 13, align: 'center', color: COLORS.dim, weight: '500' });
  drawMenu(ctx, menuItems(state), state.index, W / 2, 200);
}

export function drawPaused(ctx, state) {
  overlayShade(ctx, 0.6);
  drawPanel(ctx, 190, 12, 260, 280);
  text(ctx, 'Paused', W / 2, 44, { size: 24, align: 'center', weight: '800' });
  text(ctx, `Difficulty: ${difficultyOf(state.session?.difficulty ?? currentDifficulty(state)).name}`, W / 2, 64, { size: 12, align: 'center', color: COLORS.dim, weight: '500' });
  menuRects(state).forEach((r) => drawButton(ctx, r.label, r.x, r.y, r.w, r.h, r.index === state.index));
}

function drawPortrait(ctx, x, y, color, alive) {
  ctx.save();
  roundRect(ctx, x, y, 30, 30, 5);
  ctx.fillStyle = alive ? color : '#3a424c'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = steelGradient(ctx, y, y + 30); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(x + 15, y + 12, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(x + 8, y + 19, 14, 7);
  ctx.restore();
}

export function drawBar(ctx, x, y, w, h, frac, color) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 3); ctx.fillStyle = '#05080d'; ctx.fill();
  const f = Math.max(0, Math.min(1, frac));
  if (f > 0) { roundRect(ctx, x + 1, y + 1, Math.max(2, (w - 2) * f), h - 2, 2); ctx.fillStyle = color; ctx.fill(); }
  ctx.lineWidth = 1; ctx.strokeStyle = COLORS.steelLo; roundRect(ctx, x, y, w, h, 3); ctx.stroke();
  ctx.restore();
}

export function drawPowerIcon(ctx, id, left, x, y, max = POWERS[id]?.duration ?? 20) {
  const look = POWER_LOOK[id] ?? { c: '#ccc', g: '?' };
  const frac = Math.max(0, Math.min(1, left / max));
  ctx.save();
  ctx.fillStyle = '#0f1722'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = look.c; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
  ctx.restore();
  text(ctx, look.g, x, y + 0.5, { size: 10, align: 'center', baseline: 'middle', color: look.c, weight: '800' });
}

function drawPlayerHud(ctx, f, x, name, color, mirror, flash = 0, t = 0, powerMax) {
  const px = mirror ? x + 170 - 30 : x;
  drawPanel(ctx, x - 4, 4, 178, 56, { radius: 8, glow: false, alpha: 0.85 });
  drawPortrait(ctx, px, 10, color, f.alive);
  const bx = mirror ? x + 2 : x + 36;
  text(ctx, name + (f.alive ? '' : ' · down'), bx, 21, { size: 12, color: COLORS.text });
  drawBar(ctx, bx, 27, 128, 10, f.hp / f.maxHp, f.hp / f.maxHp > 0.3 ? '#4fcf6a' : '#e0503c');
  if (flash > 0) { // green flash when a health boost lands
    ctx.save(); ctx.globalAlpha = Math.min(1, flash);
    ctx.shadowColor = '#7dff95'; ctx.shadowBlur = 10;
    ctx.lineWidth = 2; ctx.strokeStyle = '#b6ffc4'; roundRect(ctx, bx, 27, 128, 10, 3); ctx.stroke();
    ctx.globalAlpha = Math.min(1, flash) * 0.45; ctx.fillStyle = '#b6ffc4'; roundRect(ctx, bx + 1, 28, 126, 8, 2); ctx.fill();
    ctx.restore();
  }
  let i = 0;
  for (const id of Object.keys(f.powers)) { drawPowerIcon(ctx, id, f.powers[id], bx + 10 + i * 24, 50, powerMax); i++; }
}

// Held weapon: icon and uses left under the health bar. At 20% or less of the uses the count blinks red.
export const LOW_USES_FRACTION = 0.2;
export function weaponIsLow(w) { return w.uses <= Math.ceil(WEAPONS[w.id].uses * LOW_USES_FRACTION); }

// The weapon strip under each health bar: FISTS then the 3 stock slots. The selected slot glows in the hero colour and its
// uses count sits under it (blinking red when low). Empty slots are dim outlines. On touch the slots are 44 px tap targets.
function drawFist(ctx, cx, cy, size, color) {
  const k = size / 20;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  roundRect(ctx, -7, -5, 14, 11, 3); ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(5,8,13,0.7)';
  for (const x of [-2.5, 0.5, 3.5]) { ctx.beginPath(); ctx.moveTo(x, -5); ctx.lineTo(x, -1); ctx.stroke(); }
  roundRect(ctx, -5, 6, 10, 3, 1.5); ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}
export function drawWeaponStrip(ctx, f, player, tint, state, t = 0) {
  const touch = !!view.touch, iconSize = touch ? 28 : 20;
  const fx = state?.stockFx?.[f.id];
  const stock = f.stock ?? (f.weapon ? [f.weapon] : []), selected = f.stock ? f.selected : f.weapon ? 0 : -1; // a plain {weapon} object still draws
  for (const r of stripRects(player, touch)) {
    const sel = r.slot === selected, w = r.slot >= 0 ? stock[r.slot] : null, empty = r.slot >= 0 && !w;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.save();
    roundRect(ctx, r.x, r.y, r.w, r.h, 5); ctx.fillStyle = sel ? 'rgba(15,23,34,0.92)' : 'rgba(5,8,13,0.7)'; ctx.fill();
    if (empty) ctx.globalAlpha = 0.45;
    ctx.lineWidth = sel ? 2.5 : 1; ctx.strokeStyle = sel ? tint : COLORS.steelLo;
    if (sel) { ctx.shadowColor = tint; ctx.shadowBlur = 6; }
    if (empty) ctx.setLineDash?.([3, 3]);
    roundRect(ctx, r.x, r.y, r.w, r.h, 5); ctx.stroke();
    ctx.restore();
    if (w && WEAPONS[w.id]) drawWeaponIcon(ctx, w.id, cx, cy, iconSize, t);
    else if (r.slot === -1) drawFist(ctx, cx, cy, iconSize, f.alive ? '#e8c9a0' : COLORS.dim);
    if (fx && fx.slot === r.slot) { // a short flash on the slot just chosen or filled
      ctx.save(); ctx.globalAlpha = Math.max(0, 0.55 * (1 - fx.age / 0.35)); roundRect(ctx, r.x, r.y, r.w, r.h, 5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
    }
    if (sel && w) {
      const low = weaponIsLow(w), on = !low || Math.floor(t * 4) % 2 === 0;
      const c = countRect(player, r.slot, touch);
      if (on) text(ctx, String(w.uses), c.x + c.w / 2, c.y + c.h / 2 + 1, { size: 11, align: 'center', baseline: 'middle', color: low ? '#ff6a5a' : COLORS.text, weight: '800' });
    }
  }
}

// What to press to swap, by input in use (the first time a hero has a weapon to put away).
export function swapHintText(id) {
  if (view.touch) return 'Tap a slot to swap weapons';
  if (view.pad) return 'X: swap weapon';
  return `${KEYMAPS[id]?.swap?.[0] === 'Semicolon' ? ';' : String(KEYMAPS[id]?.swap?.[0] ?? 'KeyH').replace('Key', '')}: swap weapon`;
}
function drawSwapHint(ctx, state) {
  const h = state?.stockHint;
  if (!h) return;
  const player = h.id === 'p2' ? 1 : 0, b = stripBounds(player, !!view.touch);
  const str = swapHintText(h.id);
  ctx.save(); ctx.font = `700 11px ${FONT}`;
  const w = ctx.measureText(str).width + 14, y = b.y + b.h + COUNT_H + 2;
  const x = player === 0 ? b.x : b.x + b.w - w;
  ctx.globalAlpha = Math.min(1, h.left / 0.5);
  roundRect(ctx, x, y, w, 18, 6); ctx.fillStyle = 'rgba(8,12,20,0.9)'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#f2c14e'; ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.globalAlpha = Math.min(1, h.left / 0.5);
  text(ctx, str, x + w / 2, y + 9.5, { size: 11, align: 'center', baseline: 'middle', color: '#fff3c4', weight: '700' });
  ctx.restore();
}

// "Press F to open" above a revealed, unopened chest (what to press follows the input in use).
export function chestHintText(session) {
  if (view.touch) return 'Tap Punch to open';
  if (view.pad) return 'Press A to open';
  return 'Press F to open';
}
// Keyboard names: only the heroes within reveal range of the chest count (P1 punch F, P2 punch K).
const inReach = (f, c) => Math.abs(f.x - c.x) <= CHEST_REACH_X && Math.abs(f.y - c.y) <= LANE_TOLERANCE;
export function chestHintFor(session, chest) {
  const near = session.fighters.filter((f) => f.alive && inReach(f, chest)).map((f) => f.id);
  if (!near.length) return 'Walk up to the chest'; // revealed but still too far to punch it open
  if (view.touch || view.pad) return chestHintText(session);
  const key = (id) => KEYMAPS[id].punch[0].replace('Key', '');
  if (session.fighters.length === 1) return `Press ${key('p1')} to open`;
  if (near.length >= 2) return `Press ${key('p1')} or ${key('p2')} to open`;
  return `Press ${key(near[0] ?? 'p1')} to open`;
}
export function chestHints(session) {
  const out = [];
  const cache = session.cache && session.cache.revealed ? [session.cache] : []; // nothing hints at the secret cache before it is found
  for (const c of [...(session.chests ?? (session.chest ? [session.chest] : [])), ...cache]) {
    if (c.opened || c.hidden) continue;
    if (!session.fighters.some((f) => f.alive && Math.abs(f.x - c.x) <= CHEST_REVEAL)) continue;
    let text = chestHintFor(session, c);
    if (c.kind === 'weapon' || c.kind === 'cache') {
      const takes = (f) => c.kind === 'cache' || canTakeWeapon(f, c.weaponId);
      const alive = session.fighters.filter((f) => f.alive);
      // a hero with the staff SELECTED cannot open it (accidental-open protection): swap to fists or another weapon first
      const holder = alive.some((f) => f.weapon?.id === 'staff' && inReach(f, c));
      if (holder) text = alive.some((f) => f.weapon?.id !== 'staff' && takes(f)) ? 'Keep your staff (partner can open) or swap' : 'Swap away from your staff to open';
    }
    out.push({ chest: c, text });
  }
  return out;
}
function drawChestHints(ctx, session, t) {
  for (const h of chestHints(session)) {
    const sx = h.chest.x - (session.scrollX || 0);
    if (sx < -10 || sx > W + 10) continue;
    const x = Math.min(W - 70, Math.max(70, sx)), y = h.chest.y - 62 + Math.sin(t * 5) * 3;
    ctx.save();
    ctx.font = `800 12px ${FONT}`;
    const w = Math.max(60, ctx.measureText(h.text).width + 18);
    roundRect(ctx, x - w / 2, y - 12, w, 22, 6); ctx.fillStyle = 'rgba(8,12,20,0.9)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#f2c14e'; ctx.stroke();
    ctx.restore();
    text(ctx, h.text, x, y + 0.5, { size: 12, align: 'center', baseline: 'middle', color: '#fff3c4', weight: '800' });
  }
}

// End-of-level chest wait: "Open the chest!" plus an arrow toward the nearest closed chest.
function drawChestHint(ctx, session, t) {
  const list = session.chests ?? (session.chest ? [session.chest] : []);
  const closed = list.filter((c) => !c.opened);
  if (!closed.length) return;
  const mid = (session.scrollX || 0) + W / 2;
  const c = closed.reduce((a, b) => (Math.abs(b.x - mid) < Math.abs(a.x - mid) ? b : a));
  const left = c.x < mid;
  const on = Math.floor(t * 2.5) % 2 === 0;
  drawPanel(ctx, 170, 70, 300, view.touch ? 36 : 54, { radius: 8, alpha: 0.88 });
  text(ctx, 'Open the chest!', W / 2, 94, { size: 18, align: 'center', weight: '800', color: '#f2c14e' });
  if (!view.touch) text(ctx, view.pad ? 'Press Y to finish' : 'Press Enter to finish', W / 2, 114, { size: 12, align: 'center', color: COLORS.dim, weight: '500' });
  if (on) text(ctx, left ? '←' : '→', left ? 24 : W - 24, 180, { size: 34, align: left ? 'left' : 'right', color: '#f2c14e', weight: '900' });
  const sx = c.x - (session.scrollX || 0);
  if (sx > 20 && sx < W - 20) text(ctx, '▼', sx, c.y - 52 + Math.sin(t * 6) * 4, { size: 20, align: 'center', color: '#f2c14e', weight: '900' });
}

export function drawFinishButton(ctx) {
  const r = FINISH_RECT;
  ctx.save(); ctx.globalAlpha = 0.85;
  drawButton(ctx, 'Finish level', r.x, r.y, r.w, r.h, false);
  ctx.restore();
}

export function drawHud(ctx, session, state, t = 0) {
  const [a, b] = session.fighters;
  const dif = difficultyOf(session.difficulty), pmax = dif.powerDuration;
  const flashOf = (f) => (state?.healFx ?? []).reduce((m, h) => (h.by === f.id && h.age < HEAL_FLASH_TIME ? Math.max(m, 1 - h.age / HEAL_FLASH_TIME) : m), 0);
  drawPlayerHud(ctx, a, 8, 'Player 1', COLORS.p1, false, flashOf(a), t, pmax);
  if (b) drawPlayerHud(ctx, b, W - 8 - 170, 'Player 2', COLORS.p2, true, flashOf(b), t, pmax);
  drawWeaponStrip(ctx, a, 0, COLORS.p1, state, t);
  if (b) drawWeaponStrip(ctx, b, 1, COLORS.p2, state, t);
  drawSwapHint(ctx, state);
  const cfg = session.cfg, w = WORLDS[cfg.world];
  drawPanel(ctx, 196, 4, 248, 40, { radius: 8, glow: false, alpha: 0.85 });
  text(ctx, w.name, W / 2, 20, { size: 13, align: 'center', weight: '800' });
  text(ctx, `Level ${cfg.level} of ${TOTAL_LEVELS} · ${cfg.islandName}`, W / 2, 37, { size: 11, align: 'center', color: COLORS.dim, weight: '500' });

  // small difficulty label under the level banner
  ctx.save(); ctx.font = `600 11px ${FONT}`;
  const lw = ctx.measureText(`Difficulty: ${dif.name}`).width + 14;
  roundRect(ctx, W / 2 - lw / 2, 48, lw, 16, 8); ctx.fillStyle = 'rgba(5,8,13,0.7)'; ctx.fill();
  ctx.restore();
  text(ctx, `Difficulty: ${dif.name}`, W / 2, 56.5, { size: 11, align: 'center', baseline: 'middle', color: COLORS.text, weight: '600' });

  const boss = session.enemies.find((e) => e.kind === 'boss' && e.alive);
  if (boss) {
    drawBar(ctx, 120, 344, 400, 12, boss.hp / boss.maxHp, '#d9333f');
    text(ctx, boss.name ?? w.bossName, W / 2, 350.5, { size: 11, align: 'center', baseline: 'middle', color: '#fff', weight: '800' });
  }
  if (session.phase === 'scroll' && Math.floor(t * 2.5) % 2 === 0) {
    text(ctx, 'Go →', W - 24, 180, { size: 26, align: 'right', color: '#f2c14e', weight: '900' });
  }
  if (session.waitingForChest) drawChestHint(ctx, session, t);
  drawChestHints(ctx, session, t);
  if (state?.toast) {
    const a2 = Math.min(1, state.toast.left / 0.5);
    ctx.save(); ctx.globalAlpha = a2;
    drawPanel(ctx, 170, 150, 300, 40, { radius: 8 });
    text(ctx, state.toast.text, W / 2, 176, { size: 17, align: 'center', color: '#f2c14e', weight: '800' });
    ctx.restore();
  }
}

// ---- touch overlay (drawn over the finished frame, only in touch mode) ----
function touchCircle(ctx, c, label, tint, pressed) {
  ctx.save();
  ctx.globalAlpha = pressed ? 0.95 : 0.55;
  const g = ctx.createLinearGradient(0, c.y - c.r, 0, c.y + c.r);
  g.addColorStop(0, pressed ? tint : COLORS.steelHi); g.addColorStop(1, pressed ? COLORS.slateLo : COLORS.steelLo);
  ctx.beginPath(); ctx.arc(c.x, c.y, pressed ? c.r - 2 : c.r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15,23,34,0.55)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = g; ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = tint; ctx.beginPath(); ctx.arc(c.x, c.y, c.r - 5, 0, Math.PI * 2); ctx.stroke();
  if (pressed) { ctx.fillStyle = tint; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(c.x, c.y, c.r - 6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  text(ctx, label, c.x, c.y + 0.5, { size: 12, align: 'center', baseline: 'middle', color: '#fff', weight: '800' });
}

export function drawTouchControls(ctx, layout) {
  layout.players.forEach((p, i) => {
    const tint = layout.players.length === 1 || i === 0 ? COLORS.p1 : COLORS.p2;
    const s = p.stick;
    ctx.save(); ctx.globalAlpha = s.active ? 0.6 : 0.4;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(15,23,34,0.55)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = steelGradient(ctx, s.y - s.r, s.y + s.r); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = tint; ctx.beginPath(); ctx.arc(s.x, s.y, s.r - 5, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = s.active ? 0.9 : 0.6;
    ctx.beginPath(); ctx.arc(s.knob.x, s.knob.y, 18, 0, Math.PI * 2);
    const g = ctx.createLinearGradient(0, s.knob.y - 18, 0, s.knob.y + 18); g.addColorStop(0, COLORS.steelHi); g.addColorStop(1, COLORS.steelLo);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = tint; ctx.stroke();
    ctx.restore();
    touchCircle(ctx, p.punch, 'Punch', tint, p.punch.held);
    touchCircle(ctx, p.kick, 'Kick', tint, p.kick.held);
  });
  const r = layout.pause;
  ctx.save(); ctx.globalAlpha = 0.6;
  roundRect(ctx, r.x, r.y, r.w, r.h, 6); ctx.fillStyle = 'rgba(15,23,34,0.7)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = COLORS.rim; ctx.stroke();
  ctx.fillStyle = COLORS.text; ctx.fillRect(r.x + r.w / 2 - 7, r.y + 11, 5, r.h - 22); ctx.fillRect(r.x + r.w / 2 + 2, r.y + 11, 5, r.h - 22);
  ctx.restore();
}
