import { WORLDS } from './worlds.js';

export const TOTAL_LEVELS = 50;
export const CHEST_LEVELS = [4, 13, 17, 26, 38, 45];
// Weapon chests (random weapon by rarity) on 14 non-boss levels, plus 3 staff chests (always the Witch's staff).
export const WEAPON_CHEST_LEVELS = [3, 6, 8, 12, 15, 18, 22, 25, 28, 32, 36, 42, 44, 48];
export const STAFF_CHEST_LEVELS = [21, 34, 46];
// Hidden weapons caches (never hinted, not in the tips): found by walking back to the left edge at the start of the level.
export const SECRET_CACHE_LEVELS = [38, 48];
// Solo play: with one hero there is no partner to share hits, so enemy hp and damage are scaled by this
// (applied in session.js when players === 1). Added after skill-1 solo bots failed L29 (3/5) and L50 (0/5).
export const SOLO_EASE = 0.8;
const BOSS_BONUS = 1.02; // keeps boss difficulty between neighbours

// ---- Balance constants -------------------------------------------------------------------
// Tuned with tools/balance-bot.js (`node tools/balance-report.js`). Every array is indexed by
// world 0..4 (Shadow Pirate, Lava Golem, Ice Wolf, Vine Ninja, Drone): the enemy types are not
// equally easy to dodge, so each world has its own damage scale.
const COUNT_BASE = 6, COUNT_EVERY = 6;   // normal level: (COUNT_BASE + floor((n-1)/COUNT_EVERY)) * WORLD_COUNT enemies
const SPEED_BASE = 1, SPEED_SLOPE = 0.03; // enemy speed multiplier = SPEED_BASE + SPEED_SLOPE*n
const HP_BASE = 60, HP_SLOPE = 1.2;       // enemy hp = HP_BASE + HP_SLOPE*n, times WORLD_HP
export const WORLD_COUNT = [1.26, 1.55, 1.4, 0.85, 0.95];
export const WORLD_HP = [1.1, 0.88, 0.878, 0.6, 0.616];
export const WORLD_SPEED = [1.12, 1.9, 0.88, 0.866, 1.719];
// Hit damage ramps linearly from DMG_START (island 1 of the world) to DMG_END (island 9).
export const DMG_START = [10, 21, 9.5, 5.6, 3.4];
export const DMG_END = [13, 24, 22.6, 6.4, 4.8];
// Bosses: hp is a multiple of the level's normal hp; damage and speed as stated.
export const BOSS_HP = [8.4, 10.6, 10.4, 13.8, 12.4];
export const BOSS_DMG = [6, 11, 11.2, 11.4, 14];
// Seconds an enemy / a boss rests after an attack lands. Together with damage this sets how often a type can hurt
// you: the types are not equally easy to dodge, so each world has its own pace.
export const WORLD_COOLDOWN = [0.9, 0.9, 0.9, 0.9, 0.9];
export const BOSS_COOLDOWN = [2, 1.2, 1.2, 0.7, 2];
export const BOSS_SPEED = [1.568, 1, 1.0, 1.3, 1.4];

function check(n) {
  if (!Number.isInteger(n) || n < 1 || n > TOTAL_LEVELS) throw new RangeError(`level ${n} out of range 1..${TOTAL_LEVELS}`);
}


const worldOf = (n) => Math.floor((n - 1) / 10);
const islandOf = (n) => ((n - 1) % 10) + 1;

// Normal-level stats: every factor is non-decreasing within a world.
function base(n) {
  const w = worldOf(n);
  const t = (Math.min(islandOf(n), 9) - 1) / 8;
  return {
    count: Math.round((COUNT_BASE + Math.floor((n - 1) / COUNT_EVERY)) * WORLD_COUNT[w]),
    speed: (SPEED_BASE + SPEED_SLOPE * n) * WORLD_SPEED[w],
    damage: DMG_START[w] + (DMG_END[w] - DMG_START[w]) * t,
    hp: (HP_BASE + HP_SLOPE * n) * WORLD_HP[w],
  };
}

// Nominal difficulty rating (a smooth 1..50 ladder used for ordering/labels). It deliberately ignores
// the per-world tuning above: those constants calibrate how threatening each enemy TYPE is to a human
// and are measured by tools/balance-bot.js, not by this rating.
export function difficulty(n) {
  check(n);
  const d = (3 + Math.floor((n - 1) / 4)) * (1 + 0.03 * n) * (5 + 0.4 * n) * (20 + 2 * n);
  return n % 10 === 0 ? d * BOSS_BONUS : d;
}

export function levelConfig(n) {
  check(n);
  const world = Math.floor((n - 1) / 10);
  const levelInWorld = ((n - 1) % 10) + 1;
  const isBoss = levelInWorld === 10;
  const b = base(n);
  const bossSpeed = b.speed * BOSS_SPEED[world], bossDamage = BOSS_DMG[world], bossHp = Math.round(b.hp * BOSS_HP[world]);
  return {
    level: n,
    world,
    levelInWorld,
    islandName: WORLDS[world].islands[levelInWorld - 1],
    isBoss,
    enemyType: WORLDS[world].enemyType,
    enemyCount: isBoss ? Math.max(2, Math.floor(b.count / 2)) : b.count, // boss: small escort
    enemySpeed: isBoss ? bossSpeed : b.speed,
    enemyDamage: isBoss ? bossDamage : b.damage,
    enemyHp: isBoss ? bossHp : Math.round(b.hp),
    enemyCooldown: WORLD_COOLDOWN[world], // normal enemies and escorts
    bossCooldown: BOSS_COOLDOWN[world],
    escortSpeed: b.speed,   // boss levels: stats of the escort (the boss uses enemy*)
    escortDamage: b.damage,
    escortHp: Math.round(b.hp),
    hasChest: CHEST_LEVELS.includes(n),
    hasWeaponChest: WEAPON_CHEST_LEVELS.includes(n),
    hasStaffChest: STAFF_CHEST_LEVELS.includes(n),
    hasCache: SECRET_CACHE_LEVELS.includes(n),
  };
}
