import { modifiers } from './powers.js';
import { weaponSpec } from './weapons.js';

export const STAGE = { width: 1600, height: 360, laneTop: 200, laneBottom: 340 };

export const ATTACKS = {
  punch: { duration: 0.25, activeFrom: 0.08, activeTo: 0.15, damage: 8, w: 40, h: 30 },
  kick: { duration: 0.45, activeFrom: 0.18, activeTo: 0.28, damage: 14, w: 56, h: 30 },
};

export const INVULN_TIME = 0.6;
export const HURT_TIME = 0.25;
export const KNOCKBACK = 160;
export const STAGGER_COOLDOWN = 2.0;        // boss poise: min seconds between staggers
export const STAGGER_MIN_DAMAGE = 12;       // a single hit this big can stagger a boss
export const STAGGER_ACCUM_FRACTION = 0.1;  // or this fraction of maxHp accumulated since the last stagger
export const LANE_TOLERANCE = 30; // a hit needs |attacker.y - target.y| <= this

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// The attack descriptor for the fighter's current state: a held weapon replaces the punch, every other
// state (and every unarmed fighter) uses ATTACKS unchanged.
export function attackSpec(f) {
  return weaponSpec(f.weapon, f.state) ?? ATTACKS[f.state] ?? null;
}

// World-space attack box in front of the fighter (or around it for a slam); null outside the active frames
// and for weapons that fire projectiles instead of swinging.
export function attackHitbox(f) {
  const a = attackSpec(f);
  if (!a || a.noHit) return null;
  if (f.stateTime < a.activeFrom || f.stateTime >= a.activeTo) return null;
  const x = a.aoe ? f.x - a.w / 2 : f.facing === 1 ? f.x + 10 : f.x - 10 - a.w;
  return { x, y: f.y - 60, w: a.w, h: a.h };
}

export function attackDamage(f) {
  const a = attackSpec(f);
  if (!a || a.noHit) return 0;
  return a.damage * modifiers(f).damageMult;
}

// Generic over any target {hp, alive, state, invuln, x?, vx?, shielded?}. Returns true if damage landed.
// opts.noStagger: a projectile (bullet, knife, bolt) never interrupts a boss: it takes the damage and flashes, nothing else.
export function applyDamage(target, amount, knockDir, opts) {
  if (!target.alive || target.invuln > 0 || target.shielded) return false;
  target.hp = Math.max(0, target.hp - amount);
  target.invuln = INVULN_TIME;
  if (target.kind === 'boss' && target.hp > 0) return bossPoise(target, amount, opts);
  if ('vx' in target) target.vx = knockDir * KNOCKBACK;
  target.stateTime = 0;
  if (target.hp <= 0) {
    target.alive = false;
    target.state = 'down';
  } else {
    target.state = 'hurt';
  }
  return true;
}

// Bosses have poise: most hits only damage them (no interruption, no knockback, just a flash).
// They stagger only if not staggered in the last STAGGER_COOLDOWN s AND (the hit was big, or
// damage since the last stagger reached STAGGER_ACCUM_FRACTION of maxHp). Stops stunlocking.
function bossPoise(b, amount, opts) {
  if (opts?.noStagger) { b.flash = 0.12; return true; }
  b.staggerDmg = (b.staggerDmg ?? 0) + amount;
  const age = b.age ?? 0;
  const ready = age - (b.lastStagger ?? -Infinity) >= STAGGER_COOLDOWN;
  if (ready && (amount >= STAGGER_MIN_DAMAGE || b.staggerDmg >= STAGGER_ACCUM_FRACTION * b.maxHp)) {
    b.lastStagger = age; b.staggerDmg = 0;
    if ('vx' in b) b.vx = 0;
    b.state = 'hurt'; b.stateTime = 0;
  } else {
    b.flash = 0.12;
  }
  return true;
}
