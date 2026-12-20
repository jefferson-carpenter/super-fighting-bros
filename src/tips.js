// "How to play" pages: pure data plus a text layout helper (no window/document).
// Every number and name below is read from the module that owns it, so the copy cannot drift from the game.
import { TOTAL_LEVELS, CHEST_LEVELS, WEAPON_CHEST_LEVELS, STAFF_CHEST_LEVELS, SOLO_EASE } from './levels.js';
import { WORLDS } from './worlds.js';
import { ATTACKS, LANE_TOLERANCE, STAGGER_MIN_DAMAGE, STAGGER_COOLDOWN } from './combat.js';
import { GUARD_BLOCK_MULT, GUARD_OPEN } from './enemies.js';
import { POWERS, modifiers } from './powers.js';
import { WEAPONS, MAX_STOCK } from './weapons.js';
import { DIFFICULTIES, DIFFICULTY_IDS } from './difficulty.js';
import { FOOD_HEAL, MEAL_HEAL, PICKUP_LIFE, REVIVE_HP_FRACTION } from './session.js';
import { KEYMAPS } from './input.js';

const pct = (v) => `${Math.round(v * 100)}%`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const GLYPH = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Semicolon: ';' };
const cap = (code) => GLYPH[code] ?? code.replace(/^Key/, '');
// WASD / arrow caps in the order up, left, down, right
const moveCaps = (m) => [m.up[0], m.left[0], m.down[0], m.right[0]].map(cap);
const D = DIFFICULTIES;
const easy = D.easy, normal = D.normal, hard = D.hard;
const staff = WEAPONS.staff, minigun = WEAPONS.minigun, hammer = WEAPONS.hammer, knives = WEAPONS.knives, sword = WEAPONS.sword;
const fire = modifiers({ powers: { fire: 1 } }), speed = modifiers({ powers: { speed: 1 } });
const bossShare = pct(staff.bossFraction);
const enemyNames = WORLDS.map((w) => w.enemyType);
const bossEvery = 10;

