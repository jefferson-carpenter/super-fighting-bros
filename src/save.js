import { TOTAL_LEVELS } from './levels.js';
import { sanitizeWeapon } from './weapons.js';
import { sanitizeDifficulty, DEFAULT_DIFFICULTY } from './difficulty.js';

const KEY = 'sfb-progress-v1';
const defaultStorage = () => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined; // blocked storage throws SecurityError on access
  }
};
const validLevel = (n) => Number.isInteger(n) && n >= 1 && n <= TOTAL_LEVELS;
const noWeapons = () => ({ p1: null, p2: null });
const fresh = () => ({ highestUnlocked: 1, chestsFound: [], weaponChestsFound: [], weapons: noWeapons(), difficulty: DEFAULT_DIFFICULTY });
const copyWeapons = (w) => ({ p1: sanitizeWeapon(w?.p1), p2: sanitizeWeapon(w?.p2) });

function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fresh();
  if (typeof raw.highestUnlocked !== 'number' || !Number.isFinite(raw.highestUnlocked)) return fresh();
  const highestUnlocked = Math.min(TOTAL_LEVELS, Math.max(1, Math.floor(raw.highestUnlocked)));
  const chests = Array.isArray(raw.chestsFound) ? raw.chestsFound.filter(validLevel) : [];
  const wchests = Array.isArray(raw.weaponChestsFound) ? raw.weaponChestsFound.filter(validLevel) : [];
  return { highestUnlocked, chestsFound: [...new Set(chests)], weaponChestsFound: [...new Set(wchests)], weapons: copyWeapons(raw.weapons), difficulty: sanitizeDifficulty(raw.difficulty) }; // older saves have no weapons or difficulty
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
    storage.setItem(KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function completeLevel(p, level) {
  if (!validLevel(level)) return { ...p, chestsFound: [...p.chestsFound], weaponChestsFound: [...(p.weaponChestsFound ?? [])], weapons: copyWeapons(p.weapons) };
  return {
    ...p,
    chestsFound: [...p.chestsFound],
    weaponChestsFound: [...(p.weaponChestsFound ?? [])],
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

// The weapons the heroes finish a level with ({p1, p2}; a missing or unknown one is none). Solo passes only p1 and keeps p2 as it was.
export function setWeapons(p, weapons, { solo = false } = {}) {
  const next = copyWeapons(weapons);
  return { ...p, chestsFound: [...p.chestsFound], weaponChestsFound: [...(p.weaponChestsFound ?? [])], weapons: solo ? { p1: next.p1, p2: sanitizeWeapon(p.weapons?.p2) } : next };
}

// A weapon (or staff) chest that was opened in a level the heroes then won stays found: it starts open, with no refill.
export function markWeaponChest(p, level) {
  const list = p.weaponChestsFound ?? [];
  if (!validLevel(level) || list.includes(level)) return { ...p, weaponChestsFound: [...list] };
  return { ...p, weaponChestsFound: [...list, level] };
}

// The chosen difficulty ('easy' | 'normal' | 'hard'); anything else becomes normal. Shared by every level, like the unlocks.
export function setDifficulty(p, difficulty) {
  return { ...p, chestsFound: [...p.chestsFound], weaponChestsFound: [...(p.weaponChestsFound ?? [])], weapons: copyWeapons(p.weapons), difficulty: sanitizeDifficulty(difficulty) };
}
