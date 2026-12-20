// Orchestrates drawing. Art is swappable through artHooks (Tasks 6b/6c replace entries).
import { WORLDS } from './worlds.js';
import { ENEMY_TYPES } from './enemies.js';
import { STAGE } from './combat.js';
import { levelConfig } from './levels.js';
import * as ui from './ui.js';
import { drawPowerCelebration, drawPowerAura, screenShakeOffset } from './art/powerup.js';
import * as characters from './art/characters.js';
import { drawPickup, drawHealNumber, drawHealRing } from './art/pickups.js';
import { drawWeaponChest, drawHeldWeapon, drawProjectile, drawWeaponBurst, drawWeaponPickupBanner, drawCache, drawCacheReveal } from './art/weapons.js';
import { drawBackground as drawWorldBackground, drawTitleBackdrop, drawWorldIntroBackdrop } from './art/worlds.js';

const W = 640, H = 360;
const ENEMY_COLORS = { 'Shadow Pirate': '#2b2540', 'Lava Golem': '#c2492a', 'Ice Wolf': '#bcd8ea', 'Vine Ninja': '#2f7a3a', Drone: '#8a93a8' };

// Painted backdrops (set once loaded; null means the code-art fallback is used).
let backdrops = null;
export function setBackdrops(b) { backdrops = b || null; }
export function getBackdrops() { return backdrops; }

function worldBackground(ctx, info) {
  const cfg = info.cfg;
  drawWorldBackground(ctx, {
    world: cfg.world, level: cfg.level, levelInWorld: cfg.levelInWorld ?? ((cfg.level - 1) % 10) + 1,
    scrollX: info.scrollX, t: info.t, backdrops: info.backdrops ?? backdrops,
  });
}

export const artHooks = {
  drawBackground: worldBackground,
  drawFighter: characters.drawFighter,
  drawEnemy: characters.drawEnemy,
  drawChest: characters.drawChest,
  drawPickup,
  drawWeaponChest, drawHeldWeapon, drawProjectile, drawCache,
};

export const DEATH_TIME = 0.5;
export const SPARK_TIME = 0.25;

// Render-side state for dying enemies. The session drops dead enemies at once, so the previous
// frame's list is diffed against the current one and the vanished ones are kept for DEATH_TIME.
const fxState = { session: null, prev: [], dying: [] };
export function resetRenderState() { fxState.session = null; fxState.prev = []; fxState.dying = []; }
export function dyingCount() { return fxState.dying.length; }

function updateDying(session, t) {
  if (fxState.session !== session) { resetRenderState(); fxState.session = session; }
  const clock = Number.isFinite(session.time) ? session.time : t;
  const live = new Set(session.enemies);
  const dyingIds = new Set(fxState.dying.map((d) => d.src));
  for (const e of fxState.prev) {
    if (!live.has(e) && !dyingIds.has(e)) fxState.dying.push({ src: e, at: clock, copy: { ...e } });
  }
  fxState.dying = fxState.dying.filter((d) => clock - d.at < DEATH_TIME && clock >= d.at);
  fxState.prev = [...session.enemies];
  return fxState.dying.map((d) => ({ ...d.copy, alive: false, state: 'dead', blocking: false, deathTime: Math.max(0, clock - d.at) }));
}

// Hit events carry the target's feet; lift the spark to mid-body (bigger for scaled enemies/bosses).
function drawSparks(ctx, fx, enemies = []) {
  for (const s of fx) {
    if (!(s.age >= 0 && s.age <= SPARK_TIME)) continue;
    let lift = 34;
    if (s.target === 'enemy') {
      let best = null, bd = 60;
      for (const e of enemies) { const d = Math.abs(e.x - s.x) + Math.abs(e.y - s.y); if (d < bd) { bd = d; best = e; } }
      const def = best && ENEMY_TYPES[best.type];
      if (def) lift = Math.max(20, def.height * (best.scale ?? 1) * 0.5);
    }
    characters.drawHitSpark(ctx, s.x, s.y - lift, s.age);
  }
}

// The painted fighter also draws its own small power visuals; the shared aura from art/powerup.js
// replaces them (so they are not drawn twice): hand the fighter art a copy with no powers.
function drawFighterWithAura(ctx, f, t, opts) {
  const has = f.powers && Object.keys(f.powers).length > 0;
  artHooks.drawFighter(ctx, has ? { ...f, powers: {} } : f, t);
  if (f.weapon) artHooks.drawHeldWeapon(ctx, f, t);
  if (has) drawPowerAura(ctx, f, t, opts);
}

