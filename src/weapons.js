// Weapons: pure data + helpers (no DOM). One weapon is held at a time (fighter.weapon = {id, uses}).
// `attack` replaces the punch attack descriptor (see combat.attackSpec); projectile weapons carry their own numbers.
// Kick is never changed by a weapon.

export const WEAPONS = {
  sword: {
    id: 'sword', name: 'Sword', weight: 5, uses: 25, kind: 'melee',
    // slash: same timing as the punch, hitbox 1.6x wider, x2 damage
    attack: { duration: 0.25, activeFrom: 0.08, activeTo: 0.15, damage: 16, w: 64, h: 30 },
  },
  minigun: {
    id: 'minigun', name: 'Mini gun', weight: 2, uses: 55, kind: 'gun',
    // holds the punch state; 10 bullets/s while the button is held (each repeat of the 1/10 s attack fires one). Balance pass:
    // 4 damage, half of it against bosses, and bullets never stagger a boss.
    attack: { duration: 1 / 10, noHit: true, repeat: true },
    projectile: 'bullet', damage: 4, bossMult: 0.5, speed: 520, range: 420,
  },
  hammer: {
    id: 'hammer', name: 'War hammer', weight: 2, uses: 12, kind: 'melee',
    // slow swing with a visible windup; the slam hits everything within 90 px either side (lane tolerance applies)
    attack: { duration: 0.7, activeFrom: 0.4, activeTo: 0.5, damage: 40, w: 180, h: 30, aoe: true },
  },
  knives: {
    id: 'knives', name: 'Throwing knives', weight: 4, uses: 15, kind: 'thrown',
    attack: { duration: 0.3, noHit: true },
    projectile: 'knife', damage: 10, speed: 380, range: 340, count: 3, spread: 14,
  },
  staff: {
    id: 'staff', name: "Witch's staff", weight: 0, uses: 6, kind: 'staff', // weight 0: only staff chests give it
    attack: { duration: 0.35, noHit: true },
    // a boss takes bossFraction of its max hp per bolt, at most one bolt per bossCooldown s, and at most bossCap of its max hp in all
    projectile: 'bolt', speed: 600, range: 560, bossFraction: 0.09, bossCooldown: 1.5, bossCap: 0.7,
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS);
export const isWeaponId = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(WEAPONS, id);

export function createWeapon(id) {
  if (!isWeaponId(id)) throw new Error(`unknown weapon ${id}`);
  return { id, uses: WEAPONS[id].uses };
}

// Weighted by rarity; the staff is never rolled (weight 0): staff chests always give the staff.
export function rollWeapon(rng) {
  const ids = WEAPON_IDS.filter((id) => WEAPONS[id].weight > 0);
  const total = ids.reduce((a, id) => a + WEAPONS[id].weight, 0);
  let r = rng() * total;
  for (const id of ids) { r -= WEAPONS[id].weight; if (r < 0) return id; }
  return ids[ids.length - 1];
}

// Uses one charge; never below zero. Returns the uses left.
export function spendUse(w) {
  w.uses = Math.max(0, w.uses - 1);
  return w.uses;
}

// The attack descriptor a held weapon swaps in for `state` ('punch' only), or null.
export function weaponSpec(w, state) {
  if (!w || state !== 'punch' || !isWeaponId(w.id)) return null;
  return WEAPONS[w.id].attack;
}

// For saved data: a valid {id, uses 1..max} copy or null.
export function sanitizeWeapon(raw) {
  if (!raw || typeof raw !== 'object' || !isWeaponId(raw.id)) return null;
  if (typeof raw.uses !== 'number' || !Number.isFinite(raw.uses)) return null;
  return { id: raw.id, uses: Math.min(WEAPONS[raw.id].uses, Math.max(1, Math.floor(raw.uses))) };
}
