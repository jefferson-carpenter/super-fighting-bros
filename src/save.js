import { TOTAL_LEVELS, SECRET_CACHE_LEVELS } from './levels.js';
import { sanitizeLoadout } from './weapons.js';
import { sanitizeDifficulty, DEFAULT_DIFFICULTY, DIFFICULTY_IDS } from './difficulty.js';

const KEY = 'sfb-progress-v1';
const defaultStorage = () => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined; // blocked storage throws SecurityError on access
  }
};
const validLevel = (n) => Number.isInteger(n) && n >= 1 && n <= TOTAL_LEVELS;
const noWeapons = () => ({ p1: sanitizeLoadout(null), p2: sanitizeLoadout(null) });
// One difficulty's run: what a save used to hold in total. Each difficulty keeps its own (Easy, Normal and Hard never share unlocks, chests, caches, weapons or the cleared flag).
const freshRun = () => ({ highestUnlocked: 1, chestsFound: [], weaponChestsFound: [], cachesFound: [], weapons: noWeapons(), gameCleared: false });
// In memory the progress is a flat VIEW of the active difficulty (so every helper and reader sees the active run's fields at the top level)
// plus `stash`: the runs of the other difficulties, kept untouched until the player switches back. saveProgress writes all of them.
const fresh = () => ({ ...freshRun(), difficulty: DEFAULT_DIFFICULTY, stash: { easy: freshRun(), hard: freshRun() } });
// each hero: {stock: [{id, uses} x up to 3], selected: -1..2}; the older single-weapon shape ({id, uses} or null) migrates into a stock of one
const copyWeapons = (w) => ({ p1: sanitizeLoadout(w?.p1), p2: sanitizeLoadout(w?.p2) });
const runOf = (p) => ({ highestUnlocked: p.highestUnlocked, chestsFound: [...(p.chestsFound ?? [])], weaponChestsFound: [...(p.weaponChestsFound ?? [])], cachesFound: [...(p.cachesFound ?? [])], weapons: copyWeapons(p.weapons), gameCleared: p.gameCleared === true });
const copyStash = (st) => Object.fromEntries(DIFFICULTY_IDS.filter((id) => st && Object.hasOwn(st, id)).map((id) => [id, sanitizeRun(st[id]) ?? freshRun()]));
// every difficulty except the active one, fresh where nothing was stored
const fullStash = (st, active) => { const c = copyStash(st); return Object.fromEntries(DIFFICULTY_IDS.filter((id) => id !== active).map((id) => [id, c[id] ?? freshRun()])); };

// One run entry from untrusted data (null when it has no usable highestUnlocked: the caller starts that difficulty fresh).
function sanitizeRun(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.highestUnlocked !== 'number' || !Number.isFinite(raw.highestUnlocked)) return null;
  const highestUnlocked = Math.min(TOTAL_LEVELS, Math.max(1, Math.floor(raw.highestUnlocked)));
  const chests = Array.isArray(raw.chestsFound) ? raw.chestsFound.filter(validLevel) : [];
  const wchests = Array.isArray(raw.weaponChestsFound) ? raw.weaponChestsFound.filter(validLevel) : [];
  const caches = Array.isArray(raw.cachesFound) ? raw.cachesFound.filter((n) => SECRET_CACHE_LEVELS.includes(n)) : []; // older saves have none
  return { highestUnlocked, chestsFound: [...new Set(chests)], weaponChestsFound: [...new Set(wchests)], cachesFound: [...new Set(caches)], weapons: copyWeapons(raw.weapons), gameCleared: raw.gameCleared === true };
}

// Save shape: {difficulty, byDifficulty: {easy, normal, hard}}. An older flat save (the run fields at the top level) is the Normal run;
// Easy and Hard start fresh.
function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fresh();
  const difficulty = sanitizeDifficulty(raw.difficulty);
  const runs = {};
  const by = raw.byDifficulty;
  if (by && typeof by === 'object' && !Array.isArray(by)) {
    for (const id of DIFFICULTY_IDS) runs[id] = Object.hasOwn(by, id) ? sanitizeRun(by[id]) ?? freshRun() : freshRun();
  } else {
    for (const id of DIFFICULTY_IDS) runs[id] = id === 'normal' ? sanitizeRun(raw) ?? freshRun() : freshRun();
  }
  const stash = { ...runs };
  delete stash[difficulty];
  return { ...runs[difficulty], difficulty, stash };
}