export function drawSession(ctx, session, t, fx = [], opts, healFx = [], weaponFx = [], cacheFx = []) {
  const cfg = session.cfg;
  const world = WORLDS[cfg.world];
  artHooks.drawBackground(ctx, { scrollX: session.scrollX, world, cfg, palette: world.palette, t, width: W, height: H, backdrops, reduced: !!opts?.reduced });
  ctx.save();
  ctx.translate(-Math.round(session.scrollX), 0);
  for (const c of session.chests ?? (session.chest ? [session.chest] : [])) (c.kind === 'weapon' ? artHooks.drawWeaponChest : artHooks.drawChest)(ctx, c, t);
  if (session.cache) artHooks.drawCache(ctx, session.cache, t);
  const things = [
    ...session.fighters.map((f) => ({ y: f.y, draw: () => drawFighterWithAura(ctx, f, t, opts) })),
    ...session.enemies.map((e) => ({ y: e.y, draw: () => artHooks.drawEnemy(ctx, e, t) })),
    ...(session.projectiles ?? []).map((p) => ({ y: p.y, draw: () => artHooks.drawProjectile(ctx, p, t) })),
    ...(session.pickups ?? []).map((p) => ({ y: p.y, draw: () => artHooks.drawPickup(ctx, p, t) })),
    ...updateDying(session, t).map((e) => ({ y: e.y, draw: () => artHooks.drawEnemy(ctx, e, t) })),
  ].sort((a, b) => a.y - b.y);
  for (const th of things) th.draw();
  drawSparks(ctx, fx, session.enemies);
  for (const w of weaponFx) drawWeaponBurst(ctx, w, opts);
  for (const c of cacheFx) drawCacheReveal(ctx, c, opts);
  for (const h of healFx) { drawHealRing(ctx, h.x, h.y, h.age); drawHealNumber(ctx, h.x, h.y, h.amount, h.age); }
  ctx.restore();
}

function drawMenuBackdrop(ctx, state, t) {
  const s = state.scene;
  if (s === 'title' || s === 'difficulty' || s === 'howToPlay') { drawTitleBackdrop(ctx, t, backdrops); return; }
  if (s === 'worldIntro') { drawWorldIntroBackdrop(ctx, levelConfig(state.level).world, state.introTime ?? t, backdrops); return; }
  const level = s === 'results' ? state.level : Math.min(50, Math.max(1, state.cursor || 1));
  const cfg = levelConfig(level);
  const world = WORLDS[cfg.world];
  artHooks.drawBackground(ctx, { scrollX: (t * 20) % 600, world, cfg: { ...cfg, level: cfg.world * 10 + 1, levelInWorld: 1 }, palette: world.palette, t, width: W, height: H, backdrops });
  ctx.save(); ctx.fillStyle = 'rgba(5,8,13,0.5)'; ctx.fillRect(0, 0, W, H); ctx.restore(); // keep menu text readable
}

export function drawFrame(ctx, state, t) {
  ctx.clearRect(0, 0, W, H);
  const s = state.scene;
  const tipsOverGame = s === 'howToPlay' && state.tipsOrigin === 'paused';
  if ((s === 'play' || s === 'paused' || s === 'results' || s === 'gameOver' || s === 'victory' || tipsOverGame) && state.session) {
    const c = state.celebration;
    const opts = { reduced: !!state.reducedMotion };
    const sh = c ? screenShakeOffset(c, opts) : { x: 0, y: 0 };
    ctx.save(); ctx.translate(sh.x, sh.y);
    drawSession(ctx, state.session, t, state.fx, opts, state.healFx, state.weaponFx, state.cacheFx);
    ctx.restore();
    ui.drawHud(ctx, state.session, state, t);
    if (c) drawPowerCelebration(ctx, c, opts);
    for (const w of state.weaponFx ?? []) drawWeaponPickupBanner(ctx, w.weaponId, w.age, { ...opts, dy: 52 * (w.slot ?? 0) });
    if (s === 'paused') ui.drawPaused(ctx, state);
    else if (s === 'howToPlay') ui.drawHowToPlay(ctx, state, t);
    else if (s === 'results') ui.drawResults(ctx, state);
    else if (s === 'gameOver') ui.drawGameOver(ctx, state);
    else if (s === 'victory') ui.drawVictory(ctx, state, t);
    return;
  }
  if (s !== 'levelSelect') drawMenuBackdrop(ctx, state, t); // level select paints its own map
  if (s === 'title') ui.drawTitle(ctx, state, t);
  else if (s === 'levelSelect') ui.drawLevelSelect(ctx, state, t, { backdrops });
  else if (s === 'difficulty') ui.drawDifficultyPicker(ctx, state, t);
  else if (s === 'howToPlay') ui.drawHowToPlay(ctx, state, t);
  else if (s === 'worldIntro') ui.drawWorldIntro(ctx, state, t);
}
