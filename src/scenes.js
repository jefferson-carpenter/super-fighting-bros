// Scene state machine. Pure logic: no window/document.
// Scenes: title, difficulty, levelSelect, worldIntro, play, results, victory, gameOver, paused, howToPlay.
import { TOTAL_LEVELS } from './levels.js';
import { loadProgress, saveProgress, completeLevel, markChest, markWeaponChest, markCache, markGameCleared, hasCache, canStart, setWeapons, setDifficulty } from './save.js';
import { DIFFICULTY_IDS, DIFFICULTIES, sanitizeDifficulty, nextDifficulty } from './difficulty.js';
import { createSession as realCreateSession } from './session.js';
import { POWERS } from './powers.js';
import { createPowerCelebration, stepPowerCelebration } from './art/powerup.js';
import { WEAPON_FX_TIME } from './art/weapons.js';
import { TIPS_COUNT } from './tips.js';
import { loadoutOf } from './weapons.js';
import { worldOf, firstLevelOf, lastLevelOf, worldUnlocked, stepWorld, entryLevel, MAP_TOAST_LOCKED } from './mapgeom.js';

export const INTRO_TIME = 2.5;
export const TOAST_TIME = 3;
export const FX_TIME = 0.25;
export const HEAL_FX_TIME = 0.9;       // floating +N / heart ring lifetime (render-side, like the hit sparks)
export const ZOOM_TIME = 0.3;           // the map zoom between the sea map and an island (skipped with reduced motion)
export const CONFIRM_LOCKOUT = 0.4;
export const STOCK_FLASH_TIME = 0.35;   // HUD slot flash after a swap or a grant
export const STOCK_HINT_TIME = 4;       // the first-time 'swap weapon' key hint
export const CACHE_FX_TIME = 1.4;       // the reveal glow
export const HITSTOP_TIME = 0.45;        // gameplay freezes this long when a power is granted
const LOCKED_SCENES = new Set(['results', 'gameOver', 'victory']);

export const currentDifficulty = (state) => sanitizeDifficulty(state.progress?.difficulty);
function chooseDifficulty(state, id) {
  if (currentDifficulty(state) === id) return; // unchanged: nothing to save
  state.progress = setDifficulty(state.progress, id); // the view now shows that difficulty's own run
  saveProgress(state.progress, state.storage);
  retargetMap(state);
}
// After a difficulty switch the map shows another run: the cursor goes to that run's highest unlocked level and the view to its island.
function retargetMap(state) {
  state.cursor = clamp(state.progress.highestUnlocked, 1, TOTAL_LEVELS);
  state.mapWorld = worldOf(state.cursor);
  state.zoom = null;
}

export function createGameState({ storage, createSession = realCreateSession } = {}) {
  return {
    scene: 'title', players: 1, level: 1, cursor: 1, index: 0, frontierAtStart: null, diffFocus: false,
    mapView: 'island', mapWorld: 0, zoom: null, // level select: 'overview' (sea map) or 'island' (one world's trail); zoom {dir, world, t} while animating
    progress: loadProgress(storage), storage, createSession,
    session: null, introTime: 0, lockout: 0, toast: null, fx: [], healFx: [], wonPending: false, chestOpened: false, weaponChestOpened: false, cacheOpened: false, cacheFx: [], resumeScene: null,
    celebration: null, reducedMotion: false, weaponFx: [],
    stockFx: {}, stockHint: null, stockHintShown: false, // HUD: per-hero slot flash {p1: {age, slot}}; the key hint shown once per page session
    tipsPage: 0, tipsOrigin: 'title', // How to play: current page, and the scene it returns to ('title' or 'paused')
  };
}

