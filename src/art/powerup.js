// "You got a super power!" celebration + persistent power auras for Super Fighting Bros.
// Canvas 2D only. The celebration is drawn in SCREEN space (640x360); auras in WORLD space (x = centre, y = feet).
// Deterministic: hash-based particles, no Math.random. Every draw is save/restore balanced.
export const ART_POWERUP_VERSION = 1;

const W = 640, H = 360, TAU = Math.PI * 2;
const DURATION = 2.6;
const FONT = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';

export const POWER_FX = {
  fire: { id: 'fire', title: 'FIRE POWER!', tagline: 'Punches and kicks hit 75% harder',
    colors: { core: '#ffe27a', glow: '#ff7a1a', dark: '#6a1408' }, duration: 20 },
  shield: { id: 'shield', title: 'SHIELD POWER!', tagline: 'Nothing can hurt you',
    colors: { core: '#c4f1ff', glow: '#4fb8ff', dark: '#0d3a66' }, duration: 20 },
  speed: { id: 'speed', title: 'SPEED POWER!', tagline: 'Move 50% faster',
    colors: { core: '#d2ffe4', glow: '#34f08e', dark: '#0b4a2e' }, duration: 20 },
};

// ---- helpers -----------------------------------------------------------------------------------
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, a = 0, b = 1) => { v = num(v, a); return v < a ? a : v > b ? b : v; };
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => { k = clamp(k); return 1 - (1 - k) * (1 - k) * (1 - k); };
const easeOutBack = (k) => { k = clamp(k); const c1 = 2.2, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
const hash = (i, salt = 0) => { let h = (Math.imul(i + 1, 374761393) ^ Math.imul(salt + 7, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgba = (hex, a) => { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${clamp(a).toFixed(3)})`; };
const fx = (id) => POWER_FX[id] || POWER_FX.fire;
const R = (r) => Math.max(0.01, num(r, 0.01));

function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(num(x), num(y), R(r), 0, TAU); }
function radial(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(num(x), num(y), Math.max(0, num(r0)), num(x), num(y), R(r1));
  for (const [o, c] of stops) g.addColorStop(clamp(o), c);
  return g;
}
function roundRect(ctx, x, y, w, h, r) {
  w = Math.max(1, w); h = Math.max(1, h); r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function hexPath(ctx, cx, cy, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = rot + (i * TAU) / 6; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.closePath();
}
function iconPath(ctx, id, cx, cy, s) {
  ctx.beginPath();
  if (id === 'fire') {
    ctx.moveTo(cx, cy - s); ctx.bezierCurveTo(cx + s * 0.2, cy - s * 0.5, cx + s * 0.9, cy - s * 0.1, cx + s * 0.7, cy + s * 0.4);
    ctx.bezierCurveTo(cx + s * 0.55, cy + s * 0.9, cx - s * 0.55, cy + s * 0.9, cx - s * 0.7, cy + s * 0.35);
    ctx.bezierCurveTo(cx - s * 0.8, cy - s * 0.1, cx - s * 0.2, cy - s * 0.2, cx, cy - s);
  } else if (id === 'shield') {
    ctx.moveTo(cx - s * 0.8, cy - s * 0.8); ctx.lineTo(cx + s * 0.8, cy - s * 0.8); ctx.lineTo(cx + s * 0.8, cy + s * 0.05);
    ctx.quadraticCurveTo(cx + s * 0.7, cy + s * 0.7, cx, cy + s); ctx.quadraticCurveTo(cx - s * 0.7, cy + s * 0.7, cx - s * 0.8, cy + s * 0.05);
  } else {
    ctx.moveTo(cx + s * 0.25, cy - s); ctx.lineTo(cx - s * 0.65, cy + s * 0.15); ctx.lineTo(cx - s * 0.05, cy + s * 0.15);
    ctx.lineTo(cx - s * 0.3, cy + s); ctx.lineTo(cx + s * 0.7, cy - s * 0.2); ctx.lineTo(cx + s * 0.05, cy - s * 0.2);
  }
  ctx.closePath();
}

// ---- state -------------------------------------------------------------------------------------
export function createPowerCelebration({ powerId = 'fire', playerId = 'p1', x = null, y = null } = {}) {
  return { powerId, playerId, x: Number.isFinite(x) ? x : null, y: Number.isFinite(y) ? y : null, age: 0, duration: DURATION, done: false };
}
export function stepPowerCelebration(c, dt) {
  if (!c) return c;
  c.age += clamp(dt, 0, 0.1);
  if (c.age >= c.duration) c.done = true;
  return c;
}
export function screenShakeOffset(c, opts) {
  if (opts?.reduced || !c || !(c.age >= 0) || c.age >= 0.5) return { x: 0, y: 0 };
  const k = 1 - c.age / 0.5, step = Math.floor(c.age * 60);
  return { x: (hash(step, 1) - 0.5) * 2 * 7 * k * k, y: (hash(step, 2) - 0.5) * 2 * 7 * k * k };
}

// ---- layers ------------------------------------------------------------------------------------
function layerSunburst(ctx, fxd, age, env, reduced) {
  const a = env * 0.5;
  if (a <= 0.005) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const cx = W / 2, cy = 150, n = 20, rot = age * (reduced ? 0.1375 : 0.55), len = 520;
  ctx.fillStyle = radial(ctx, cx, cy, 10, len, [[0, rgba(fxd.colors.core, a)], [0.4, rgba(fxd.colors.glow, a * 0.65)], [1, rgba(fxd.colors.glow, 0)]]);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = rot + (i * TAU) / n, half = (TAU / n) * (0.2 + 0.16 * hash(i, 3));
    ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a0 - half) * len, cy + Math.sin(a0 - half) * len); ctx.lineTo(cx + Math.cos(a0 + half) * len, cy + Math.sin(a0 + half) * len); ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}
function layerVignette(ctx, fxd, env) {
  ctx.save();
  ctx.fillStyle = radial(ctx, W / 2, H / 2, 90, 420, [[0, rgba(fxd.colors.dark, 0)], [0.6, rgba(fxd.colors.dark, 0.35 * env)], [1, rgba(fxd.colors.glow, 0.7 * env)]]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
function layerFlash(ctx, fxd, age, reduced) {
  if (age >= 0.12 || (reduced && age < 1 / 60)) return;
  const k = 1 - age / 0.12, cap = reduced ? 0.3 : 0.95;
  ctx.save(); ctx.globalAlpha = clamp(k * cap);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(k * (reduced ? 0.15 : 0.5));
  ctx.fillStyle = fxd.colors.core; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
function layerRings(ctx, fxd, age, ox, oy) {
  if (age > 0.9) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const t = (age - i * 0.08) / 0.5;
    if (t <= 0 || t >= 1) continue;
    const r = 18 + easeOut(t) * (330 + i * 90), fade = 1 - t;
    ctx.lineWidth = Math.max(1, (16 - i * 3) * fade + 2);
    ctx.strokeStyle = rgba(fxd.colors.glow, 0.9 * fade); circle(ctx, ox, oy, r); ctx.stroke();
    ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.4); ctx.strokeStyle = rgba(fxd.colors.core, fade); circle(ctx, ox, oy, r); ctx.stroke();
    ctx.fillStyle = radial(ctx, ox, oy, r * 0.6, r, [[0, rgba(fxd.colors.glow, 0)], [1, rgba(fxd.colors.glow, 0.25 * fade)]]);
    circle(ctx, ox, oy, r); ctx.fill();
  }
  // core burst
  if (age < 0.4) { const k = 1 - age / 0.4; ctx.fillStyle = radial(ctx, ox, oy, 0, 140 * (1 + age), [[0, rgba('#ffffff', k)], [0.35, rgba(fxd.colors.core, k * 0.8)], [1, rgba(fxd.colors.glow, 0)]]); circle(ctx, ox, oy, 140 * (1 + age)); ctx.fill(); }
  ctx.restore();
}

const NPART = 104;
function layerParticles(ctx, fxd, id, age, ox, oy, env) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const c = fxd.colors;
  for (let i = 0; i < NPART; i++) {
    const delay = hash(i, 11) * 0.35, life = 1.3 + hash(i, 12) * 1.2, t = (age - delay) / life;
    if (t <= 0 || t >= 1) continue;
    const ang = hash(i, 13) * TAU, sp = 120 + hash(i, 14) * 380, a = (1 - t) * (1 - t * 0.5) * env;
    const d = (1 - Math.pow(1 - clamp(t * 1.4), 2)) * sp * life * 0.6;
    let x = ox + Math.cos(ang) * d, y = oy + Math.sin(ang) * d * 0.75;
    const sz = 2 + hash(i, 15) * 4;
    if (id === 'fire') {
      y -= t * t * 160 + t * 40; x += Math.sin(age * 6 + i) * 6 * t;
      if (i % 4 === 0) { // flame tongue
        const h = (22 + hash(i, 16) * 26) * (1 - t * 0.6), w = 6 + hash(i, 17) * 6;
        ctx.fillStyle = rgba(i % 8 === 0 ? c.core : c.glow, a * 0.85);
        ctx.beginPath(); ctx.moveTo(x, y - h); ctx.quadraticCurveTo(x + w, y - h * 0.2, x, y + h * 0.3); ctx.quadraticCurveTo(x - w, y - h * 0.2, x, y - h); ctx.fill();
      } else { ctx.fillStyle = rgba(i % 3 ? c.glow : c.core, a); circle(ctx, x, y, sz * 1.3 * (1 - t * 0.5)); ctx.fill(); }
    } else if (id === 'shield') {
      const rot = hash(i, 18) * TAU + age * (2 + hash(i, 19) * 3);
      if (i % 3 === 0) {
        ctx.fillStyle = rgba(c.glow, a * 0.4); ctx.strokeStyle = rgba(c.core, a); ctx.lineWidth = 1.5;
        hexPath(ctx, x, y, sz * 2.4 + 3, rot); ctx.fill(); ctx.stroke();
      } else { ctx.fillStyle = rgba(c.core, a); circle(ctx, x, y, sz * 0.6); ctx.fill(); }
    } else {
      // speed: streaks fly sideways across the whole screen, plus zigzag bolts
      const dir = i % 2 ? 1 : -1, yy = 20 + hash(i, 20) * (H - 40);
      if (i % 5 === 0) {
        const bx = ox + dir * d * 1.1, len = 50 + hash(i, 21) * 50; let px = bx, py = oy + (hash(i, 22) - 0.5) * 220;
        ctx.strokeStyle = rgba(c.core, a); ctx.lineWidth = 2.2; ctx.lineJoin = 'miter'; ctx.beginPath(); ctx.moveTo(px, py);
        for (let k = 1; k <= 5; k++) { px += (len / 5) * dir; py += (hash(i * 7 + k, 23) - 0.5) * 34; ctx.lineTo(px, py); }
        ctx.stroke();
      } else {
        const sx = ox + dir * (30 + t * 700 * (0.5 + hash(i, 24))), len = 30 + hash(i, 25) * 90;
        ctx.fillStyle = rgba(i % 3 ? c.glow : c.core, a * 0.9); ctx.fillRect(sx - (dir > 0 ? len : 0), yy, len, 1.5 + hash(i, 26) * 2);
      }
    }
  }
  if (id === 'shield') { // ring of light
    const rt = clamp((age - 0.05) / 0.9);
    if (rt > 0 && rt < 1) { ctx.lineWidth = 5 * (1 - rt) + 1; ctx.strokeStyle = rgba(c.core, (1 - rt) * env); ctx.beginPath(); ctx.ellipse(ox, oy, 60 + rt * 280, (60 + rt * 280) * 0.45, 0, 0, TAU); ctx.stroke(); }
  }
  ctx.restore();
}

function layerBadge(ctx, fxd, id, age, a) {
  const pulse = 1 + Math.sin(age * 9) * 0.1, cx = W / 2, cy = 40;
  ctx.save(); ctx.globalAlpha = clamp(a);
  roundRect(ctx, cx - 62, cy - 15, 124, 30, 15); ctx.fillStyle = '#0f1722'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = fxd.colors.glow; ctx.stroke();
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(fxd.colors.glow, 0.35 * pulse);
  circle(ctx, cx - 40, cy, 14 * pulse); ctx.fill(); ctx.restore();
  iconPath(ctx, id, cx - 40, cy, 9 * pulse); ctx.fillStyle = fxd.colors.core; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = fxd.colors.dark; ctx.stroke();
  ctx.font = `900 14px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#e8eef5';
  ctx.fillText('POWER UP', cx - 22, cy + 1, 80);
  ctx.restore();
}

function layerTitle(ctx, fxd, id, age, dur) {
  const slam = clamp(age / 0.3), exit = clamp((age - (dur - 0.55)) / 0.55);
  let s = lerp(3, 1, easeOutBack(slam)); if (slam >= 1) s = 1;
  const a = clamp(Math.min(age / 0.06, 1) * (1 - exit)), slide = exit * exit * -60;
  const cx = W / 2, cy = 150 + slide;
  const pop = age < 0.3 ? 0 : Math.max(0, 1 - (age - 0.3) / 0.5) * 0.06 + Math.sin(Math.max(0, age - 0.8) * 3.2) * 0.012;
  layerBadge(ctx, fxd, id, age, a * clamp((age - 0.15) / 0.15));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy); ctx.scale(Math.max(0.05, s + pop), Math.max(0.05, s + pop));
  ctx.transform(1, 0, -0.18, 1, 0, 0); // heavy italic slant
  ctx.font = `900 56px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const t = fxd.title, MW = 560;
  // coloured outer glow
  ctx.save(); ctx.shadowColor = fxd.colors.glow; ctx.shadowBlur = 26 + Math.sin(age * 8) * 6; ctx.lineWidth = 14; ctx.strokeStyle = rgba(fxd.colors.glow, 0.85);
  ctx.strokeText(t, 0, 0, MW); ctx.restore();
  ctx.lineWidth = 11; ctx.strokeStyle = '#05080d'; ctx.strokeText(t, 0, 0, MW);          // thick dark outline
  ctx.lineWidth = 5; ctx.strokeStyle = fxd.colors.dark; ctx.strokeText(t, 0, 0, MW);
  const g = ctx.createLinearGradient(0, -30, 0, 30);                                       // steel body
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#cdd7e2'); g.addColorStop(0.5, '#6f7d8d'); g.addColorStop(1, '#d4dde7');
  ctx.fillStyle = g; ctx.fillText(t, 0, 0, MW);
  ctx.save(); ctx.beginPath(); ctx.rect(-320, -30, 640, 22); ctx.clip();                  // top bevel highlight
  ctx.fillStyle = rgba(fxd.colors.core, 0.55); ctx.fillText(t, 0, -1, MW); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(-320, 12, 640, 22); ctx.clip();                    // bottom colour bounce
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(fxd.colors.glow, 0.45); ctx.fillText(t, 0, 0, MW); ctx.restore();
  ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.strokeText(t, 0, -1, MW);
  // glint sweep
  const gk = clamp((age - 0.5) / 0.5);
  if (gk > 0 && gk < 1) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(-300 + gk * 600, -34, 22, 68); ctx.restore(); }
  ctx.restore();
  // tagline pill
  const ta = clamp((age - 0.35) / 0.25) * (1 - exit), tw = Math.min(420, fxd.tagline.length * 8.6 + 40), ty = 205 + slide * 0.5 + (1 - easeOut((age - 0.35) / 0.25)) * 14;
  ctx.save(); ctx.globalAlpha = clamp(ta);
  roundRect(ctx, cx - tw / 2, ty - 15, tw, 30, 15);
  const pg = ctx.createLinearGradient(0, ty - 15, 0, ty + 15); pg.addColorStop(0, '#1b2634'); pg.addColorStop(1, '#0f1722');
  ctx.fillStyle = pg; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = fxd.colors.glow; ctx.stroke();
  ctx.font = `700 16px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#e8eef5'; ctx.fillText(fxd.tagline, cx, ty + 1, tw - 24);
  ctx.restore();
}

function layerWipe(ctx, fxd, age, dur) {
  const k = (age - (dur - 0.3)) / 0.3;
  if (k <= 0 || k >= 1) return;
  const r = 40 + easeOut(k) * 520;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 26 * (1 - k) + 2; ctx.strokeStyle = rgba(fxd.colors.glow, 0.7 * (1 - k)); circle(ctx, W / 2, 160, r); ctx.stroke();
  ctx.restore();
}

// ---- celebration -------------------------------------------------------------------------------
export function drawPowerCelebration(ctx, c, opts) {
  const dur = c && c.duration > 0 ? c.duration : DURATION, reduced = !!opts?.reduced;
  if (!c || c.done || !(c.age >= 0) || c.age >= dur) return;
  const fxd = fx(c.powerId), id = fxd.id, age = c.age;
  const ox = c.x === null || c.x === undefined ? W / 2 : num(c.x, W / 2), oy = c.y === null || c.y === undefined ? 170 : num(c.y, 170);
  const fadeIn = clamp(age / 0.3), fadeOut = clamp((dur - age) / 0.6);
  const bright = age < 1.2 ? 1 : lerp(1, 0.45, clamp((age - 1.2) / 0.6));
  const env = fadeIn * fadeOut;
  const sh = screenShakeOffset(c, opts);
  ctx.save();
  ctx.translate(sh.x, sh.y);
  layerVignette(ctx, fxd, env);
  layerSunburst(ctx, fxd, age, env * bright, reduced);
  layerRings(ctx, fxd, age, ox, oy);
  layerParticles(ctx, fxd, id, age, ox, oy, bright * clamp(fadeOut + 0.2));
  layerTitle(ctx, fxd, id, age, dur);
  layerFlash(ctx, fxd, age, reduced);
  layerWipe(ctx, fxd, age, dur);
  ctx.restore();
}

// ---- persistent auras (world space) ------------------------------------------------------------
const AURA_H = 34;   // approx half body height above the feet
function warnLevel(left, t, reduced) { // 0 normally; blinks 1/0.25 in the last 3 s (max 3 Hz, reduced: 2 Hz)
  if (!(left <= 3)) return 0;
  return Math.sin(t * (reduced ? 12 : left < 1 ? 18 : 14)) > 0 ? 1 : 0.25;
}
function auraFire(ctx, x, y, t, warn, reduced) {
  const cy = y - AURA_H;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = radial(ctx, x, cy, 8, 50, [[0, rgba('#ffd24a', 0.28 + warn * 0.2)], [1, rgba('#ff5a10', 0)]]);
  circle(ctx, x, cy, 50); ctx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + Math.sin(t * 2 + i) * 0.1, fl = 0.6 + 0.4 * Math.sin(t * 13 + i * 2.3), rx = x + Math.cos(a) * 24, base = y - 4 - (Math.sin(a) * -1 + 1) * 3;
    const h = (14 + 16 * fl) * (1 + warn * 0.5), yy = cy + Math.sin(a) * 34;
    ctx.fillStyle = rgba(i % 2 ? '#ff8a1e' : '#ffd24a', 0.55 + warn * 0.3);
    ctx.beginPath(); ctx.moveTo(rx - 4, Math.min(base, yy + 6)); ctx.quadraticCurveTo(rx + Math.cos(t * 9 + i) * 3, yy - h * 0.5, rx, yy - h); ctx.quadraticCurveTo(rx + 2, yy - h * 0.4, rx + 4, Math.min(base, yy + 6)); ctx.fill();
  }
  for (let i = 0; i < 8; i++) { // embers
    const p = (t * (0.7 + hash(i, 5) * 0.6) + hash(i, 6)) % 1;
    ctx.fillStyle = rgba('#ffe27a', (1 - p) * 0.9); circle(ctx, x + (hash(i, 7) - 0.5) * 44 + Math.sin(p * 9 + i) * 4, y - 8 - p * 70, 1.6 * (1 - p) + 0.6); ctx.fill();
  }
  ctx.restore();
}
function auraShield(ctx, x, y, t, warn, reduced) {
  const cy = y - AURA_H, r = 46;
  ctx.save();
  ctx.fillStyle = radial(ctx, x, cy, r * 0.55, r, [[0, rgba('#4fb8ff', 0.04)], [0.85, rgba('#4fb8ff', 0.2 + warn * 0.2)], [1, rgba('#c4f1ff', 0.5 + warn * 0.3)]]);
  circle(ctx, x, cy, r); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = rgba('#c4f1ff', 0.8); circle(ctx, x, cy, r); ctx.stroke();
  ctx.save(); circle(ctx, x, cy, r - 1); ctx.clip();   // hex-tile shimmer, sweeping diagonally
  const hr = 11, sweep = (t * 0.7) % 1;
  for (let row = -4; row <= 4; row++) for (let col = -4; col <= 4; col++) {
    const hx = x + col * hr * 1.73 + (row & 1 ? hr * 0.865 : 0), hy = cy + row * hr * 1.5;
    const dd = (hx - x + (hy - cy)) / (r * 2) + 0.5, glint = Math.max(0, 1 - Math.abs(dd - sweep) * 5);
    ctx.lineWidth = 1; ctx.strokeStyle = rgba('#c4f1ff', 0.1 + glint * 0.7 + warn * 0.2); hexPath(ctx, hx, hy, hr * 0.92, Math.PI / 6); ctx.stroke();
    if (glint > 0.2) { ctx.fillStyle = rgba('#ffffff', glint * 0.3); ctx.fill(); }
  }
  ctx.restore();
  ctx.restore();
}
function auraSpeed(ctx, x, y, t, warn, reduced) {
  const cy = y - AURA_H;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = radial(ctx, x, cy, 6, 46, [[0, rgba('#34f08e', 0.22 + warn * 0.2)], [1, rgba('#34f08e', 0)]]); circle(ctx, x, cy, 46); ctx.fill();
  for (let i = 0; i < 6; i++) { // trailing streaks
    const yy = y - 6 - i * 11 - hash(i, 3) * 4, p = (t * 3 + hash(i, 4)) % 1, len = 18 + hash(i, 5) * 18;
    ctx.fillStyle = rgba(i % 2 ? '#34f08e' : '#d2ffe4', 0.6 * (1 - p)); ctx.fillRect(x - 22 - p * 30 - len, yy, len, 2);
    ctx.fillRect(x + 22 + p * 30, yy, len, 2);
  }
  const step = Math.floor(t * (reduced ? 2 : 18)); // crackling bolts re-roll ~18 times a second
  ctx.lineWidth = 1.8 + warn; ctx.strokeStyle = rgba('#d2ffe4', 0.95); ctx.lineJoin = 'miter';
  for (let b = 0; b < 3; b++) {
    const a = hash(step * 3 + b, 8) * TAU; let px = x + Math.cos(a) * 14, py = cy + Math.sin(a) * 20;
    ctx.beginPath(); ctx.moveTo(px, py);
    for (let k = 1; k <= 4; k++) { px += Math.cos(a) * 9 + (hash(step * 17 + b * 5 + k, 9) - 0.5) * 12; py += Math.sin(a) * 9 + (hash(step * 13 + b * 7 + k, 10) - 0.5) * 12; ctx.lineTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
}
const AURAS = { fire: auraFire, shield: auraShield, speed: auraSpeed };

export function drawPowerAura(ctx, fighter, t = 0, opts) {
  const reduced = !!opts?.reduced;
  if (!fighter || !fighter.powers || fighter.alive === false) return;
  const x = num(fighter.x), y = num(fighter.y), tt = num(t);
  for (const id of ['shield', 'speed', 'fire']) {
    const left = fighter.powers[id];
    if (!(left > 0)) continue;
    const warn = warnLevel(left, tt, reduced), fade = clamp(left / 0.25); // soft fade as it ends
    ctx.save(); ctx.globalAlpha = clamp((left <= 3 ? 0.55 + 0.45 * warn : 1) * fade);
    AURAS[id](ctx, x, y, tt, warn, reduced);
    if (warn > 0.5) { // warning pulse: bright ring so the player sees the power is about to end
      ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 3; ctx.strokeStyle = rgba('#ffffff', 0.7);
      circle(ctx, x, y - AURA_H, 52 + Math.sin(tt * (reduced ? 6 : 12)) * 3); ctx.stroke();
    }
    ctx.restore();
  }
}