// What gets written: every difficulty's run, the active one taken from the flat view.
export function serializeProgress(p) {
  const stash = copyStash(p?.stash);
  const active = sanitizeDifficulty(p?.difficulty);
  const byDifficulty = {};
  for (const id of DIFFICULTY_IDS) byDifficulty[id] = id === active ? runOf(p) : stash[id] ?? freshRun();
  return { difficulty: active, byDifficulty };
}

// The run of one difficulty (a copy), the active one by default.
export function runFor(p, id = p?.difficulty) {
  const d = sanitizeDifficulty(id);
  return d === sanitizeDifficulty(p?.difficulty) ? runOf(p) : copyStash(p?.stash)[d] ?? freshRun();
}

export function loadProgress(storage = defaultStorage()) {
  try {
    const text = storage?.getItem(KEY);
    if (text == null) return fresh();
    return sanitize(JSON.parse(text));
  } catch {
    return fresh();
  }
}

export function saveProgress(p, storage = defaultStorage()) {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify(serializeProgress(p)));
    return true;
  } catch {
    return false;
  }
}

export function completeLevel(p, level) {
  if (!validLevel(level)) return { ...p, chestsFound: [...p.chestsFound], weaponChestsFound: [...(p.weaponChestsFound ?? [])], cachesFound: [...(p.cachesFound ?? [])], weapons: copyWeapons(p.weapons) };
  return {
    ...p,
    chestsFound: [...p.chestsFound],
    weaponChestsFound: [...(p.weaponChestsFound ?? [])], cachesFound: [...(p.cachesFound ?? [])],
    weapons: copyWeapons(p.weapons),
    highestUnlocked: Math.max(p.highestUnlocked, Math.min(TOTAL_LEVELS, level + 1)),
  };
}

export function canStart(p, level) {
  return validLevel(level) && level <= p.highestUnlocked;
}

export function markChest(p, level) {
  if (!validLevel(level) || p.chestsFound.includes(level)) return { ...p, chestsFound: [...p.chestsFound] };
  return { ...p, chestsFound: [...p.chestsFound, level] };
}

// The stocks the heroes finish a level with ({p1, p2} loadouts; a missing or unknown one is empty). Solo passes only p1 and keeps p2 as it was.
export function setWeapons(p, weapons, { solo = false } = {}) {
  const next = copyWeapons(weapons);
  return { ...p, chestsFound: [...p.chestsFound], weaponChestsFound: [...(p.weaponChestsFound ?? [])], cachesFound: [...(p.cachesFound ?? [])], weapons: solo ? { p1: next.p1, p2: sanitizeLoadout(p.weapons?.p2) } : next };
}

// A weapon (or staff) chest that was opened in a level the heroes then won stays found: it starts open, with no refill.
export function markWeaponChest(p, level) {
  const list = p.weaponChestsFound ?? [];
  if (!validLevel(level) || list.includes(level)) return { ...p, weaponChestsFound: [...list] };
  return { ...p, weaponChestsFound: [...list, level] };
}

// The chosen difficulty ('easy' | 'normal' | 'hard'); anything else becomes normal. Switching swaps the flat view to that difficulty's own run
// (fresh at level 1 the first time) and shelves the one it leaves: nothing crosses over.
export function setDifficulty(p, difficulty) {
  const to = sanitizeDifficulty(difficulty), from = sanitizeDifficulty(p.difficulty);
  const stash = fullStash(p.stash, to);
  if (to === from) return { ...runOf(p), difficulty: to, stash };
  const next = copyStash(p.stash)[to] ?? freshRun();
  stash[from] = runOf(p);
  return { ...next, difficulty: to, stash };
}

// Has the secret weapons cache of this level been opened in a level the heroes then won? (Only levels in SECRET_CACHE_LEVELS have one.)
export function hasCache(p, level) {
  return SECRET_CACHE_LEVELS.includes(level) && (p?.cachesFound ?? []).includes(level);
}

// Records an opened cache (a win only). Other levels are ignored.
export function markCache(p, level) {
  const list = p.cachesFound ?? [];
  if (!SECRET_CACHE_LEVELS.includes(level) || list.includes(level)) return { ...p, cachesFound: [...list] };
  return { ...p, cachesFound: [...list, level] };
}

// Level 50 was won at some point (the save cannot otherwise tell 'reached' from 'beaten' for the last level). Never cleared.
export function markGameCleared(p) {
  return { ...p, chestsFound: [...p.chestsFound], weaponChestsFound: [...(p.weaponChestsFound ?? [])], cachesFound: [...(p.cachesFound ?? [])], weapons: copyWeapons(p.weapons), gameCleared: true };
}
