// Difficulty levels: pure data. createSession (session.js) multiplies these into the level's stats on top of SOLO_EASE.
// Normal is exactly the original tuning (every multiplier 1), so the balance table for Normal never moves.
export const DIFFICULTY_IDS = ['easy', 'normal', 'hard'];
export const DEFAULT_DIFFICULTY = 'normal';

export const DIFFICULTIES = {
  easy: {
    id: 'easy', name: 'Easy', description: 'Weaker enemies, more food, longer powers.',
    enemyHp: 0.5, enemyDamage: 0.18, enemySpeed: 0.85, windup: 1.5,
    foodDrop: 0.4, powerDuration: 30,
    assist: { delay: 8, hp: 0.6 }, // 2P boss wave: a downed hero gets up sooner and healthier
  },
  normal: {
    id: 'normal', name: 'Normal', description: 'The way the game was made to be played.',
    enemyHp: 1, enemyDamage: 1, enemySpeed: 1, windup: 1,
    foodDrop: 0.2, powerDuration: 20,
    assist: { delay: 15, hp: 0.4 },
  },
  hard: {
    id: 'hard', name: 'Hard', description: 'Tougher, faster enemies. Little food. No boss rescue.',
    enemyHp: 1.3, enemyDamage: 1.3, enemySpeed: 1.1, windup: 0.95,
    foodDrop: 0.1, powerDuration: 15,
    assist: null,
  },
};

export function sanitizeDifficulty(id) {
  return typeof id === 'string' && Object.hasOwn(DIFFICULTIES, id) ? id : DEFAULT_DIFFICULTY;
}
export function difficultyOf(id) { return DIFFICULTIES[sanitizeDifficulty(id)]; }
// Easy -> Normal -> Hard -> Easy
export function nextDifficulty(id, step = 1) {
  const i = DIFFICULTY_IDS.indexOf(sanitizeDifficulty(id));
  return DIFFICULTY_IDS[(i + step + DIFFICULTY_IDS.length) % DIFFICULTY_IDS.length];
}
