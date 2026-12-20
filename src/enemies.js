import { STAGE, LANE_TOLERANCE, HURT_TIME } from './combat.js';
import { WORLDS } from './worlds.js';

const EPS = 1e-9;
export const BASE_SPEED = 100; // px/s at enemySpeed 1; cfg.enemySpeed multiplies it

export const ENEMY_TYPES = {
  'Shadow Pirate': { width: 40, height: 70, behavior: 'chase' },
  'Lava Golem': { width: 56, height: 80, behavior: 'guard' },
  'Ice Wolf': { width: 60, height: 44, behavior: 'charge' },
  'Vine Ninja': { width: 38, height: 70, behavior: 'ranged-lunge' },
  'Drone': { width: 46, height: 40, behavior: 'hover' },
};

const WINDUP = 0.4;        // normal enemy telegraph (>= 0.3 s)
// Boss telegraphs [calm, enraged] by behavior. Boss attacks have a huge hitbox (100-170 px) and a human needs about
// 0.25 s to react plus up to 0.45 s to finish a swing already started, so the telegraphs are long (set in the balance pass;
// the old 0.5 s / 0.3 s made the Magma Titan unwinnable). All stay >= 0.3 s.
const WINDUP_BOSS_BY = { chase: [1.0, 0.6], guard: [1.0, 0.6], charge: [0.8, 0.5], 'ranged-lunge': [0.6, 0.4], hover: [1.3, 0.8] };
const COOLDOWN = 0.9;      // recover time after an attack lands
const COOLDOWN_BOSS = 2.0;
const RAGE_DAMAGE = 1.25;
const HIT_W = 50, HIT_H = 40;

const CHARGE_RANGE = 160, CHARGE_TIME = 0.6, CHARGE_MULT = 2;
const LUNGE_MIN = 130, LUNGE_MAX = 200, LUNGE_TIME = 0.3, LUNGE_SPEED = 400;  // fixed px/s: the leap covers 120 px, independent of enemySpeed, so it never overshoots
const DIVE_RANGE = 130, DIVE_TIME = 0.4, DIVE_SPEED = 300;
export const GUARD_OPEN = 1;      // seconds a guard drops its block after being hit
const GUARD_SPEED = 0.7;
const HOVER_SPEED = 0.8;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A difficulty may stretch or shorten the telegraphs, but never below the floor (0.3 s normal, 0.45 s boss), and a telegraph
// that is already shorter than the floor (the enraged ranged-lunge / charge bosses) is never shortened.
export const WINDUP_FLOOR = 0.3, WINDUP_FLOOR_BOSS = 0.45;
export function windupFor(base, mult, boss) {
  if (mult >= 1) return base * mult;
  return Math.max(Math.min(base, boss ? WINDUP_FLOOR_BOSS : WINDUP_FLOOR), base * mult);
}

function make(kind, type, cfg, x, y, scale) {
  const def = ENEMY_TYPES[type];
  if (!def) throw new RangeError(`unknown enemy type ${type}`);
  const boss = kind === 'boss';
  return {
    kind, type, behavior: def.behavior,
    name: boss ? WORLDS[cfg.world].bossName : type,
    x, y, vx: 0, facing: -1,
    hp: cfg.enemyHp, maxHp: cfg.enemyHp, alive: true,
    state: 'idle', stateTime: 0, invuln: 0,
    scale, speed: cfg.enemySpeed, damage: cfg.enemyDamage,
    attackCooldown: boss ? (cfg.bossCooldown ?? COOLDOWN_BOSS) : (cfg.enemyCooldown ?? COOLDOWN),
    windupMult: cfg.windupMult ?? 1,
    windupTime: windupFor(boss ? (WINDUP_BOSS_BY[def.behavior] ?? WINDUP_BOSS_BY.chase)[0] : WINDUP, cfg.windupMult ?? 1, boss),
    enraged: false, age: 0,
    lockX: 0, lockY: 0,
    // guard: blocking is true until the first hit, then false for GUARD_OPEN s, then true again.
    blocking: def.behavior === 'guard', guardOpen: 0, lastHp: cfg.enemyHp,
  };
}

export function createEnemy(type, cfg, x, y) {
  return make('enemy', type, cfg, x, y, 1);
}

export function createBoss(cfg, x, y) {
  return make('boss', cfg.enemyType, cfg, x, y, 2.0 + 0.4 * cfg.world);
}