export function menuItems(state) {
  switch (state.scene) {
    case 'title': return ['1 Player', '2 Players', 'How to play'];
    case 'difficulty': return [...DIFFICULTY_IDS.map((id) => DIFFICULTIES[id].name), 'Back'];
    case 'results': return state.level < TOTAL_LEVELS ? ['Next level', 'Replay', 'Level select'] : ['Replay', 'Level select'];
    case 'gameOver': return ['Retry', 'Level select', 'Title'];
    case 'victory': return ['Level select', 'Title'];
    case 'paused': return ['Resume', 'How to play', 'Level select', 'Title'];
    default: return [];
  }
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function go(state, scene) {
  state.scene = scene; state.index = 0;
  state.lockout = LOCKED_SCENES.has(scene) ? CONFIRM_LOCKOUT : 0;
  if (scene !== 'play' && scene !== 'paused') state.celebration = null;
  return state;
}

function startLevel(state, level) {
  state.level = level; state.frontierAtStart = state.progress.highestUnlocked; // was this the frontier level when it started?
  state.session = null; state.toast = null; state.fx = []; state.healFx = []; state.weaponFx = []; state.stockFx = {}; state.stockHint = null; state.wonPending = false; state.chestOpened = false; state.weaponChestOpened = false; state.cacheOpened = false; state.cacheFx = [];
  state.introTime = 0;
  return go(state, 'worldIntro');
}

function beginPlay(state) {
  state.session = state.createSession({
    level: state.level, players: state.players,
    chestFound: state.progress.chestsFound.includes(state.level),
    weaponChestFound: (state.progress.weaponChestsFound ?? []).includes(state.level),
    cacheFound: hasCache(state.progress, state.level), // found and won earlier: starts revealed and open, gives nothing
    difficulty: currentDifficulty(state),
    weapons: state.progress.weapons, // what the heroes carried out of the last won level (a loss never changes it)
  });
  return go(state, 'play');
}

// Leaving play (Pause -> Level select / Title) during the win celebration hold must still save the win.
function savePendingWin(state) {
  if (state.wonPending && state.session) { state.wonPending = false; saveWin(state, state.session); }
  state.wonPending = false;
}

// The world the level select is showing: in the island view it follows the cursor, in the overview it is mapWorld.
export const activeWorld = (state) => (state.mapView === 'island' ? worldOf(state.cursor) : state.mapWorld);

// fromPlay: coming back from a level (results, game over, pause). The cleared frontier level moves the cursor on to the
// next one; replaying an older level keeps it there.
function openLevelSelect(state, fromPlay = false) {
  savePendingWin(state);
  state.session = null;
  const highest = state.progress.highestUnlocked;
  let c = state.cursor || highest;
  const wasFrontier = Number.isFinite(state.frontierAtStart) ? state.level >= state.frontierAtStart : state.level >= highest - 1;
  if (fromPlay && wasFrontier) c = highest;
  else if (fromPlay) c = state.level;
  state.cursor = clamp(c, 1, highest);
  state.mapView = 'island'; state.mapWorld = worldOf(state.cursor); state.zoom = null; state.toast = null;
  state.diffFocus = false;
  return go(state, 'levelSelect');
}

function startZoom(state, dir, world) {
  state.zoom = state.reducedMotion ? null : { dir, world, t: 0 };
}
// Open an island from the sea map (keys or a tap). A locked island only says so.
export function openIsland(state, world) {
  if (!worldUnlocked(state.progress, world)) { state.toast = { text: MAP_TOAST_LOCKED, left: TOAST_TIME }; return state; }
  state.cursor = entryLevel(state.progress, world, state.cursor);
  state.mapView = 'island'; state.mapWorld = world; state.diffFocus = false;
  startZoom(state, 'in', world);
  return state;
}
function closeIsland(state) {
  const world = worldOf(state.cursor);
  state.mapView = 'overview'; state.mapWorld = world; state.diffFocus = false;
  startZoom(state, 'out', world);
  return state;
}

// Level select input: sea map (overview) or one island's trail.
function handleLevelSelect(state, action) {
  const cycle = (step) => chooseDifficulty(state, nextDifficulty(currentDifficulty(state), step));
  const overview = state.mapView === 'overview';
  const goBack = () => { state.diffFocus = false; if (overview) backToTitle(state); else closeIsland(state); };
  if (action === 'difficulty') { cycle(1); return state; } // Tab, the pad's select button, a tap on the button
  if (state.diffFocus) { // keyboard / pad focus is on the Difficulty button (up from the first node, or up on the sea map)
    if (action === 'down') state.diffFocus = false;
    else if (action === 'confirm' || action === 'right') cycle(1);
    else if (action === 'back') goBack();
    return state;
  }
  if (overview) {
    if (action === 'left') state.mapWorld = stepWorld(state.progress, state.mapWorld, -1);
    else if (action === 'right') state.mapWorld = stepWorld(state.progress, state.mapWorld, 1);
    else if (action === 'up') state.diffFocus = true;
    else if (action === 'confirm') openIsland(state, state.mapWorld);
    else if (action === 'back') goBack();
    return state;
  }
  const c = state.cursor, w = worldOf(c);
  if (action === 'left') state.cursor = Math.max(firstLevelOf(w), c - 1);
  else if (action === 'right' || action === 'down') state.cursor = Math.min(lastLevelOf(w), c + 1);
  else if (action === 'up') { if (c === firstLevelOf(w)) state.diffFocus = true; else state.cursor = c - 1; }
  else if (action === 'back') goBack();
  else if (action === 'confirm' && canStart(state.progress, c)) startLevel(state, c);
  return state;
}

// Title -> difficulty picker -> level select. The highlight starts on the last choice.
function openDifficulty(state) {
  go(state, 'difficulty');
  state.index = DIFFICULTY_IDS.indexOf(currentDifficulty(state));
  return state;
}
function backToTitle(state) {
  go(state, 'title');
  state.index = state.players === 2 ? 1 : 0;
  return state;
}

// How to play. Opened from the title or the pause menu; it never touches the session, so a paused game stays frozen
// and resumable. It does not go through go(): the pause menu's power celebration must survive the round trip.
function openTips(state, origin) {
  state.tipsOrigin = origin; state.tipsPage = 0;
  state.scene = 'howToPlay'; state.index = 0; state.lockout = CONFIRM_LOCKOUT;
  return state;
}
function closeTips(state) {
  const origin = state.tipsOrigin;
  go(state, origin === 'paused' && state.session ? 'paused' : 'title');
  state.index = Math.max(0, menuItems(state).indexOf('How to play'));
  return state;
}
export function setTipsPage(state, n) {
  if (state.scene === 'howToPlay' && Number.isInteger(n)) state.tipsPage = clamp(n, 0, TIPS_COUNT - 1);
  return state;
}
function handleTips(state, action) {
  const last = TIPS_COUNT - 1;
  if (action === 'left') state.tipsPage = clamp(state.tipsPage - 1, 0, last);
  else if (action === 'right') state.tipsPage = clamp(state.tipsPage + 1, 0, last);
  else if (action === 'back' || action === 'confirm') {
    if (state.lockout > 0) return state; // a key still held from the button that opened this must not skip a page or leave
    if (action === 'confirm' && state.tipsPage < last) state.tipsPage += 1;
    else closeTips(state);
  }
  return state;
}

function activate(state, label) {
  switch (label) {
    case '1 Player': state.players = 1; state.cursor = state.progress.highestUnlocked; return openDifficulty(state);
    case '2 Players': state.players = 2; state.cursor = state.progress.highestUnlocked; return openDifficulty(state);
    case 'Easy': case 'Normal': case 'Hard': chooseDifficulty(state, label.toLowerCase()); state.cursor = state.progress.highestUnlocked; return openLevelSelect(state);
    case 'How to play': return openTips(state, state.scene === 'paused' ? 'paused' : 'title');
    case 'Back': return backToTitle(state);
    case 'Next level': return startLevel(state, state.level + 1);
    case 'Replay': case 'Retry': return startLevel(state, state.level);
    case 'Level select': return openLevelSelect(state, true);
    case 'Title': savePendingWin(state); state.session = null; return go(state, 'title');
    case 'Resume': return go(state, 'play');
    default: return state;
  }
}

// actions: up, down, left, right, confirm, back, pause, hidden
export function handle(state, action) {
  const { scene } = state;
  if (action === 'hidden') { if (scene === 'play') go(state, 'paused'); return state; }
  if (action === 'pause') {
    if (scene === 'play') go(state, 'paused');
    else if (scene === 'paused') go(state, 'play');
    return state;
  }
  if (scene === 'howToPlay') return handleTips(state, action);
  if (scene === 'play') {
    if (action === 'back') go(state, 'paused');
    // Only an explicit 'finish' (Enter/Space, gamepad Y, the touch button) skips the chest wait. 'confirm' must not:
    // it is also the gamepad punch button and, on keys, F.
    else if (action === 'finish' && state.session?.waitingForChest && !inHitStop(state)) state.session.finishLevel();
    return state;
  }
  if (scene === 'worldIntro') {
    if (action === 'confirm') beginPlay(state);
    else if (action === 'back' && state.introTime >= CONFIRM_LOCKOUT) openLevelSelect(state, true); // a mashed key from the last scene must not skip it
    return state;
  }
  if (scene === 'levelSelect') return handleLevelSelect(state, action);
  const items = menuItems(state);
  if (!items.length) return state;
  if (action === 'up') state.index = (state.index + items.length - 1) % items.length;
  else if (action === 'down') state.index = (state.index + 1) % items.length;
  else if (action === 'confirm') { if (state.lockout > 0) return state; return activate(state, items[state.index]); }
  else if (action === 'back') {
    if (state.lockout > 0) return state; // results / game over / victory: same 0.4 s lockout as confirm
    if (scene === 'paused') go(state, 'play');
    else if (scene === 'difficulty') backToTitle(state);
    else if (scene === 'gameOver' || scene === 'results' || scene === 'victory') openLevelSelect(state, true);
  }
  return state;
}

// True while gameplay is frozen for the power-up hit-stop.
export function inHitStop(state) {
  const c = state.celebration;
  return !!c && c.age < HITSTOP_TIME;
}

function startCelebration(state, session, powerId, chest = session.chest) {
  const c = createPowerCelebration({
    powerId, playerId: null,
    x: chest && Number.isFinite(chest.x) ? chest.x - (session.scrollX || 0) : null,
    y: chest && Number.isFinite(chest.y) ? chest.y : null,
  });
  state.celebration = c;
}

function onWon(state, session) {
  saveWin(state, session);
  go(state, state.level >= TOTAL_LEVELS ? 'victory' : 'results');
}
function saveWin(state, session) {
  let p = completeLevel(state.progress, state.level);
  if (state.chestOpened) p = markChest(p, state.level);
  if (state.weaponChestOpened) p = markWeaponChest(p, state.level); // won: that chest stays opened, no refill
  if (state.cacheOpened) p = markCache(p, state.level); // the secret cache: same rule, a win only
  if (state.level >= TOTAL_LEVELS) p = markGameCleared(p); // the last level cannot otherwise show as beaten
  // the weapons the heroes finish with carry over (solo: p1 only)
  p = setWeapons(p, Object.fromEntries((session.fighters ?? []).map((f) => [f.id, loadoutOf(f)])), { solo: (session.fighters?.length ?? 2) === 1 });
  state.progress = p;
  saveProgress(p, state.storage);
}

export function tick(state, dt, intents) {
  if (!(dt >= 0)) dt = 0; // NaN guard
  if (state.scene === 'paused') return state; // pause freezes the toast, banner and sparks too
  if (state.lockout > 0) { state.lockout -= dt; if (state.lockout < 1e-9) state.lockout = 0; } // snap: 0.4 - 4 x 0.1 leaves 2.7e-17, which would keep confirm and back locked
  if (state.scene === 'howToPlay') return state; // from the pause menu the game stays frozen; from the title there is nothing to age
  if (state.zoom) { state.zoom.t += dt; if (state.zoom.t >= ZOOM_TIME || state.reducedMotion) state.zoom = null; }
  if (state.toast) { state.toast.left -= dt; if (state.toast.left <= 0) state.toast = null; }
  for (const f of state.fx) f.age += dt;
  state.fx = state.fx.filter((f) => f.age < FX_TIME);
  for (const f of state.weaponFx) f.age += dt;
  state.weaponFx = state.weaponFx.filter((f) => f.age < f.duration);
  for (const f of state.cacheFx ?? []) f.age += dt;
  state.cacheFx = (state.cacheFx ?? []).filter((f) => f.age < CACHE_FX_TIME);
  for (const id of Object.keys(state.stockFx ?? {})) { state.stockFx[id].age += dt; if (state.stockFx[id].age >= STOCK_FLASH_TIME) delete state.stockFx[id]; }
  if (state.stockHint) { state.stockHint.left -= dt; if (state.stockHint.left <= 0) state.stockHint = null; }
  for (const f of state.healFx) f.age += dt;
  state.healFx = state.healFx.filter((f) => f.age < HEAL_FX_TIME);

  if (state.scene === 'worldIntro') {
    state.introTime += dt;
    if (state.introTime >= INTRO_TIME) beginPlay(state);
    return state;
  }
  if (state.scene !== 'play' || !state.session) return state;

  const s = state.session;
  if (state.celebration) {
    stepPowerCelebration(state.celebration, dt);
    if (state.celebration.done) state.celebration = null;
  }
  if (!inHitStop(state)) s.update(dt, intents);
  let won = false, lost = false;
  for (const e of s.drainEvents()) {
    if (e.type === 'hit') state.fx.push({ x: e.x, y: e.y, age: 0, target: e.target });
    else if (e.type === 'pickupCollected') state.healFx.push({ x: e.x, y: e.y, amount: e.amount, by: e.by, age: 0 });
    else if (e.type === 'chestOpened') {
      state.chestOpened = true;
      const name = `${String(e.powerId).charAt(0).toUpperCase()}${String(e.powerId).slice(1)} power`; // same wording as the celebration
      state.toast = { text: `Secret chest! ${name}`, left: TOAST_TIME };
      startCelebration(state, s, e.powerId, (s.chests ?? []).find((c) => c.kind === e.kind) ?? s.chest);
    } else if (e.type === 'weaponChestOpened') {
      state.weaponChestOpened = true;
      // a smaller flourish than the power celebration: no hit-stop, gameplay keeps running
      state.weaponFx.push({ weaponId: e.weaponId, by: e.by, x: e.x, y: e.y, age: 0, duration: WEAPON_FX_TIME[e.weaponId] ?? WEAPON_FX_TIME.default });
    } else if (e.type === 'cacheFound') {
      // a soft discovery: a glow (one quiet glow when motion is reduced), a toast, no hit-stop
      state.cacheFx.push({ x: e.x, y: e.y, age: 0 });
      state.toast = { text: 'Secret cache found!', left: TOAST_TIME };
    } else if (e.type === 'cacheOpened') {
      state.cacheOpened = true;
      // the weapon flourish for each hero's grant, the second banner stacked under the first and 0.3 s later
      (e.grants ?? []).forEach((g, i) => state.weaponFx.push({ weaponId: g.weaponId, by: g.id, x: e.x, y: e.y, age: -0.3 * i, slot: i, duration: WEAPON_FX_TIME[g.weaponId] ?? WEAPON_FX_TIME.default }));
    } else if (e.type === 'weaponSwap' || e.type === 'weaponEquipped') {
      state.stockFx[e.id] = { age: 0, slot: e.slot ?? -1 }; // a small slot flash, no banner
    } else if (e.type === 'won') won = true;
    else if (e.type === 'lost') lost = true;
  }
  // first time a hero has two or more options (fists + a weapon): show the swap key once per page session
  if (!state.stockHintShown && !state.celebration) {
    const f = s.fighters.find((g) => g.alive && g.stock.length >= 1);
    if (f) { state.stockHintShown = true; state.stockHint = { id: f.id, left: STOCK_HINT_TIME }; }
  }
  // The power celebration (2.6 s) is never cut short: a win that arrives while it is playing (or on the same
  // frame the chest opens) is held until it has finished. Paused/hit-stop semantics are unchanged (tick only runs in play).
  if (won) state.wonPending = true;
  if (state.wonPending && !state.celebration) { state.wonPending = false; onWon(state, s); }
  else if (state.wonPending) { /* hold */ }
  else if (lost || s.status === 'lost') go(state, 'gameOver');
  return state;
}
