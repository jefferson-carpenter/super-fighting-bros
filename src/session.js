// One level's runtime: waves, scrolling, hit resolution, revive, chest, win/lose.
// Pure logic: no window/document.
import { levelConfig, SOLO_EASE } from './levels.js';
import { createFighter, stepFighter } from './fighter.js';
import { STAGE, ATTACKS, LANE_TOLERANCE, rectsOverlap, attackHitbox, attackDamage, applyDamage } from './combat.js';
import { WEAPONS, createWeapon, rollWeapon, spendUse, sanitizeWeapon } from './weapons.js';
import { POWERS, grantPower, tickPowers, modifiers } from './powers.js';
import { difficultyOf } from './difficulty.js';
import { createEnemy, createBoss, stepEnemy, ENEMY_TYPES, damageTakenMult } from './enemies.js';

export const SCREEN_W = 640;
export const MAX_DT = 0.05;
export const SCROLL_SPEED = 200;
export const REVIVE_HP_FRACTION = 0.5;
export const REVIVE_INVULN = 1.0;
const MAX_SCROLL = STAGE.width - SCREEN_W;
const CELEBRATE_TIME = 1.5;
export const CHEST_REVEAL = 160;
export const CHEST_REACH_X = 70;
// The power chest sits in the middle of the level (x 800 of 1600). Waves lock the camera at scroll 0, 480 and 960
// (normal levels), so x 800 is the exact centre of the wave-2 screen (480..1120): players meet it mid-fight and
// it is never under a wave-lock edge. If they miss it, chestWait scrolls the camera back to it.
export const CHEST_X = 800;
const CHEST_VIEW_MARGIN = 60;
export const FINISH_LOCKOUT = 0.5;
// Health boosts
export const FOOD_HEAL = 0.25, MEAL_HEAL = 0.6;   // fraction of the collector's max hp
export const FOOD_DROP_CHANCE = 0.2;
export const PICKUP_LIFE = 10;
export const PICKUP_REACH_X = 24;
const PICKUP_EDGE = 20;
// Weapon chest: between the waves (the wave-3 camera lock shows 960..1600, so x 1100 is 140 px in from the left
// edge; it is also at the right edge of the wave-2 screen). Never under the power chest at x 800.
export const WEAPON_CHEST_X = 1100;
export const EQUIP_LOCKOUT = 0.4;   // s after taking a weapon during which a held punch does not fire it
export const BULLET_INVULN = 0.08;   // short invulnerability after a bullet/knife hit, so a stream lands every bullet
const IDLE_INTENT = { x: 0, y: 0, punch: false, kick: false };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function fighterRect(f) { return { x: f.x - 20, y: f.y - 60, w: 40, h: 60 }; }
export function enemyRect(e) {
  const d = ENEMY_TYPES[e.type];
  const w = d.width * e.scale, h = d.height * e.scale;
  return { x: e.x - w / 2, y: e.y - h, w, h };
}

function splitCounts(total, waves) {
  const out = [];
  let left = total;
  for (let i = 0; i < waves; i++) {
    const n = i === waves - 1 ? left : Math.min(left, Math.max(1, Math.round(total / waves)));
    out.push(n); left -= n;
  }
  return out;
}

export const BOSS_ASSIST_DELAY = 15, BOSS_ASSIST_HP = 0.4, BOSS_ASSIST_INVULN = 1;

