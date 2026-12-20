import { STAGE, attackSpec, HURT_TIME } from './combat.js';
import { modifiers } from './powers.js';
import { MAX_STOCK } from './weapons.js';

const WALK_X = 180;
const WALK_Y = 120;
const EPS = 1e-9;

export function createFighter({ id, x, y }) {
  return {
    id, x, y, vx: 0, facing: 1,
    hp: 100, maxHp: 100, alive: true,
    state: 'idle', stateTime: 0, invuln: 0,
    powers: {}, stock: [], selected: -1, swings: 0, weaponLock: 0, swapLock: 0,
    // the selected weapon ({id, uses}) or null for fists. Setting it puts a weapon in the selected slot (or a free one), null drops the selected one.
    get weapon() { return this.stock[this.selected] ?? null; },
    set weapon(w) {
      if (!w) { if (this.selected >= 0) this.stock.splice(this.selected, 1); this.selected = -1; }
      else if (this.selected >= 0) this.stock[this.selected] = w;
      else if (this.stock.length < MAX_STOCK) { this.stock.push(w); this.selected = this.stock.length - 1; }
      else { this.stock[0] = w; this.selected = 0; }
    },
    get shielded() { return (this.powers.shield ?? 0) > 0; },
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function stepFighter(f, intent, dt) {
  f.invuln = Math.max(0, f.invuln - dt);
  if (f.state === 'down') return;
  f.stateTime += dt;

  if (f.state === 'hurt') {
    f.x = clamp(f.x + f.vx * dt, 0, STAGE.width);
    if (f.stateTime >= HURT_TIME - EPS) { f.state = 'idle'; f.stateTime = 0; f.vx = 0; }
    return;
  }

  const atk = attackSpec(f);
  if (atk) {
    f.vx = 0;
    if (f.stateTime >= atk.duration - EPS) {
      // a rapid-fire weapon (mini gun) starts its next shot at once while the punch is held
      if (atk.repeat && f.state === 'punch' && intent.punch && f.weapon && f.weapon.uses > 0) { f.stateTime = Math.max(0, f.stateTime - atk.duration); f.swings += 1; }
      else { f.state = 'idle'; f.stateTime = 0; }
    }
    return;
  }

  // idle / walk
  if (intent.punch || intent.kick) {
    f.state = intent.kick ? 'kick' : 'punch';
    f.stateTime = 0;
    f.vx = 0;
    f.swings += 1;
    return;
  }
  const { speedMult } = modifiers(f);
  if (intent.x) f.facing = intent.x > 0 ? 1 : -1;
  f.vx = intent.x * WALK_X * speedMult;
  f.x = clamp(f.x + f.vx * dt, 0, STAGE.width);
  f.y = clamp(f.y + intent.y * WALK_Y * speedMult * dt, STAGE.laneTop, STAGE.laneBottom);
  const moving = intent.x !== 0 || intent.y !== 0;
  if (moving && f.state !== 'walk') { f.state = 'walk'; f.stateTime = 0; }
  else if (!moving && f.state !== 'idle') { f.state = 'idle'; f.stateTime = 0; }
}
