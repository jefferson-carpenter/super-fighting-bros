// Super powers: timed buffs granted by secret chests. Pure data + helpers.
const EPS = 1e-9;

export const POWERS = {
  fire: { id: 'fire', name: 'Fire Fists', duration: 20 },
  shield: { id: 'shield', name: 'Island Shield', duration: 20 },
  speed: { id: 'speed', name: 'Wind Dash', duration: 20 },
};

function syncShield(f) {
  // Plain property so non-getter fighters work too; fighters from createFighter also expose a getter.
  if (Object.getOwnPropertyDescriptor(f, 'shielded')?.get) return;
  f.shielded = (f.powers.shield ?? 0) > 0;
}

export function grantPower(f, id, duration) {
  const p = POWERS[id];
  if (!p) throw new Error(`unknown power ${id}`);
  f.powers[id] = duration > 0 ? duration : p.duration; // refresh, never stack; a difficulty may set its own length
  syncShield(f);
}

export function tickPowers(f, dt) {
  for (const id of Object.keys(f.powers)) {
    const left = f.powers[id] - dt;
    if (left <= EPS) delete f.powers[id];
    else f.powers[id] = left;
  }
  syncShield(f);
}

export function modifiers(f) {
  const on = (id) => (f.powers?.[id] ?? 0) > 0;
  return {
    damageMult: on('fire') ? 1.75 : 1,
    speedMult: on('speed') ? 1.5 : 1,
    shielded: on('shield'),
  };
}