export function createSession({ level, players = 2, chestFound = false, weapons, weaponChestFound = false, rng, pickupRng, weaponRng, difficulty } = {}) {
  const dif = difficultyOf(difficulty);
  const cfg = levelConfig(level);
  const random = rng ?? mulberry32(level);
  const pickupRandom = pickupRng ?? mulberry32(level * 104729 + 3); // drops: own stream, never touches combat/spawn/chest draws
  const chestRandom = rng ?? mulberry32(level * 7919 + 1); // chest power fixed per level, independent of combat/spawn draws
  const weaponRandom = weaponRng ?? mulberry32(level * 130363 + 5); // weapon chest roll: own stream
  let nextId = 1, nextPickup = 1, nextProj = 1;
  // Solo: scale enemy hp and damage by SOLO_EASE (s.cfg stays the plain level config).
  const ease = players === 1 ? SOLO_EASE : 1;
  // Difficulty multiplies on top (Normal is all 1s: identical numbers). Bosses and escorts get the same multipliers.
  const eased = { ...cfg, enemyHp: Math.round(cfg.enemyHp * ease * dif.enemyHp), enemyDamage: cfg.enemyDamage * ease * dif.enemyDamage, enemySpeed: cfg.enemySpeed * dif.enemySpeed, windupMult: dif.windup };
  // Boss levels: the escort uses its own (normal-level) stats; cfg.enemy* belongs to the boss.
  const escortCfg = { ...eased, enemyHp: Math.round((cfg.escortHp ?? cfg.enemyHp) * ease * dif.enemyHp), enemyDamage: (cfg.escortDamage ?? cfg.enemyDamage) * ease * dif.enemyDamage, enemySpeed: (cfg.escortSpeed ?? cfg.enemySpeed) * dif.enemySpeed };
  const mk = (type) => { const e = createEnemy(type, escortCfg, 0, 0); e.id = `e${nextId++}`; return e; };

  const wavesPlan = [];
  if (cfg.isBoss) {
    wavesPlan.push(Array.from({ length: cfg.enemyCount }, () => mk(cfg.enemyType)));
    const boss = createBoss(eased, 0, 0); boss.id = `e${nextId++}`;
    wavesPlan.push([boss]);
  } else {
    for (const n of splitCounts(cfg.enemyCount, 3)) wavesPlan.push(Array.from({ length: n }, () => mk(cfg.enemyType)));
  }
  const scrollTargets = wavesPlan.map((_, i) => (wavesPlan.length > 1 ? Math.round((MAX_SCROLL * i) / (wavesPlan.length - 1)) : 0));

  const fighters = [createFighter({ id: 'p1', x: 120, y: 260 })];
  if (players === 2) fighters.push(createFighter({ id: 'p2', x: 80, y: 300 }));
  // carried weapons (from the saved progress): each hero starts with their own, sanitised copy
  for (const f of fighters) f.weapon = sanitizeWeapon(weapons?.[f.id]);

  const s = {
    cfg, difficulty: dif.id, fighters, enemies: [], wavesPlan, wave: 0, status: 'playing', time: 0, events: [],
    scrollX: 0, scrollTarget: 0, phase: 'fight', players, waitingForChest: false,
    chests: cfg.hasChest ? [{ kind: 'power', x: CHEST_X, y: 270, opened: !!chestFound, hidden: !chestFound }] : [],
    chest: null, // the power chest (alias of chests[0] when there is one)
    pickups: [], projectiles: [],
    finishLevel() { finishLevel(); },
    drainEvents() { const e = s.events; s.events = []; return e; },
    update(dt, intents) { update(s, dt, intents ?? []); },
  };
  if (cfg.hasWeaponChest || cfg.hasStaffChest) {
    // the weapon is decided at creation (deterministic per level); the staff chest always holds the staff
    const weaponId = cfg.hasStaffChest ? 'staff' : rollWeapon(weaponRandom);
    s.chests.push({ kind: 'weapon', x: WEAPON_CHEST_X, y: 285, opened: !!weaponChestFound, hidden: !weaponChestFound, weaponId }); // found and won earlier: starts open, no refill
  }
  s.chest = s.chests.find((c) => c.kind === 'power') ?? null;
  const lastSwing = new Map(fighters.map((f) => [f.id, f.swings]));
  const hitSets = new Map(fighters.map((f) => [f.id, new Set()]));

  let bossWaveStart = null; const assisted = new Set();
  function spawnWave() {
    const group = s.wavesPlan[s.wave];
    s.wave += 1;
    if (cfg.isBoss && s.wave === s.wavesPlan.length) bossWaveStart = s.time;
    const spread = STAGE.laneBottom - STAGE.laneTop;
    group.forEach((e, i) => {
      const raw = s.scrollX + SCREEN_W + 20 + Math.floor(random() * 100) + i * 25;
      e.x = Math.min(raw, STAGE.width - 10 - i * 15);
      e.y = STAGE.laneTop + random() * spread;
      s.enemies.push(e);
    });
    // revive downed heroes at the start of a wave (never in solo: there is nobody left to carry on)
    const alive = fighters.filter((f) => f.alive);
    if (players === 2 && alive.length) {
      const buddy = alive[0];
      for (const f of fighters) {
        if (f.alive) continue;
        f.alive = true; f.hp = f.maxHp * REVIVE_HP_FRACTION; f.state = 'idle'; f.stateTime = 0;
        f.vx = 0; f.invuln = REVIVE_INVULN;
        f.x = clamp(buddy.x - 50, s.scrollX + 30, s.scrollX + SCREEN_W - 30);
        f.y = clamp(buddy.y + 25, STAGE.laneTop, STAGE.laneBottom);
        s.events.push({ type: 'playerRevived', id: f.id });
      }
    }
  }

  function hitFromFighter(f) {
    const set = hitSets.get(f.id);
    const hb = attackHitbox(f);
    if (!hb) return;
    const dmg = attackDamage(f);
    for (const e of s.enemies) {
      if (!e.alive || set.has(e.id)) continue;
      if (Math.abs(f.y - e.y) > LANE_TOLERANCE || !rectsOverlap(hb, enemyRect(e))) continue;
      const dir = sign(e.x - f.x) || f.facing;
      const amount = dmg * damageTakenMult(e);
      if (!applyDamage(e, amount, dir)) continue; // invulnerable: swing not consumed
      set.add(e.id);
      s.events.push({ type: 'hit', attackerId: f.id, targetId: e.id, target: 'enemy', damage: amount, x: e.x, y: e.y });
      if (!e.alive) { s.events.push({ type: 'enemyDown', id: e.id, kind: e.kind, x: e.x, y: e.y }); dropFor(e); }
    }
  }

  function hitFromEnemy(e, att) {
    for (const f of fighters) {
      if (!f.alive) continue;
      if (Math.abs(e.y - f.y) > LANE_TOLERANCE || !rectsOverlap(att.hitbox, fighterRect(f))) continue;
      const dir = sign(f.x - e.x) || e.facing;
      if (!applyDamage(f, att.damage, dir)) continue;
      s.events.push({ type: 'hit', attackerId: e.id, targetId: f.id, target: 'fighter', damage: att.damage, x: f.x, y: f.y });
      if (!f.alive) { f.vx = 0; s.events.push({ type: 'playerDown', id: f.id }); }
    }
  }

  const closedChests = () => s.chests.filter((c) => !c.opened);

  function equip(f, weaponId) {
    if (f.weapon) s.events.push({ type: 'weaponDropped', id: f.id, weaponId: f.weapon.id, x: f.x, y: f.y }); // old one is gone: a puff, no pickup
    f.weapon = createWeapon(weaponId);
    // the opening punch is over: the new weapon starts from a clean swing
    f.state = 'idle'; f.stateTime = 0; f.weaponLock = EQUIP_LOCKOUT;
    s.events.push({ type: 'weaponEquipped', id: f.id, weaponId });
  }

  function openChest(c, opener) {
    if (c.kind === 'weapon') {
      c.opened = true; c.hidden = false;
      s.events.push({ type: 'weaponChestOpened', weaponId: c.weaponId, by: opener.id, x: c.x, y: c.y });
      equip(opener, c.weaponId);
      return;
    }
    if (c.kind !== 'power') return;
    const ids = Object.keys(POWERS);
    const powerId = ids[Math.min(ids.length - 1, Math.floor(chestRandom() * ids.length))];
    c.opened = true; c.hidden = false;
    s.events.push({ type: 'chestOpened', kind: c.kind, powerId });
    for (const g of fighters) { grantPower(g, powerId, dif.powerDuration); s.events.push({ type: 'powerGranted', id: g.id, powerId }); }
  }

  const chestInReach = (f) => s.chests.some((c) => !c.opened && Math.abs(f.x - c.x) <= CHEST_REACH_X && Math.abs(f.y - c.y) <= LANE_TOLERANCE);

  function updateChests() {
    const living = fighters.filter((f) => f.alive);
    for (const c of s.chests) {
      if (c.opened) { c.hidden = false; c.near = false; continue; }
      c.hidden = s.phase === 'chestWait' ? false : !living.some((f) => Math.abs(f.x - c.x) <= CHEST_REVEAL);
      c.near = living.some((f) => Math.abs(f.x - c.x) <= CHEST_REACH_X && Math.abs(f.y - c.y) <= LANE_TOLERANCE); // art: strong glow
      for (const f of living) {
        // an armed hero opens it with any punch (a gun or staff swing has no hitbox); unarmed: the punch's active frames
        if (c.kind === 'weapon' && f.weapon?.id === 'staff') continue; // the Witch's staff is never swapped for a chest weapon
        if (f.state !== 'punch' || !(f.weapon || attackHitbox(f))) continue;
        if (Math.abs(f.x - c.x) > CHEST_REACH_X || Math.abs(f.y - c.y) > LANE_TOLERANCE) continue;
        openChest(c, f);
        break;
      }
    }
  }

  // ---- weapons ----
  // A swing that starts with a weapon in hand spends one use; guns, knives and the staff also launch their projectiles here.
  // Melee weapons (sword, hammer) go through hitFromFighter like a normal punch.
  function launch(f, kind, w, dy = 0) {
    const sp = WEAPONS[w.id];
    const p = {
      id: `j${nextProj++}`, kind, owner: f.id, weaponId: w.id,
      x: f.x + f.facing * 14, y: f.y + dy, vx: f.facing * sp.speed,
      damage: (sp.damage ?? 0) * modifiers(f).damageMult, life: sp.range / sp.speed,
    };
    s.projectiles.push(p);
    return p;
  }
  // The enemy a bolt fired now would reach first (same rule as stepProjectiles: in the lane, ahead, on screen).
  function boltTarget(f) {
    let best = null, bd = Infinity;
    const x0 = f.x + f.facing * 14;
    for (const e of s.enemies) {
      if (!e.alive || Math.abs(f.y - e.y) > LANE_TOLERANCE || e.x > s.scrollX + SCREEN_W) continue;
      const r = enemyRect(e);
      const d = f.facing > 0 ? r.x + r.w - x0 : x0 - r.x;
      if (d < 0) continue;
      const dist = f.facing > 0 ? Math.max(0, r.x - x0) : Math.max(0, x0 - (r.x + r.w));
      if (dist < bd) { bd = dist; best = e; }
    }
    return best;
  }
  // A staff swing whose bolt would only fizzle on a boss (its 1.5 s window or invulnerability still running) does not fire and
  // costs no charge.
  function staffWouldFizzle(f) {
    if (f.weapon?.id !== 'staff') return false;
    const t = boltTarget(f);
    return !!t && t.kind === 'boss' && (t.invuln > 0 || (t.age ?? 0) - (t.lastBolt ?? -Infinity) < WEAPONS.staff.bossCooldown || (t.staffDmg ?? 0) >= t.maxHp * WEAPONS.staff.bossCap);
  }
  function fireWeapon(f) {
    const w = f.weapon, sp = WEAPONS[w.id];
    spendUse(w);
    s.events.push({ type: 'weaponFired', id: f.id, weaponId: w.id, uses: w.uses });
    if (sp.projectile === 'bullet') launch(f, 'bullet', w);
    else if (sp.projectile === 'bolt') launch(f, 'bolt', w);
    else if (sp.projectile === 'knife') for (let i = 0; i < sp.count; i++) launch(f, 'knife', w, (i - (sp.count - 1) / 2) * sp.spread);
  }
  // A spent weapon breaks once its last swing is over (so it never turns into a free unarmed punch mid-swing).
  function breakIfSpent(f) {
    if (!f.weapon || f.weapon.uses > 0 || f.state === 'punch') return;
    s.events.push({ type: 'weaponBroke', id: f.id, weaponId: f.weapon.id, x: f.x, y: f.y });
    f.weapon = null;
  }

  function projectileHit(p, e) {
    const owner = fighters.find((f) => f.id === p.owner);
    const boss = e.kind === 'boss';
    let amount;
    if (p.kind === 'bolt') {
      // the staff pierces guard; a boss takes a fraction of its hp, at most one bolt per bossCooldown s and 70% in all
      const st = WEAPONS.staff;
      if (!boss) amount = e.maxHp;
      else {
        if ((e.age ?? 0) - (e.lastBolt ?? -Infinity) < st.bossCooldown) return; // too soon: the bolt fizzles on the boss
        amount = Math.min(e.maxHp * st.bossFraction, e.maxHp * st.bossCap - (e.staffDmg ?? 0));
        if (amount <= 0) return;
      }
    } else amount = p.damage * damageTakenMult(e) * (boss ? WEAPONS.minigun.bossMult : 1);
    // projectiles ignore the short invulnerability a melee hit leaves on a normal enemy (rapid fire, the staff always lands);
    // a boss keeps its own invulnerability and is never staggered by a projectile (poise window untouched)
    if (!boss) e.invuln = 0;
    const dir = sign(p.vx) || 1;
    if (!applyDamage(e, amount, dir, boss ? { noStagger: true } : undefined)) return;
    if (boss && p.kind === 'bolt') { e.lastBolt = e.age ?? 0; e.staffDmg = (e.staffDmg ?? 0) + amount; }
    if (p.kind !== 'bolt' && e.alive) e.invuln = BULLET_INVULN;
    s.events.push({ type: 'hit', attackerId: owner?.id ?? p.owner, targetId: e.id, target: 'enemy', damage: amount, x: e.x, y: e.y, weaponId: p.weaponId, projectile: p.kind });
    if (!e.alive) { s.events.push({ type: 'enemyDown', id: e.id, kind: e.kind, x: e.x, y: e.y }); dropFor(e); }
  }

  // Each projectile hits the first living enemy it reaches (lane tolerance, swept along its path this frame) once, then is gone.
  function stepProjectiles(dt) {
    const keep = [];
    for (const p of s.projectiles) {
      const x0 = p.x, x1 = x0 + p.vx * dt, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      let best = null, bd = Infinity;
      for (const e of s.enemies) {
        if (!e.alive || Math.abs(p.y - e.y) > LANE_TOLERANCE || e.x > s.scrollX + SCREEN_W) continue; // only what is on screen
        const r = enemyRect(e);
        if (hi < r.x || lo > r.x + r.w) continue;
        const d = p.vx > 0 ? Math.max(0, r.x - x0) : Math.max(0, x0 - (r.x + r.w));
        if (d < bd) { bd = d; best = e; }
      }
      if (best) { projectileHit(p, best); continue; }
      p.x = x1; p.life -= dt;
      if (p.life <= 0 || p.x < 0 || p.x > STAGE.width) continue;
      keep.push(p);
    }
    s.projectiles = keep;
  }

  // ---- health boosts ----
  function dropFor(e) {
    let kind = null;
    if (e.kind === 'boss') { // the boss's death ends the level, so the meal heals every living hero right away
      for (const f of fighters) {
        if (!f.alive) continue;
        const gain = Math.min(f.maxHp - f.hp, MEAL_HEAL * f.maxHp);
        f.hp += gain;
        s.events.push({ type: 'pickupCollected', id: `k${nextPickup++}`, by: f.id, amount: Math.round(gain), kind: 'meal', x: f.x, y: f.y });
      }
      return;
    }
    if (pickupRandom() < dif.foodDrop) kind = 'food';
    if (!kind) return;
    const p = {
      id: `k${nextPickup++}`, kind, heal: kind === 'meal' ? MEAL_HEAL : FOOD_HEAL,
      x: clamp(e.x, s.scrollX + PICKUP_EDGE, s.scrollX + SCREEN_W - PICKUP_EDGE),
      y: clamp(e.y, STAGE.laneTop, STAGE.laneBottom), age: 0, life: PICKUP_LIFE,
    };
    s.pickups.push(p);
    s.events.push({ type: 'pickupSpawned', id: p.id, kind, x: p.x, y: p.y });
  }

  function updatePickups(dt) {
    const keep = [];
    for (const p of s.pickups) {
      p.age += dt;
      // never stranded off-screen while the camera scrolls
      p.x = clamp(p.x, s.scrollX + PICKUP_EDGE, s.scrollX + SCREEN_W - PICKUP_EDGE);
      let taken = false;
      for (const f of fighters) {
        if (!f.alive || f.hp >= f.maxHp) continue;
        if (Math.abs(f.x - p.x) > PICKUP_REACH_X || Math.abs(f.y - p.y) > LANE_TOLERANCE) continue;
        const gain = Math.min(f.maxHp - f.hp, p.heal * f.maxHp);
        f.hp += gain;
        s.events.push({ type: 'pickupCollected', id: p.id, by: f.id, amount: Math.round(gain), kind: p.kind, x: f.x, y: f.y });
        taken = true; break;
      }
      if (taken) continue;
      if (p.age >= p.life) { s.events.push({ type: 'pickupExpired', id: p.id }); continue; }
      keep.push(p);
    }
    s.pickups = keep;
  }

  let winIn = null, chestGoal = null, chestWaitTime = 0;
  // Skip the chest wait and end the level now (Enter / Finish level button). Ignored for the first
  // FINISH_LOCKOUT s of the wait so a key still held from the fight cannot skip it by accident.
  function finishLevel() {
    if (s.status === 'playing' && s.phase === 'chestWait' && chestWaitTime >= FINISH_LOCKOUT) win();
  }
  function win() {
    s.waitingForChest = false;
    s.status = 'won';
    s.events.push({ type: 'won', finalLevel: cfg.level === 50 });
  }

  function update(s, rawDt, intents) {
    if (s.status !== 'playing') return;
    const dt = rawDt > 0 ? Math.min(rawDt, MAX_DT) : 0;
    s.time += dt;

    fighters.forEach((f, i) => {
      let intent = intents[i] ?? IDLE_INTENT;
      if (f.weapon && f.weaponLock > 0) { intent = { ...intent, punch: false }; f.weaponLock = Math.max(0, f.weaponLock - dt); } // just equipped: a held punch waits
      stepFighter(f, intent, dt);
      tickPowers(f, dt);
      if (!f.alive) f.vx = 0;
      f.x = clamp(f.x, s.scrollX, s.scrollX + SCREEN_W);
      if (!ATTACKS[f.state]) hitSets.get(f.id).clear();
    });
    for (const f of fighters) {
      if (!f.alive) continue;
      if (f.swings !== lastSwing.get(f.id)) { lastSwing.set(f.id, f.swings); if (f.state === 'punch' && f.weapon && !(f.weaponLock > 0) && !chestInReach(f)) { if (staffWouldFizzle(f)) s.events.push({ type: 'staffFizzle', id: f.id, x: f.x, y: f.y }); else fireWeapon(f); } } // a swing at a chest opens it and costs nothing
    }
    for (const f of fighters) if (f.alive) hitFromFighter(f);
    stepProjectiles(dt);
    updateChests();
    updatePickups(dt);

    for (const e of s.enemies) {
      const att = stepEnemy(e, fighters, dt);
      if (att) hitFromEnemy(e, att);
    }
    s.enemies = s.enemies.filter((e) => e.alive);
    // Boss assist (2P only): a hero still down 15 s into the boss wave gets up once, at 40% hp with 1 s of invulnerability.
    if (players === 2 && dif.assist && bossWaveStart !== null && s.time - bossWaveStart >= dif.assist.delay && fighters.some((f) => f.alive)) {
      for (const f of fighters) {
        if (f.alive || assisted.has(f.id)) continue;
        assisted.add(f.id);
        f.alive = true; f.hp = f.maxHp * dif.assist.hp; f.state = 'idle'; f.stateTime = 0; f.vx = 0; f.invuln = BOSS_ASSIST_INVULN;
        const buddy = fighters.find((g) => g.alive && g !== f);
        if (buddy) { f.x = clamp(buddy.x - 50, s.scrollX + 30, s.scrollX + SCREEN_W - 30); f.y = clamp(buddy.y + 25, STAGE.laneTop, STAGE.laneBottom); }
        s.events.push({ type: 'playerRevived', id: f.id, assist: true });
      }
    }
    for (const f of fighters) breakIfSpent(f);

    if (fighters.every((f) => !f.alive)) {
      s.status = 'lost';
      s.events.push({ type: 'lost' });
      return;
    }

    if (s.phase === 'fight' && s.enemies.length === 0) {
      if (s.wave >= s.wavesPlan.length) {
        s.events.push({ type: 'levelClear' });
        if (closedChests().length) {
          s.phase = 'chestWait'; s.waitingForChest = true; chestWaitTime = 0;
          for (const c of closedChests()) c.hidden = false; // no timer: ends when the chest opens or finishLevel()
          s.events.push({ type: 'chestWaitStarted' });
        } else return win();
      } else {
        s.phase = 'scroll';
        s.scrollTarget = scrollTargets[s.wave];
      }
    }
    if (s.phase === 'chestWait') {
      chestWaitTime += dt;
      const open = closedChests();
      if (!open.length) { s.phase = 'celebrate'; s.waitingForChest = false; winIn = CELEBRATE_TIME; }
      else {
        // bring the nearest closed chest into view if the camera is locked somewhere else
        const c = open.reduce((a, b) => (Math.abs(b.x - s.scrollX - SCREEN_W / 2) < Math.abs(a.x - s.scrollX - SCREEN_W / 2) ? b : a));
        if (chestGoal === null && (c.x < s.scrollX + CHEST_VIEW_MARGIN || c.x > s.scrollX + SCREEN_W - CHEST_VIEW_MARGIN)) chestGoal = clamp(c.x - SCREEN_W / 2, 0, MAX_SCROLL);
        if (chestGoal !== null) {
          s.scrollX += sign(chestGoal - s.scrollX) * Math.min(Math.abs(chestGoal - s.scrollX), SCROLL_SPEED * dt);
          if (s.scrollX === chestGoal) chestGoal = null;
          for (const f of fighters) f.x = clamp(f.x, s.scrollX, s.scrollX + SCREEN_W);
        }
      }
    }
    if (s.phase === 'celebrate') {
      winIn -= dt;
      if (winIn <= 0) return win();
    }
    if (s.phase === 'scroll') {
      s.scrollX = Math.min(s.scrollTarget, s.scrollX + SCROLL_SPEED * dt);
      for (const f of fighters) f.x = clamp(f.x, s.scrollX, s.scrollX + SCREEN_W);
      if (s.scrollX >= s.scrollTarget) { s.phase = 'fight'; spawnWave(); }
    }
  }

  spawnWave();
  return s;
}