// Item shapes: 'plain text' | { keys: ['W', ...], text } (key caps drawn before the text) | { weapon: id, text } | { power: id, text }.
// Short on purpose: at most about 65 characters an item, 5 to 7 items a column (the layout test enforces the fit).
export const TIPS_PAGES = [
  {
    id: 'controls', heading: 'Controls',
    columns: [
      { title: 'Keyboard', items: [
        { keys: moveCaps(KEYMAPS.p1), text: 'Player 1 moves' },
        { keys: [cap(KEYMAPS.p1.punch[0]), cap(KEYMAPS.p1.kick[0])], text: 'Player 1 punch and kick' },
        { keys: moveCaps(KEYMAPS.p2), text: 'Player 2 moves' },
        { keys: [cap(KEYMAPS.p2.punch[0]), cap(KEYMAPS.p2.kick[0])], text: 'Player 2 punch and kick' },
        { keys: ['Esc'], text: 'Pause' },
        { keys: ['Tab'], text: 'Change difficulty on level select' },
        { keys: [cap(KEYMAPS.p1.swap[0]), cap(KEYMAPS.p2.swap[0])], text: 'Swap weapon (Player 1, Player 2)' },
        'In 1 Player, either key set moves your hero.',
      ] },
      { title: 'Gamepad and touch', items: [
        'Pad 1 plays Player 1, pad 2 plays Player 2.',
        'Stick or d-pad moves. A punches, B kicks, X swaps weapon.',
        'Y finishes a level waiting on a chest. Select changes difficulty.',
        'Touch: thumbstick, Punch, Kick, pause. Tap a weapon slot to swap.',
        'Touch: tap Finish level when a chest is waiting.',
      ] },
    ],
  },
  {
    id: 'fighting', heading: 'Fighting',
    columns: [
      { title: 'Your moves', items: [
        'Hits only land in the same lane. Move up and down to line up.',
        `Punch: quick, ${ATTACKS.punch.damage} damage. Kick: slower, ${ATTACKS.kick.damage} damage.`,
        'Each swing hits each enemy once. Swing again to hit again.',
        'A hit staggers a normal enemy for a moment.',
        `${WORLDS.length} worlds, ${WORLDS.length} enemy types. A boss ends every ${bossEvery}th level.`,
      ] },
      { title: 'Enemies and bosses', items: [
        'Enemies wind up first. Watch it and step out of the lane.',
        'Boss attacks are wide. Keep moving in boss fights.',
        `A boss staggers on a hit of ${STAGGER_MIN_DAMAGE} or more, never twice within ${STAGGER_COOLDOWN} s.`,
        `${enemyNames[1]}s block half the damage. A hit drops the guard for ${GUARD_OPEN} s.`,
      ] },
    ],
  },
  {
    id: 'chests', heading: 'Chests and powers',
    columns: [
      { title: 'Chests', items: [
        'Punch a chest to open it. It stays hidden until you are close.',
        `Power chests are on levels ${list(CHEST_LEVELS)}.`,
        'Opening one gives both heroes a power.',
        'A closed chest at the end holds the level: "Open the chest!"',
        'Enter or Space (Y on a pad, Finish level on touch) moves on.',
      ] },
      { title: 'Powers', items: [
        { power: 'fire', text: `${POWERS.fire.name}: ${pct(fire.damageMult - 1)} more damage.` },
        { power: 'shield', text: `${POWERS.shield.name}: blocks all damage.` },
        { power: 'speed', text: `${POWERS.speed.name}: ${pct(speed.speedMult - 1)} faster.` },
        `A power lasts ${easy.powerDuration} s on Easy, ${normal.powerDuration} s on Normal and ${hard.powerDuration} s on Hard.`,
        'A chest holds the same power every time you play its level.',
      ] },
    ],
  },
  {
    id: 'weapons', heading: 'Weapons',
    columns: [
      { title: 'Weapons', items: [
        { weapon: 'sword', text: `${sword.name}: wide slash, ${sword.attack.damage} damage, ${sword.uses} uses.` },
        { weapon: 'minigun', text: `${minigun.name}: hold punch to fire, ${minigun.damage} damage a bullet, ${minigun.uses} uses.` },
        { weapon: 'hammer', text: `${hammer.name}: slow, ${hammer.attack.damage} damage all around you, ${hammer.uses} uses.` },
        { weapon: 'knives', text: `${knives.name}: three at once, ${knives.damage} damage each, ${knives.uses} uses.` },
        { weapon: 'staff', text: `${staff.name}: one bolt downs a normal enemy, ${staff.uses} uses.` },
      ] },
      { title: 'Good to know', items: [
        'Punch swings or fires your weapon. Kick stays a kick.',
        'Weapons carry to the next level and are saved. A spent one breaks.',
        `Weapon chests are on ${WEAPON_CHEST_LEVELS.length} levels. Opening one adds a weapon.`,
        `Staff chests are on levels ${list(STAFF_CHEST_LEVELS)}. A boss takes ${bossShare} per bolt.`,
        'Staff in hand: you cannot open weapon chests. The partner can.',
      ] },
    ],
  },
  {
    id: 'stock', heading: 'Carrying weapons',
    columns: [
      { title: 'Swap and save', items: [
        `Carry up to ${MAX_STOCK} weapons plus your fists.`,
        { keys: [cap(KEYMAPS.p1.swap[0]), cap(KEYMAPS.p2.swap[0])], text: 'Swap (Player 1, Player 2). Pad: X.' },
        'Touch: tap a slot in the strip under your health bar.',
        'Swapping goes fists, then each weapon in turn, then fists again.',
        'Fists spend nothing. Swap to them to save a weapon.',
      ] },
      { title: 'Picking up', items: [
        'A new weapon is selected at once. The old one stays in your stock.',
        'Picking up the same weapon again refills its uses.',
        'A full stock drops its weakest weapon. The staff is never dropped.',
        'A spent weapon breaks and you are back on fists.',
        'Swap away from the staff to open a weapon chest, or let the partner.',
      ] },
    ],
  },
  {
    id: 'health', heading: 'Health and difficulty',
    columns: [
      { title: 'Health', items: [
        `Enemies drop food. Walk over it to heal ${pct(FOOD_HEAL)}. It vanishes after ${PICKUP_LIFE} s.`,
        `A boss leaves a meal that heals every hero by ${pct(MEAL_HEAL)}.`,
        `In 2 Players, a downed hero returns next wave with ${pct(REVIVE_HP_FRACTION)} health.`,
        `Boss fights: a downed partner is back after ${normal.assist.delay} s (Easy ${easy.assist.delay} s).`,
        `In 1 Player, enemies have ${pct(1 - SOLO_EASE)} less health and hit ${pct(1 - SOLO_EASE)} softer.`,
      ] },
      { title: 'Difficulty', items: [
        ...DIFFICULTY_IDS.map((id) => `${D[id].name}: ${D[id].description}`),
        'Change it after 1 or 2 Players, or press Tab on level select.',
        'Levels, chests and weapons are shared by all three.',
      ] },
    ],
  },
  {
    id: 'tips', heading: 'Quick tips', layout: { size: 13, lineH: 17, itemGap: 7 }, // one column with room to spare: bigger text
    columns: [
      { title: null, items: [
        'Fight in the same lane as the enemy. A hit misses when you are a lane away.',
        'Keep moving in boss fights, and step out of the lane when you see the windup.',
        `Kick bosses: ${ATTACKS.kick.damage} damage is enough to stagger one, a ${ATTACKS.punch.damage} damage punch is not.`,
        `Bring the staff to a boss: ${staff.uses} bolts take about ${pct(staff.uses * staff.bossFraction)} of its health.`,
        'Use the war hammer when enemies crowd you: it hits all around you.',
        'In 2 Players, keep one hero up. When both are down, the level is lost.',
        'Eat food when you are hurt: a hero at full health cannot pick it up.',
      ] },
    ],
  },
];

