// Weapons: pure data + helpers (no DOM). A hero carries a stock of up to MAX_STOCK weapons ({id, uses}) plus FISTS:
// fighter.stock = [...], fighter.selected = index into the stock or -1 for fists. fighter.weapon is the selected weapon
// ({id, uses}) or null (a getter/setter kept so older code paths keep working).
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

// ---- the weapon stock ----
export const MAX_STOCK = 3;       // weapons a hero can carry (fists are always available on top of these)
export const SWAP_LOCKOUT = 0.25; // s after a swap before the next one counts

const cleanEntry = (raw) => sanitizeWeapon(raw);

// For saved data and carried weapons: {stock: [{id, uses}...<=MAX_STOCK], selected: -1..len-1}.
// Accepts the old single-weapon shape ({id, uses} or null; it becomes a stock of one, selected) and tolerates anything else.
// Unknown ids and bad uses are dropped, duplicates of one id merge (more uses win, first position kept), the stock is cut to MAX_STOCK.
export function sanitizeLoadout(raw) {
  const empty = () => ({ stock: [], selected: -1 });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty();
  let list, sel;
  if (Array.isArray(raw.stock)) { list = raw.stock; sel = raw.selected; }
  else if (typeof raw.id === 'string') { list = [raw]; sel = 0; } // old shape
  else return empty();
  const stock = [];
  let mapped = -1;
  list.forEach((entry, i) => {
    const w = cleanEntry(entry);
    if (!w) return;
    let at = stock.findIndex((x) => x.id === w.id);
    if (at >= 0) stock[at].uses = Math.max(stock[at].uses, w.uses);
    else if (stock.length < MAX_STOCK) { stock.push(w); at = stock.length - 1; }
    else return;
    if (i === sel) mapped = at;
  });
  let selected;
  if (typeof sel === 'number' && Number.isFinite(sel)) {
    const k = Math.floor(sel);
    selected = k < 0 ? -1 : mapped >= 0 ? mapped : k >= list.length ? stock.length - 1 : -1; // past the end: the last one; a dropped one: fists
  } else selected = stock.length ? 0 : -1; // garbage selection: keep the first weapon in hand
  if (selected >= stock.length) selected = stock.length - 1;
  return { stock, selected };
}

// What a hero carries now, as a plain copy (for saving).
export function loadoutOf(f) {
  return sanitizeLoadout({ stock: (f.stock ?? []).map((w) => ({ ...w })), selected: f.selected ?? -1 });
}

// Which slot a grant of `id` would use: its own slot (refill), a free slot, or the weakest non-staff slot; -1 if none.
export function grantSlot(stock, id) {
  const same = stock.findIndex((w) => w.id === id);
  if (same >= 0) return same;
  if (stock.length < MAX_STOCK) return stock.length;
  let best = -1;
  stock.forEach((w, i) => { if (w.id !== 'staff' && (best < 0 || w.uses < stock[best].uses)) best = i; }); // ties: the lower (older) slot
  return best;
}
export function canTakeWeapon(f, id) { return grantSlot(f.stock, id) >= 0; }

// Adds weapon `id` at full uses and selects it. Same id: refills that slot. Full: replaces the weakest non-staff slot (never the staff).
// Returns {kind: 'add'|'refill'|'replace'|'none', slot, dropped: id|null}.
export function grantWeapon(f, id) {
  const slot = grantSlot(f.stock, id);
  if (slot < 0) return { kind: 'none', slot: -1, dropped: null };
  const old = f.stock[slot];
  f.stock[slot] = createWeapon(id);
  f.selected = slot;
  return { kind: old ? (old.id === id ? 'refill' : 'replace') : 'add', slot, dropped: old && old.id !== id ? old.id : null };
}

// The next selection when cycling: fists -> slot 0 -> 1 -> 2 -> fists, skipping empty slots. null when there is nothing to swap to.
export function nextSelection(f) {
  if (!f.stock.length) return null;
  const next = f.selected + 1 >= f.stock.length ? -1 : f.selected + 1;
  return next === f.selected ? null : next;
}

// Selected weapon spent: it leaves the stock and the hero is back to fists (not the next weapon).
export function removeSelected(f) {
  if (f.selected >= 0) f.stock.splice(f.selected, 1);
  f.selected = -1;
}