function nearestLiving(e, targets) {
  let best = null, bd = Infinity;
  for (const t of targets) {
    if (!t.alive) continue;
    const d = (t.x - e.x) ** 2 + (t.y - e.y) ** 2;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

function hitbox(e) {
  const w = HIT_W * e.scale, h = HIT_H * e.scale;
  const x = e.facing === 1 ? e.x + 10 * e.scale : e.x - 10 * e.scale - w;
  return { x, y: e.y - h, w, h }; // bottom anchored at the feet
}

function landHit(e, t) {
  if (t && t.x !== e.x) e.facing = t.x > e.x ? 1 : -1; // land facing the target, even after overshooting
  const dmg = e.damage * (e.enraged ? RAGE_DAMAGE : 1);
  e.state = 'recover'; e.stateTime = 0;
  return { hitbox: hitbox(e), damage: dmg };
}

// Move toward (tx,ty): x at sx px/s, y at sy px/s, without overshooting; stays in the stage.
function moveToward(e, tx, ty, sx, sy, dt) {
  const dx = tx - e.x, dy = ty - e.y;
  e.x = clamp(e.x + Math.sign(dx) * Math.min(Math.abs(dx), sx * dt), 0, STAGE.width);
  e.y = clamp(e.y + Math.sign(dy) * Math.min(Math.abs(dy), sy * dt), STAGE.laneTop, STAGE.laneBottom);
}

// A lunge/dive is aimed when the windup STARTS (the line it will travel is the telegraph), so a hero who steps
// out of that line during the windup is clear. Re-aimed at the end of the windup it was nearly undodgeable
// (the leap homes in on where you stand), worst for the huge Vine Ninja / Drone bosses (balance pass).
function startWindup(e, t) {
  e.state = 'windup'; e.stateTime = 0;
  e.preLocked = e.behavior === 'ranged-lunge' || e.behavior === 'hover';
  if (e.preLocked && t) lockDirection(e, t);
}

function face(e, t) { if (t.x !== e.x) e.facing = t.x > e.x ? 1 : -1; }

// Phase tables for behaviors whose attack is a movement (charge/lunge/dive).
const MOVE_ATTACK = {
  charge: { state: 'charge', time: CHARGE_TIME },
  'ranged-lunge': { state: 'lunge', time: LUNGE_TIME },
  hover: { state: 'dive', time: DIVE_TIME },
};

function lockDirection(e, t) {
  if (e.behavior === 'charge') {
    // straight line along x only
    e.lockX = t && t.x !== e.x ? Math.sign(t.x - e.x) : e.facing;
    e.lockY = 0;
  } else {
    const dx = t ? t.x - e.x : e.facing, dy = t ? t.y - e.y : 0;
    const len = Math.hypot(dx, dy) || 1;
    e.lockX = dx / len; e.lockY = dy / len;
  }
  if (e.lockX) e.facing = e.lockX > 0 ? 1 : -1;
}

function moveSpeed(e) {
  if (e.behavior === 'charge') return CHARGE_MULT * BASE_SPEED * e.speed;
  if (e.behavior === 'ranged-lunge') return LUNGE_SPEED;
  return DIVE_SPEED;
}

function updateRageAndGuard(e, dt) {
  if (e.kind === 'boss' && !e.enraged && e.hp < e.maxHp * 0.5) {
    e.enraged = true;
    e.windupTime = windupFor((WINDUP_BOSS_BY[e.behavior] ?? WINDUP_BOSS_BY.chase)[1], e.windupMult ?? 1, true);
  }
  if (e.behavior === 'guard') {
    if (e.hp < e.lastHp) { e.blocking = false; e.guardOpen = GUARD_OPEN; }
    else if (!e.blocking) {
      e.guardOpen -= dt;
      if (e.guardOpen <= EPS) { e.blocking = true; e.guardOpen = 0; }
    }
  }
  e.lastHp = e.hp;
}

// Returns {hitbox, damage} on the single frame an attack lands, else null.
// Never damages fighters: the session resolves the descriptor (hitbox overlap + lane tolerance).
export function stepEnemy(e, targets, dt) {
  if (!e.alive) return null;
  e.age += dt;
  e.invuln = Math.max(0, e.invuln - dt);
  e.flash = Math.max(0, (e.flash ?? 0) - dt); // boss poise-hit tint (set in combat.js)
  e.stateTime += dt;
  updateRageAndGuard(e, dt);

  if (e.state === 'hurt') {
    e.x = clamp(e.x + e.vx * dt, 0, STAGE.width);
    if (e.stateTime >= HURT_TIME - EPS) { e.state = 'idle'; e.stateTime = 0; e.vx = 0; }
    return null;
  }

  const t = nearestLiving(e, targets);

  if (e.state === 'windup') {
    if (e.stateTime < e.windupTime - EPS) return null;
    if (!MOVE_ATTACK[e.behavior]) return landHit(e, t);
    if (!e.preLocked) lockDirection(e, t);
    e.state = MOVE_ATTACK[e.behavior].state; e.stateTime = 0;
    return null;
  }

  const ma = MOVE_ATTACK[e.behavior];
  if (ma && e.state === ma.state) {
    const before = e.stateTime - dt;
    const moveDt = Math.max(0, Math.min(dt, ma.time - before));
    const s = moveSpeed(e);
    e.x = clamp(e.x + e.lockX * s * moveDt, 0, STAGE.width);
    e.y = clamp(e.y + e.lockY * s * moveDt, STAGE.laneTop, STAGE.laneBottom);
    return e.stateTime >= ma.time - EPS ? landHit(e, t) : null;
  }

  if (e.state === 'recover') {
    if (e.stateTime >= e.attackCooldown - EPS) { e.state = 'idle'; e.stateTime = 0; }
    return null;
  }

  // idle / walk: decide
  if (!t) { e.state = 'idle'; return null; }
  face(e, t);
  const sp = BASE_SPEED * e.speed;
  const dx = Math.abs(t.x - e.x), dy = Math.abs(t.y - e.y);
  const aligned = dy <= LANE_TOLERANCE;
  const walk = () => { if (e.state !== 'walk') { e.state = 'walk'; e.stateTime = 0; } };

  switch (e.behavior) {
    case 'chase': // walk up and punch
    case 'guard': { // same, but slower and blocking (see updateRageAndGuard)
      const mult = e.behavior === 'guard' ? GUARD_SPEED : 1;
      if (aligned && dx <= 40 * e.scale) { startWindup(e, t); break; }
      moveToward(e, t.x, t.y, sp * mult, sp * mult * 0.6, dt);
      walk();
      break;
    }
    case 'charge': // rush in a straight line once lined up
      if (aligned && dx <= CHARGE_RANGE) { startWindup(e, t); break; }
      moveToward(e, t.x, t.y, sp, sp * 0.6, dt);
      walk();
      break;
    case 'ranged-lunge': { // hold LUNGE_MIN..LUNGE_MAX away, then leap
      if (aligned && dx >= LUNGE_MIN && dx <= LUNGE_MAX) { startWindup(e, t); break; }
      if (dx < LUNGE_MIN) {
        const away = e.x === t.x ? -e.facing : Math.sign(e.x - t.x);
        const nx = clamp(e.x + away * sp * dt, 0, STAGE.width);
        const blocked = nx === e.x || dx < 24; // cornered, or a hero is standing on top of it (backing off never opens the gap)
        if (blocked && aligned) { startWindup(e, t); break; } // cornered: lunge anyway
        e.x = nx;
        moveToward(e, e.x, t.y, 0, sp * 0.6, dt);
      } else {
        moveToward(e, t.x, t.y, sp, sp * 0.6, dt);
      }
      walk();
      break;
    }
    case 'hover': { // drift on a sine wave while closing in, dive when near
      if (Math.hypot(t.x - e.x, t.y - e.y) <= DIVE_RANGE) { startWindup(e, t); break; }
      const wobble = clamp(t.y + Math.sin(e.age * 2.5) * 50, STAGE.laneTop, STAGE.laneBottom);
      moveToward(e, t.x, wobble, sp * HOVER_SPEED, sp * 1.2, dt);
      walk();
      break;
    }
  }
  return null;
}

export const GUARD_BLOCK_MULT = 0.5;

// Blocking REDUCES damage, it never negates it. Callers multiply incoming damage by
// damageTakenMult(e) before applyDamage, so hp still drops and the guard opens.
export function damageTakenMult(e) {
  return e.alive && e.blocking ? GUARD_BLOCK_MULT : 1;
}
