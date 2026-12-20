// Weapon art for Super Fighting Bros: icons, the held weapon, projectiles, the weapon chest, and the pickup flourish.
// Canvas 2D only. World-space draws (held weapon, projectile, chest, burst) use x = centre, y = FEET, like characters.js.
// Everything is a pure function of its arguments and the time `t` (no Math.random) and every draw is save/restore balanced.
import { WEAPONS } from '../weapons.js';

export const WEAPON_FX_TIME = { default: 1.4, staff: 2.2 };
export const WEAPON_NAMES = { sword: 'SWORD!', minigun: 'MINI GUN!', hammer: 'WAR HAMMER!', knives: 'THROWING KNIVES!', staff: "WITCH'S STAFF!" };
export const WEAPON_COLORS = {
  sword: { main: '#dfe8f2', glow: '#9fd2ff' }, minigun: { main: '#ffcf4a', glow: '#ff9a1f' },
  hammer: { main: '#c9d2dc', glow: '#ff7a4a' }, knives: { main: '#e6edf5', glow: '#7fe0ff' },
  staff: { main: '#d9a6ff', glow: '#a64dff' },
};
const TAU = Math.PI * 2;
const W = 640, H = 360;
const FONT = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, a = 0, b = 1) => { v = num(v, a); return v < a ? a : v > b ? b : v; };
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const R = (r) => Math.max(0.01, num(r, 0.01));
const hash = (n) => { const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return v - Math.floor(v); };
const colorsOf = (id) => WEAPON_COLORS[id] ?? WEAPON_COLORS.sword;
const hex = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a).toFixed(3)})`; };

function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, R(r), 0, TAU); }
function box(ctx, x, y, w, h, fill, stroke = '#1a1420') {
  ctx.beginPath(); ctx.rect(x, y, Math.max(0.01, w), Math.max(0.01, h));
  ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = stroke; ctx.stroke();
}
function glow(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, R(r));
  g.addColorStop(0, hex(color, a)); g.addColorStop(1, hex(color, 0));
  ctx.fillStyle = g; circle(ctx, x, y, r); ctx.fill();
}
function star4(ctx, x, y, r, color, a) {
  r = R(r);
  ctx.save(); ctx.globalAlpha = clamp(a);
  poly(ctx, [x, y - r, x + r * 0.25, y - r * 0.25, x + r, y, x + r * 0.25, y + r * 0.25, x, y + r, x - r * 0.25, y + r * 0.25, x - r, y, x - r * 0.25, y - r * 0.25]);
  ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}
function bolt(ctx, x0, y0, x1, y1, seed, jag, color, width) {
  ctx.beginPath(); ctx.moveTo(x0, y0);
  const n = 6;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    ctx.lineTo(lerp(x0, x1, k) + (hash(seed + i) - 0.5) * jag, lerp(y0, y1, k) + (hash(seed + i * 7) - 0.5) * jag);
  }
  ctx.lineTo(x1, y1);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

// ---- the weapon shapes ------------------------------------------------------------------------
// Drawn along +x with the grip at the origin, about 40 px long. fx = { flash 0..1 (muzzle / orb), spin }.
function shape(ctx, id, t, fx = {}) {
  const flash = clamp(fx.flash);
  if (id === 'sword') {
    poly(ctx, [4, -2.6, 33, -1.8, 41, 0, 33, 1.8, 4, 2.6]); ctx.fillStyle = '#dfe8f2'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = '#4a5568'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -0.4); ctx.lineTo(37, -0.2); ctx.lineWidth = 0.9; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    box(ctx, 2, -6.5, 3.4, 13, '#e0b13a'); box(ctx, -8, -1.9, 10, 3.8, '#6a3f1f'); circle(ctx, -9.5, 0, 2.4); ctx.fillStyle = '#e0b13a'; ctx.fill();
  } else if (id === 'minigun') {
    box(ctx, -6, -4.5, 24, 9, '#39424e');
    for (let i = 0; i < 3; i++) box(ctx, 18, -4 + i * 2.8, 22, 2.2, i === 1 ? '#8a94a3' : '#59636f');
    box(ctx, 38, -4.4, 3.4, 8.8, '#2a3038');
    circle(ctx, 4, 7, 5.2); ctx.fillStyle = '#59606b'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#1a1420'; ctx.stroke();
    box(ctx, -3, 4, 5, 8, '#2a3038');
    if (flash > 0) {
      glow(ctx, 44, 0, 15 * (0.6 + 0.4 * flash), '#ffcf4a', 0.9 * flash);
      poly(ctx, [41, 0, 52 + 8 * flash, -4, 49, 0, 52 + 8 * flash, 4]); ctx.fillStyle = hex('#fff2a0', flash); ctx.fill();
    }
  } else if (id === 'hammer') {
    box(ctx, -8, -2, 36, 4, '#7a4a22');
    box(ctx, 24, -10, 17, 20, '#aeb9c6'); box(ctx, 24, -10, 4, 20, '#cc3a33'); box(ctx, 37, -10, 4, 20, '#cc3a33');
    ctx.beginPath(); ctx.moveTo(30, -7); ctx.lineTo(34, -7); ctx.lineWidth = 1; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  } else if (id === 'knives') {
    box(ctx, -5, -1.8, 9, 3.6, '#6a3f1f');
    poly(ctx, [4, -2.6, 22, -0.4, 28, 0.4, 22, 1.4, 4, 2.6]); ctx.fillStyle = '#e6edf5'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#4a5568'; ctx.stroke();
    box(ctx, 3, -4, 2.4, 8, '#cc3a33');
  } else if (id === 'staff') {
    box(ctx, -8, -1.6, 46, 3.2, '#4b2d66');
    for (let i = 0; i < 3; i++) box(ctx, 4 + i * 11, -2.1, 2.2, 4.2, '#8a5cc0');
    const pulse = 0.5 + 0.5 * Math.sin(num(t) * 6) + flash;
    glow(ctx, 44, 0, 17 + 6 * flash, '#a64dff', clamp(0.45 + 0.2 * pulse));
    ctx.beginPath(); ctx.arc(44, 0, 7.2, 0.35 * Math.PI, 1.65 * Math.PI, true); ctx.lineWidth = 2; ctx.strokeStyle = '#8a5cc0'; ctx.stroke(); // crescent cradle
    circle(ctx, 44, 0, 4.4 + 1.2 * flash); ctx.fillStyle = flash > 0.3 ? '#ffffff' : '#e0b8ff'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#6a2ea8'; ctx.stroke();
  }
}

// A small icon centred at (x, y); `size` is the box side in px (default 20).
export function drawWeaponIcon(ctx, id, x, y, size = 20, t = 0) {
  if (!WEAPONS[id]) return;
  const k = R(num(size, 20)) / 48;
  ctx.save();
  ctx.translate(num(x), num(y));
  ctx.scale(k, k);
  if (id === 'knives') {
    for (let i = -1; i <= 1; i++) { ctx.save(); ctx.rotate(i * 0.45 - 0.15); ctx.translate(-8, 0); shape(ctx, 'knives', t); ctx.restore(); }
  } else {
    ctx.rotate(id === 'hammer' ? -0.55 : -0.5);
    ctx.translate(id === 'minigun' ? -20 : -18, 0);
    shape(ctx, id, t);
  }
  ctx.restore();
}

// ---- held weapon ------------------------------------------------------------------------------
// Pose of the weapon for the fighter's state: { hx, hy (hand, local px), ang (rad, 0 = pointing forward, negative = up), flash, trail }
function pose(f, t) {
  const w = WEAPONS[f.weapon.id], spec = w.attack, st = num(f.stateTime);
  const br = Math.sin(num(t) * 3.2) * 0.8;
  const walk = f.state === 'walk' ? -Math.abs(Math.sin(num(t) * 11)) * 1.6 : 0;
  const p = { hx: 13, hy: -27 + br + walk, ang: f.weapon.id === 'staff' ? -1.35 : f.weapon.id === 'sword' ? -1.05 : f.weapon.id === 'hammer' ? -0.75 : -0.05, flash: 0, trail: null };
  if (f.weapon.id === 'minigun') p.ang = 0.05;
  if (f.state !== 'punch') return p;
  const u = clamp(st / spec.duration);
  p.hx = 13 + 9 * Math.sin(u * Math.PI); p.hy -= 3 * Math.sin(u * Math.PI);
  if (f.weapon.id === 'sword') {
    const e = ease(st / spec.activeTo);
    p.ang = lerp(-2.0, 0.55, e) * (st < spec.activeTo ? 1 : 1) + (st >= spec.activeTo ? lerp(0, -1.6, ease((st - spec.activeTo) / (spec.duration - spec.activeTo))) : 0);
    if (st >= spec.activeFrom && st < spec.activeTo + 0.06) p.trail = { r: 40, a0: -1.7, a1: 0.5, k: 1 - clamp((st - spec.activeFrom) / 0.2) };
  } else if (f.weapon.id === 'hammer') {
    if (st < spec.activeFrom) p.ang = lerp(-0.75, -2.7, ease(st / spec.activeFrom));           // wind up overhead
    else { const e = ease((st - spec.activeFrom) / (spec.activeTo - spec.activeFrom)); p.ang = lerp(-2.7, 1.1, e) + (st >= spec.activeTo ? lerp(0, -1.4, ease((st - spec.activeTo) / (spec.duration - spec.activeTo))) : 0); }
    p.hy -= st < spec.activeFrom ? 8 * ease(st / spec.activeFrom) : 8 * (1 - ease((st - spec.activeFrom) / 0.1));
    if (st >= spec.activeFrom && st < spec.activeTo + 0.12) p.trail = { r: 42, a0: -2.6, a1: 1.1, k: 1 - clamp((st - spec.activeFrom) / 0.22) };
  } else if (f.weapon.id === 'minigun') {
    p.flash = clamp(1 - (st % spec.duration) / (spec.duration * 0.7)); p.hx -= 3 * p.flash; p.ang = 0.02;
  } else if (f.weapon.id === 'knives') {
    p.ang = lerp(-1.3, 0.1, ease(st / 0.12));
  } else if (f.weapon.id === 'staff') {
    p.flash = clamp(1 - st / 0.3); p.ang = lerp(-1.35, -0.45, ease(st / 0.1));
  }
  return p;
}

export function drawHeldWeapon(ctx, f, t = 0) {
  if (!f || !f.weapon || !WEAPONS[f.weapon.id]) return;
  const alive = f.alive !== false;
  if (!alive || f.state === 'down') return;
  t = num(t);
  if (num(f.invuln) > 0 && Math.floor(t / 0.08) % 2 === 0) return; // blinks with the hero
  const p = pose(f, t);
  ctx.save();
  ctx.translate(num(f.x), num(f.y));
  ctx.scale(f.facing === -1 ? -1 : 1, 1);
  ctx.translate(p.hx, p.hy);
  if (p.trail) { // slash arc
    const a = clamp(p.trail.k);
    ctx.save(); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-4, 0, R(p.trail.r), p.trail.a0, p.trail.a1);
    ctx.strokeStyle = hex('#ffffff', 0.8 * a); ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = hex(colorsOf(f.weapon.id).glow, 0.8 * a); ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  ctx.rotate(p.ang);
  shape(ctx, f.weapon.id, t, { flash: p.flash });
  ctx.restore();
}

// ---- projectiles --------------------------------------------------------------------------------
// p = { kind: 'bullet'|'knife'|'bolt', x, y (lane), vx, id }. Drawn ~34 px above the lane (chest height).
export function drawProjectile(ctx, p, t = 0) {
  if (!p) return;
  t = num(t);
  const dir = num(p.vx) < 0 ? -1 : 1, x = num(p.x), y = num(p.y) - 34;
  const seed = parseInt(String(p.id).replace(/\D/g, ''), 10) || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  if (p.kind === 'bullet') {
    const g = ctx.createLinearGradient(-26, 0, 0, 0);
    g.addColorStop(0, 'rgba(255,170,40,0)'); g.addColorStop(1, 'rgba(255,230,120,0.95)');
    ctx.fillStyle = g; poly(ctx, [-26, -0.6, 0, -1.8, 0, 1.8, -26, 0.6]); ctx.fill();
    circle(ctx, 1, 0, 2.6); ctx.fillStyle = '#fff6c8'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#ff9a1f'; ctx.stroke();
  } else if (p.kind === 'knife') {
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(0, 0); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(190,235,255,0.5)'; ctx.stroke();
    ctx.rotate(t * 24 + seed);
    ctx.translate(-8, 0); ctx.scale(0.55, 0.55); shape(ctx, 'knives', t);
  } else if (p.kind === 'bolt') {
    const flick = Math.floor(t * 30);
    glow(ctx, 0, 0, 20, '#a64dff', 0.65);
    for (let i = 0; i < 2; i++) bolt(ctx, -4, 0, -34 - i * 8, (hash(seed + flick + i) - 0.5) * 8, seed + flick * 3 + i * 11, 8, i ? 'rgba(210,150,255,0.7)' : 'rgba(255,255,255,0.85)', i ? 1.6 : 1.1);
    circle(ctx, 0, 0, 6 + Math.sin(t * 30) * 0.8); ctx.fillStyle = '#e8c8ff'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = '#7a2ed0'; ctx.stroke();
    circle(ctx, 0, 0, 2.8); ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  ctx.restore();
}

// ---- weapon chest -------------------------------------------------------------------------------
// chest = { x, y, opened, hidden, near, weaponId }. Steel and red (the power chest is wood and gold).
export function drawWeaponChest(ctx, chest, t = 0) {
  t = num(t);
  const opened = !!chest.opened, hidden = chest.hidden === true, near = !!chest.near && !opened;
  const col = colorsOf(chest.weaponId === 'staff' ? 'staff' : 'sword');
  const staff = chest.weaponId === 'staff';
  ctx.save();
  ctx.translate(num(chest.x), num(chest.y));
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 5, 0, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  const steel = staff ? '#6d5a8a' : '#8793a3', dark = staff ? '#3a2a55' : '#4a5361', trim = staff ? '#a64dff' : '#cc3a33';
  if (opened) {
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.2, len = 38 + 10 * Math.sin(t * 4 + i * 1.3), w = 0.07;
      ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(Math.cos(a - w) * len, -16 + Math.sin(a - w) * len); ctx.lineTo(Math.cos(a + w) * len, -16 + Math.sin(a + w) * len); ctx.closePath();
      ctx.fillStyle = hex(col.glow, 0.25 + 0.1 * Math.sin(t * 5 + i)); ctx.fill();
    }
  }
  if (near) { // a hero is within punch reach: strong pulsing halo
    const pulse = 0.5 + 0.5 * Math.sin(t * 8);
    glow(ctx, 0, -12, 34 + 6 * pulse, '#ffffff', 0.5 + 0.3 * pulse);
    glow(ctx, 0, -12, 26 + 4 * pulse, trim, 0.55 + 0.25 * pulse);
  } else if (!hidden && !opened) glow(ctx, 0, -10, 24, trim, 0.18 + 0.1 * (0.5 + 0.5 * Math.sin(t * 3.2)));
  const lid = (dy) => {
    ctx.save(); ctx.translate(0, dy);
    ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(-15, -4); ctx.quadraticCurveTo(-15, -13, 0, -13); ctx.quadraticCurveTo(15, -13, 15, -4); ctx.lineTo(15, 0); ctx.closePath();
    ctx.fillStyle = steel; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#1a1420'; ctx.stroke();
    for (const bx of [-9, 6]) box(ctx, bx, -12.2, 3.6, 12.2, trim);
    ctx.restore();
  };
  if (opened) { ctx.save(); ctx.translate(-15, -15); ctx.rotate(-1.9); ctx.translate(15, 0); lid(0); ctx.restore(); }
  box(ctx, -15, -15, 30, 15, dark);
  for (const bx of [-10.5, 6.8]) box(ctx, bx, -15, 3.6, 15, trim);
  for (const cx of [-12, 12]) { circle(ctx, cx, -3, 1.6); ctx.fillStyle = '#d9e2ec'; ctx.fill(); }
  if (opened) {
    ctx.beginPath(); ctx.ellipse(0, -15, 13.5, 3.2, 0, 0, TAU); ctx.fillStyle = '#1b1218'; ctx.fill();
    glow(ctx, 0, -20, 18 + 2 * Math.sin(t * 6), col.glow, 0.5);
    for (let i = 0; i < 6; i++) { const ph = (t * 1.6 + i * 0.37) % 1, a = Math.sin(ph * Math.PI); star4(ctx, -22 + i * 8.8 + Math.sin(t + i) * 2, -18 - ph * 30, 2.5 + 3 * a, '#ffffff', a); }
  } else {
    lid(-15);
    box(ctx, -3.4, -18.4, 6.8, 7.6, '#c8d2de'); circle(ctx, 0, -15.6, 1.3); ctx.fillStyle = '#1a1420'; ctx.fill();
    if (!hidden) { const g = 0.5 + 0.5 * Math.sin(t * 3.2); star4(ctx, -10 + 20 * ((t * 0.7) % 1), -12, 3 + 2.5 * g, '#ffffff', 0.45 + 0.4 * g); }
    else if ((t % 4.3) < 0.28) { const a = Math.sin(((t % 4.3) / 0.28) * Math.PI); star4(ctx, 8, -11, 1.8 * a + 0.4, '#ffffff', 0.7 * a); }
  }
  ctx.restore();
}

// ---- the secret cache ---------------------------------------------------------------------------
// cache = { x, y, revealed, opened, near }. A teal steel crate with crossed swords on the lid (the weapon chest is red steel, the
// power chest wood and gold). Not drawn until revealed. Opened (this run, or a replay of a level already won with it found): the lid
// stands open on an empty, dark inside with no sparkle.
export function drawCache(ctx, cache, t = 0) {
  if (!cache || cache.revealed !== true) return;
  t = num(t);
  const opened = !!cache.opened, near = !!cache.near && !opened;
  const steel = '#6f8f9c', dark = '#34505c', trim = '#7fe0ff', plank = '#42606c';
  ctx.save();
  ctx.translate(num(cache.x), num(cache.y));
  ctx.beginPath(); ctx.ellipse(0, 0, 24, 5.5, 0, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  if (near) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 8);
    glow(ctx, 0, -12, 36 + 6 * pulse, '#ffffff', 0.45 + 0.3 * pulse);
    glow(ctx, 0, -12, 28 + 4 * pulse, trim, 0.5 + 0.25 * pulse);
  } else if (!opened) glow(ctx, 0, -10, 26, trim, 0.16 + 0.1 * (0.5 + 0.5 * Math.sin(t * 3.2)));
  const lid = (dy) => {
    ctx.save(); ctx.translate(0, dy);
    box(ctx, -18, -7, 36, 7, plank);
    box(ctx, -18, -7, 4, 7, steel); box(ctx, 14, -7, 4, 7, steel);
    ctx.restore();
  };
  if (opened) { ctx.save(); ctx.translate(-18, -17); ctx.rotate(-1.75); ctx.translate(18, 0); lid(0); ctx.restore(); }
  box(ctx, -17, -17, 34, 17, dark);
  for (const y of [-11.5, -5.5]) { ctx.beginPath(); ctx.moveTo(-16.5, y); ctx.lineTo(16.5, y); ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(10,20,26,0.55)'; ctx.stroke(); }
  for (const bx of [-17, 13.2]) box(ctx, bx, -17, 3.8, 17, steel);
  for (const cx of [-15, 15]) { circle(ctx, cx, -3, 1.4); ctx.fillStyle = '#d9e2ec'; ctx.fill(); }
  if (opened) {
    ctx.beginPath(); ctx.ellipse(0, -17, 15, 3, 0, 0, TAU); ctx.fillStyle = '#10181c'; ctx.fill();
  } else {
    lid(-17);
    // crossed swords on the lid
    ctx.save(); ctx.translate(0, -20.5); ctx.lineCap = 'round';
    for (const k of [-1, 1]) {
      ctx.save(); ctx.rotate(k * 0.62);
      ctx.beginPath(); ctx.moveTo(0, -5.5); ctx.lineTo(0, 4); ctx.lineWidth = 2.2; ctx.strokeStyle = '#e9f2f8'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2.6, 2.2); ctx.lineTo(2.6, 2.2); ctx.lineWidth = 1.5; ctx.strokeStyle = '#f2c14e'; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    const g = 0.5 + 0.5 * Math.sin(t * 3.2);
    star4(ctx, -12 + 24 * ((t * 0.6) % 1), -14, 2.6 + 2 * g, '#ffffff', 0.4 + 0.4 * g);
  }
  ctx.restore();
}

// fx = { x, y, age } in world space: the discovery glow (call inside the camera translate). A ring and a few sparkles; with reduced
// motion just one quiet glow that fades.
export function drawCacheReveal(ctx, fx, opts) {
  const age = num(fx?.age, -1), dur = 1.4;
  if (!(age >= 0 && age <= dur)) return;
  const k = age / dur, reduced = !!opts?.reduced;
  ctx.save();
  ctx.translate(num(fx.x), num(fx.y) - 14);
  glow(ctx, 0, 0, 34, '#7fe0ff', 0.55 * (1 - k));
  if (!reduced) {
    const e = 1 - (1 - k) * (1 - k);
    ctx.beginPath(); ctx.arc(0, 0, R(6 + 36 * e), 0, TAU); ctx.lineWidth = 2.5 * (1 - k) + 0.4; ctx.strokeStyle = hex('#7fe0ff', 1 - k); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + hash(i) * 0.5, d = (8 + 34 * e) * (0.6 + 0.6 * hash(i + 9));
      star4(ctx, Math.cos(a) * d, Math.sin(a) * d - 8 * e, 2 + 3.5 * (1 - k) * hash(i + 3), i % 2 ? '#ffffff' : '#7fe0ff', 1 - k);
    }
  }
  ctx.restore();
}

// ---- pickup flourish ----------------------------------------------------------------------------
// fx = { weaponId, x, y (world, the chest), age, duration }. Sparkle burst at the chest (world space; call inside the camera translate).
export function drawWeaponBurst(ctx, fx, opts) {
  const age = num(fx?.age, -1), dur = num(fx?.duration, WEAPON_FX_TIME.default);
  const burst = fx?.weaponId === 'staff' ? 1.1 : 0.7;
  if (!(age >= 0 && age <= burst)) return;
  const reduced = !!opts?.reduced, k = age / burst, e = 1 - (1 - k) * (1 - k), c = colorsOf(fx.weaponId);
  const n = reduced ? 4 : fx.weaponId === 'staff' ? 16 : 10;
  ctx.save();
  ctx.translate(num(fx.x), num(fx.y) - 18);
  ctx.beginPath(); ctx.arc(0, 0, R(8 + 44 * e), 0, TAU); ctx.lineWidth = 3 * (1 - k) + 0.5; ctx.strokeStyle = hex(c.main, 1 - k); ctx.stroke();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(i) * 0.4, d = (12 + 46 * e) * (0.6 + 0.6 * hash(i + 9));
    star4(ctx, Math.cos(a) * d, Math.sin(a) * d - 8 * e, 2 + 4 * (1 - k) * hash(i + 3), i % 2 ? c.main : c.glow, 1 - k);
  }
  if (fx.weaponId === 'staff' && !reduced) for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3, fl = Math.floor(age * 24);
    bolt(ctx, 0, 0, Math.cos(a) * (50 + 30 * e), Math.sin(a) * (50 + 30 * e) - 10, i * 13 + fl * 5, 14, hex('#e8c8ff', 1 - k), 2);
  }
  ctx.restore();
  void dur;
}

// Screen-space banner: weapon icon + name, pops in, holds, fades. The staff adds a purple flash, vignette and lightning.
export function drawWeaponPickupBanner(ctx, weaponId, age, opts) {
  const w = WEAPONS[weaponId];
  age = num(age, -1);
  const dur = WEAPON_FX_TIME[weaponId] ?? WEAPON_FX_TIME.default;
  if (!w || !(age >= 0 && age <= dur)) return;
  const reduced = !!opts?.reduced, staff = weaponId === 'staff', c = colorsOf(weaponId);
  const inK = clamp(age / 0.18), outK = clamp((dur - age) / 0.3), a = Math.min(outK, 1);
  const pop = reduced ? 1 : 1 + 0.35 * (1 - ease(inK)) * (1 - inK);
  ctx.save();
  ctx.globalAlpha = a;
  if (staff) {
    const v = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 420);
    v.addColorStop(0, 'rgba(70,10,120,0)'); v.addColorStop(1, 'rgba(120,30,200,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    if (!reduced && age < 0.15) { ctx.globalAlpha = a * (1 - age / 0.15) * 0.6; ctx.fillStyle = '#e8c8ff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = a; }
    if (!reduced) for (let i = 0; i < 5; i++) {
      const fl = Math.floor(age * 18), x = 60 + i * 130 + (hash(i + fl) - 0.5) * 40;
      if (hash(i * 5 + fl) < 0.45) bolt(ctx, x, 0, x + (hash(fl + i * 3) - 0.5) * 120, 150, i * 31 + fl, 26, hex('#e8c8ff', 0.85), 2.4);
    }
  }
  ctx.translate(W / 2, (staff ? 96 : 84) + num(opts?.dy)); // dy stacks a second banner under the first
  ctx.scale(pop, pop);
  const bw = staff ? 310 : 260, bh = 46;
  ctx.beginPath(); ctx.rect(-bw / 2, -bh / 2, bw, bh);
  ctx.fillStyle = staff ? 'rgba(30,8,52,0.88)' : 'rgba(15,23,34,0.85)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = c.glow; ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = hex('#ffffff', 0.7); ctx.strokeRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6);
  drawWeaponIcon(ctx, weaponId, -bw / 2 + 32, 0, 36, age);
  ctx.font = `900 ${staff ? 24 : 22}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = '#1a1420';
  const label = WEAPON_NAMES[weaponId] ?? `${w.name.toUpperCase()}!`, tx = 14;
  ctx.strokeText(label, tx, 1); ctx.fillStyle = c.main; ctx.fillText(label, tx, 1);
  ctx.restore();
}