export const TIPS_COUNT = TIPS_PAGES.length;

// Logical 640x360 layout: the content area between the heading bar and the Next / Previous row.
export const TIPS_LAYOUT = { x: 40, w: 560, top: 64, bottom: 290, size: 12, lineH: 16, itemGap: 4, colGap: 24, bulletW: 12, iconW: 30, capH: 15, capGap: 3 };

// Greedy word wrap. measure(str) returns the width in px. A word wider than maxWidth stays whole on its own line.
export function wrapText(text, maxWidth, measure) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measure(next) > maxWidth) { lines.push(cur); cur = w; } else cur = next;
  }
  lines.push(cur);
  return lines;
}

export function capWidth(key, measure) { return Math.max(20, Math.ceil(measure(key, 12, '700')) + 10); }

// Positions every row of a page. measure(str, size, weight) -> px. Pure: the same call draws and tests.
export function layoutPage(page, measure, base = TIPS_LAYOUT) {
  const L = { ...base, ...(page.layout ?? {}) };
  const n = page.columns.length;
  const colW = (L.w - L.colGap * (n - 1)) / n;
  const columns = page.columns.map((c, i) => {
    const x = L.x + i * (colW + L.colGap);
    let y = L.top;
    const col = { x, w: colW, title: c.title ?? null, titleY: y, rows: [], bottom: y };
    if (c.title) y += L.lineH + 4;
    for (const it of c.items) {
      const item = typeof it === 'string' ? { text: it, bullet: true } : it;
      let textX = L.bulletW, capWs = null;
      if (item.keys) { capWs = item.keys.map((k) => capWidth(k, measure)); textX = capWs.reduce((a, b) => a + b + L.capGap, 0) + 5; }
      else if (item.weapon || item.power) textX = L.iconW;
      const lines = wrapText(item.text, colW - textX, (s) => measure(s, L.size));
      col.rows.push({ y, lines, textX, keys: item.keys ?? null, capWs, weapon: item.weapon ?? null, power: item.power ?? null, bullet: !!item.bullet });
      y += lines.length * L.lineH + L.itemGap;
    }
    col.bottom = y - L.itemGap;
    return col;
  });
  return { columns, L, bottom: Math.max(...columns.map((c) => c.bottom)) };
}

// The words of a page, for tests and checks (heading excluded).
export function pageText(page) {
  return page.columns.flatMap((c) => [c.title, ...c.items.map((it) => (typeof it === 'string' ? it : it.text))]).filter(Boolean).join('\n');
}
