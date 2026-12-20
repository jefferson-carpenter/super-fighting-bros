// Code-drawn characters for Super Fighting Bros: heroes, enemies, bosses, chest, hit spark.
// Canvas 2D only. The caller has already translated the ctx so world coordinates map to the screen
// (x = center, y = FEET, +y down). Everything here is a pure function of (entity, t): no Math.random.
import { ATTACKS } from '../combat.js';

export const ART_VERSION = 1;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const rgba = (r, g, b, a) => `rgba(${r},${g},${b},${clamp(a).toFixed(3)})`;
const OUTL = '#1a1420';

// ---- colour mixing (used for hurt flash, red telegraph, death dimming) -------------------------
const mixCache = new Map();
function hexRgb(h) {
  if (h.length === 4) return [parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), parseInt(h[3] + h[3], 16)];
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function mix(c, to, a) {
  const q = Math.round(a * 20) / 20;
  const key = `${c}|${to}|${q}`;
  let v = mixCache.get(key);
  if (v) return v;
  const A = hexRgb(c), B = hexRgb(to);
  const h = (i) => Math.round(lerp(A[i], B[i], q)).toString(16).padStart(2, '0');
  v = `#${h(0)}${h(1)}${h(2)}`;
  mixCache.set(key, v);
  return v;
}
let TINT = '#ffffff', TINTA = 0, OW = 1;     // current tint colour/amount and outline width (local units)
const C = (c) => (TINTA > 0.04 ? mix(c, TINT, TINTA) : c);
function setTint(c, a) { TINT = c; TINTA = clamp(a); }

// ---- shape helpers -----------------------------------------------------------------------------
function rr(ctx, x, y, w, h, r) {
  w = Math.max(0.01, w); h = Math.max(0.01, h);
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function polyPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}
function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  return [x0, y0, x1 - x0, y1 - y0];
}
// Fill the current path, shade it (lighter rim top/left, darker underside) and outline it.
function paint(ctx, fill, bx, by, bw, bh, stroke = true, shade = true) {
  ctx.fillStyle = C(fill);
  ctx.fill();
  if (shade && bw > 0) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.fillRect(bx, by + bh * 0.62, bw, bh * 0.42);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx, by, bw, bh * 0.15);
    ctx.fillRect(bx, by, bw * 0.16, bh);
    ctx.restore();
  }
  if (stroke) {
    ctx.strokeStyle = C(OUTL);
    ctx.lineWidth = OW;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}
function boxP(ctx, x, y, w, h, r, fill) { rr(ctx, x, y, w, h, r); paint(ctx, fill, x, y, w, h); }
function ellP(ctx, x, y, rx, ry, fill, rot = 0, shade = true) {
  rx = Math.max(0.05, rx); ry = Math.max(0.05, ry);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  paint(ctx, fill, x - rx, y - ry, rx * 2, ry * 2, true, shade);
}
function polyP(ctx, pts, fill, stroke = true) {
  polyPath(ctx, pts);
  const b = bbox(pts);
  paint(ctx, fill, b[0], b[1], b[2], b[3], stroke);
}
function flat(ctx, fill, alpha = 1) { ctx.globalAlpha = clamp(alpha); ctx.fillStyle = fill; ctx.fill(); ctx.globalAlpha = 1; }
function line(ctx, x1, y1, x2, y2, w, col) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.stroke();
}
function limb(ctx, x1, y1, x2, y2, w, fill) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = C(OUTL); ctx.lineWidth = w + OW * 2; ctx.stroke();
  ctx.strokeStyle = C(fill); ctx.lineWidth = w; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1 - w * 0.2, y1 - w * 0.2); ctx.lineTo(x2 - w * 0.2, y2 - w * 0.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = Math.max(OW * 0.7, w * 0.22); ctx.stroke();
}
// Two-bone limb. Angles are absolute, 0 = straight down, positive = toward +x (forward).
function limb2(ctx, ox, oy, l1, a1, l2, a2, w, fill, fill2 = fill) {
  const ex = ox + l1 * Math.sin(a1), ey = oy + l1 * Math.cos(a1);
  const hx = ex + l2 * Math.sin(a2), hy = ey + l2 * Math.cos(a2);
  limb(ctx, ox, oy, ex, ey, w, fill);
  limb(ctx, ex, ey, hx, hy, w * 0.92, fill2);
  return { ex, ey, hx, hy };
}
function star4(ctx, x, y, r, col, alpha) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r); ctx.closePath();
  flat(ctx, col, alpha);
}
function shadow(ctx, rx, ry, a = 0.28) {
  ctx.beginPath(); ctx.ellipse(0, 1, Math.max(1, rx), Math.max(0.5, ry), 0, 0, TAU);
  flat(ctx, '#000000', a);
}
function flame(ctx, x, y, s, t, i, alpha = 1) {
  const sw = Math.sin(t * 17 + i * 2.1) * s * 0.35, hh = s * (2 + 0.5 * Math.sin(t * 23 + i * 1.7));
  ctx.beginPath();
  ctx.moveTo(x - s * 0.7, y);
  ctx.quadraticCurveTo(x - s * 0.9, y - hh * 0.45, x + sw, y - hh);
  ctx.quadraticCurveTo(x + s * 0.9, y - hh * 0.45, x + s * 0.7, y);
  ctx.closePath();
  flat(ctx, '#ff9a1f', alpha);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.38, y);
  ctx.quadraticCurveTo(x - s * 0.45, y - hh * 0.3, x + sw * 0.6, y - hh * 0.62);
  ctx.quadraticCurveTo(x + s * 0.45, y - hh * 0.3, x + s * 0.38, y);
  ctx.closePath();
  flat(ctx, '#ffe066', alpha);
}
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ===============================================================================================
// HEROES
// ===============================================================================================
const PAL = {
  p1: { suit: '#d9333f', dark: '#8e1f2a', light: '#f06a72' },
  p2: { suit: '#2f6fd0', dark: '#1d4690', light: '#6fa3f0' },
};
const SKIN = '#f0c39a', GOLD = '#e8b830', GLOVE = '#f4f0e6', HAIR = '#2b2118';
const LEG1 = 13, LEG2 = 13;
const legExt = (l) => LEG1 * Math.cos(l[0]) + LEG2 * Math.cos(l[1]);

// Punch/kick extension curve using the real ATTACKS timings. Returns -0.6..1 (punch) or 0..1 (kick).
function strike(st, a, pull) {
  if (st < a.activeFrom) {
    if (pull) {
      const pt = Math.min(0.05, a.activeFrom * 0.6);
      return st < pt ? -0.6 * ease(st / pt) : lerp(-0.6, 1, ease((st - pt) / (a.activeFrom - pt)));
    }
    return 0; // kick chamber handled separately
  }
  if (st < a.activeTo) return 1;
  return 1 - ease((st - a.activeTo) / (a.duration - a.activeTo));
}

function fighterPose(f, t) {
  const st = num(f.stateTime);
  const br = Math.sin(t * 3.2);
  const p = {
    lean: 0.04, ox: 0, bob: br * 0.8, face: 'normal', cape: 0.2, flash: 0, arc: null,
    armF: [0.45 + br * 0.05, 2.4], armB: [-0.35, 2.0 - br * 0.06],
    legF: [0.3, 0.3], legB: [-0.32, -0.32], reach: 0,
  };
  switch (f.state) {
    case 'walk': {
      const ph = t * 11;
      const s = Math.sin(ph), c = Math.cos(ph);
      p.legF = [0.85 * s, 0.85 * s - 0.9 * Math.max(0, c)];
      p.legB = [-0.85 * s, -0.85 * s - 0.9 * Math.max(0, -c)];
      p.armF = [0.4 - 0.75 * s, 1.9 - 0.75 * s];
      p.armB = [-0.1 + 0.75 * s, 1.5 + 0.75 * s];
      p.lean = 0.14; p.bob = -Math.abs(s) * 1.6; p.cape = 0.9;
      break;
    }
    case 'punch': {
      const a = ATTACKS.punch;
      const e = strike(st, a, true);
      const k = Math.max(e, 0), pb = Math.max(-e, 0) / 0.6;
      p.armF = [lerp(lerp(0.45, -0.6, pb), 1.45, k), lerp(lerp(2.4, 2.9, pb), 1.55, k)];
      p.armB = [lerp(-0.35, 0.2, k), lerp(2.0, 2.6, k)];
      p.lean = 0.2 * e - 0.02; p.ox = 5 * k; p.reach = k; p.face = k > 0.5 ? 'shout' : 'normal';
      p.legF = [lerp(0.3, 0.75, k), lerp(0.3, 0.8, k)]; p.legB = [lerp(-0.32, -0.7, k), lerp(-0.32, -0.45, k)];
      p.cape = 0.5 + k;
      if (st > a.activeFrom - 0.03 && st < a.activeTo + 0.08) p.arc = { kind: 'punch', a: 1 - Math.abs((st - (a.activeFrom + a.activeTo) / 2)) / 0.1 };
      break;
    }
    case 'kick': {
      const a = ATTACKS.kick;
      let e; // 0 guard, 1 chambered (at activeFrom-), then extended
      if (st < a.activeFrom) e = ease(st / a.activeFrom) * 0.55;
      else if (st < a.activeTo) e = 1;
      else e = 1 - ease((st - a.activeTo) / (a.duration - a.activeTo));
      if (st < a.activeFrom) {
        const u = ease(st / a.activeFrom);
        p.legF = [lerp(0.3, 1.1, u), lerp(0.3, 0.15, u)];
      } else {
        p.legF = [lerp(0.3, 1.5, e), lerp(0.3, 1.58, e)];
      }
      p.legB = [-0.1, -0.1];
      p.armF = [-0.5 * e, 1.6]; p.armB = [0.9 * e, 2.2];
      p.lean = -0.28 * e; p.ox = -2 * e; p.reach = e; p.cape = 0.6 + e * 0.6; p.face = e > 0.7 ? 'shout' : 'normal';
      if (st > a.activeFrom - 0.04 && st < a.activeTo + 0.1) p.arc = { kind: 'kick', a: 1 - Math.abs((st - (a.activeFrom + a.activeTo) / 2)) / 0.14 };
      break;
    }
    case 'hurt': {
      const u = clamp(st / 0.25);
      p.lean = -0.42 * (1 - u * 0.6); p.ox = -6 * (1 - u); p.flash = 0.55 * (1 - u); p.face = 'hurt';
      p.armF = [-0.9, -0.3]; p.armB = [-1.3, -0.9];
      p.legF = [0.55, 0.15]; p.legB = [-0.75, -0.3]; p.cape = 1; p.bob = 0;
      break;
    }
    case 'down':
      p.face = 'dead'; p.lean = 0; p.bob = 0; p.cape = 0;
      p.armF = [0.5, 0.4]; p.armB = [-0.6, -0.5]; p.legF = [0.25, 0.3]; p.legB = [-0.2, -0.25];
      break;
    default:
  }
  return p;
}

function drawFace(ctx, face, pal) {
  // head centre at (1.5,-24.5), facing +x
  ctx.beginPath(); ctx.ellipse(1.5, -24.5, 7.4, 8, 0, 0, TAU);
  paint(ctx, SKIN, -6, -32.5, 15, 16);
  // hair (back and top)
  polyP(ctx, [-6, -22, -7.5, -28, -4, -33.5, 0, -34.5, 4, -33.5, 7.5, -32, 3.5, -30.5, 0, -30, -3.5, -27.5, -3, -22], HAIR);
  // mask band over the eyes + eye whites
  boxP(ctx, -6.2, -27, 15.2, 5, 2, pal.dark);
  if (face === 'hurt' || face === 'dead') {
    const x = 5.2, y = -24.5;
    line(ctx, x - 1.6, y - 1.6, x + 1.6, y + 1.6, OW * 1.1, '#ffffff');
    line(ctx, x + 1.6, y - 1.6, x - 1.6, y + 1.6, OW * 1.1, '#ffffff');
  } else {
    ctx.beginPath(); ctx.ellipse(5.2, -24.6, 2.6, 1.7, 0, 0, TAU); flat(ctx, '#ffffff');
    ctx.beginPath(); ctx.arc(6, -24.6, 0.95, 0, TAU); flat(ctx, '#141018');
  }
  // headband with fluttering tails handled by caller; nose and mouth
  ctx.beginPath(); ctx.moveTo(8.6, -22.4); ctx.lineTo(10.3, -20.3); ctx.lineTo(8.2, -19.8); flat(ctx, '#d99c76');
  if (face === 'shout' || face === 'hurt') {
    ctx.beginPath(); ctx.ellipse(6.2, -17.6, 2.4, face === 'hurt' ? 2.2 : 1.5, 0, 0, TAU); flat(ctx, '#5a1c22');
  } else {
    line(ctx, 4.2, -17.8, 7.8, -18.2, OW * 0.9, '#7a3d34');
  }
}

function drawHeroBody(ctx, f, p, t, pal, lying) {
  const hipY = lying ? 0 : -Math.max(legExt(p.legF), legExt(p.legB));
  ctx.save();
  ctx.translate(p.ox, hipY);
  // legs (unrotated frame, hip at origin)
  const drawLeg = (l, front) => {
    const k = limb2(ctx, front ? 1.5 : -1.5, 0, LEG1, l[0], LEG2, l[1], 7.2, pal.dark, front ? pal.suit : pal.dark);
    // boot
    const fx = k.hx, fy = k.hy;
    boxP(ctx, fx - 4.2, fy - 6.5, 11, 8, 2.8, '#2a2030');
    boxP(ctx, fx - 4.4, fy - 7, 7.6, 3.4, 1.5, front ? pal.light : pal.suit);
    ctx.beginPath(); ctx.moveTo(fx - 3.5, fy + 1); ctx.lineTo(fx + 6.4, fy + 1); ctx.lineWidth = OW * 1.3; ctx.strokeStyle = C('#0d0a12'); ctx.stroke();
  };
  drawLeg(p.legB, false);
  drawLeg(p.legF, true);

  ctx.save();
  ctx.translate(0, p.bob);
  ctx.rotate(p.lean);
  const sx = 0.5, sy = -16;
  // cape (behind torso)
  {
    const len = 12 + 11 * p.cape, w = (k) => Math.sin(t * 5.5 + k) * (1.4 + 3.2 * p.cape);
    ctx.beginPath();
    ctx.moveTo(sx - 1, sy - 0.5);
    ctx.quadraticCurveTo(-len * 0.45, sy + 1 + w(0) * 0.5, -len + w(1) * 0.5, -3 + w(2));
    ctx.quadraticCurveTo(-len * 0.8 + w(3), 3 + w(4) * 0.6, -len * 0.55 + w(5), 5.5 + w(6) * 0.5);
    ctx.quadraticCurveTo(-len * 0.2 + w(7) * 0.5, 4, -2, -1);
    ctx.closePath();
    paint(ctx, pal.suit, -len - 3, sy, len + 4, 26);
    ctx.beginPath();
    ctx.moveTo(-len + w(1) * 0.5, -3 + w(2));
    ctx.quadraticCurveTo(-len * 0.8 + w(3), 3 + w(4) * 0.6, -len * 0.55 + w(5), 5.5 + w(6) * 0.5);
    ctx.strokeStyle = C(pal.dark); ctx.lineWidth = OW * 2.4; ctx.stroke();
  }
  // back arm
  {
    const k = limb2(ctx, sx - 1, sy + 1, 9, p.armB[0], 9, p.armB[1], 5.6, pal.dark);
    ellP(ctx, k.hx, k.hy, 4, 4, GLOVE);
    p._bh = k;
  }
  // torso
  polyP(ctx, [-7.6, -17.5, 8, -17.5, 6.6, -2.6, -6.6, -2.6], pal.suit);
  polyP(ctx, [-3.2, -17.5, 3.2, -17.5, 0, -11], pal.dark, false);                  // V collar shadow
  // chest star
  {
    const cx = 2.6, cy = -10.6, R = 3.6, r = 1.6, pts = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr_ = i % 2 ? r : R; pts.push(cx + rr_ * Math.cos(a), cy + rr_ * Math.sin(a)); }
    polyP(ctx, pts, GOLD, false);
  }
  // belt + buckle
  boxP(ctx, -7.2, -4.4, 14.4, 3.8, 1.4, GOLD);
  boxP(ctx, 0.2, -4.6, 4.6, 4.2, 1, '#fff2a8');
  // shorts
  polyP(ctx, [-7, -0.8, 7, -0.8, 7.6, 4, -7.6, 4], pal.dark);
  // neck + head
  ctx.beginPath(); ctx.rect(-1.2, -20.4, 4.2, 3.4); flat(ctx, SKIN_D_);
  drawFace(ctx, p.face, pal);
  // headband and tails
  {
    boxP(ctx, -6.4, -30.2, 15.4, 3.2, 1.2, pal.suit);
    const w = (k) => Math.sin(t * 7 + k) * 2.2 * (0.6 + p.cape);
    for (let i = 0; i < 2; i++) {
      const y0 = -29.2 + i * 1.2, len = 10 + i * 4;
      ctx.beginPath();
      ctx.moveTo(-6, y0 - 1);
      ctx.quadraticCurveTo(-6 - len * 0.5, y0 + w(i), -6 - len, y0 + 2 + w(i + 1.5) + i * 2);
      ctx.lineTo(-6 - len + 2.5, y0 + 4 + w(i + 1.5) + i * 2);
      ctx.quadraticCurveTo(-6 - len * 0.5, y0 + 2 + w(i), -6, y0 + 1.4);
      ctx.closePath();
      paint(ctx, i ? pal.dark : pal.suit, -6 - len, y0 - 1, len, 6, true, false);
    }
  }
  // front arm
  {
    const k = limb2(ctx, sx + 1.6, sy + 1, 9.5 + 2.5 * p.reach, p.armF[0], 9.5 + 2.5 * p.reach, p.armF[1], 6.2, pal.suit, pal.light);
    boxP(ctx, k.hx - 4.5, k.hy - 3, 5, 6, 1.5, pal.dark);
    ellP(ctx, k.hx + 0.8, k.hy, 4.8, 4.4, GLOVE);
    p._fh = k;
  }
  ctx.restore(); // lean frame
  ctx.restore(); // hip frame
  p._hipY = hipY;
}
const SKIN_D_ = '#c9966f';

function strikeArc(ctx, p, pal, hipY) {
  if (!p.arc) return;
  const a = clamp(p.arc.a);
  ctx.save();
  ctx.lineCap = 'round';
  if (p.arc.kind === 'punch') {
    ctx.beginPath(); ctx.arc(2, hipY - 26, 26, -0.55, 0.55);
  } else {
    ctx.beginPath(); ctx.arc(0, hipY, 31, -0.95, 0.25);
  }
  ctx.strokeStyle = rgba(255, 255, 255, 0.85 * a); ctx.lineWidth = 4.5; ctx.stroke();
  ctx.strokeStyle = rgba(255, 230, 140, 0.9 * a); ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

function fighterFirePower(ctx, p, t, hipY) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 9);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(0, -30, 36 - i * 8, 0, TAU);
    flat(ctx, '#ff8a1f', 0.05 + 0.03 * i + 0.02 * pulse);
  }
  void hipY;
}
function fighterFists(ctx, p, t, hipY) {
  // flames on both gloves; hand positions are in the lean frame
  ctx.save();
  ctx.translate(p.ox, hipY + p.bob);
  ctx.rotate(p.lean);
  for (const [k, i] of [[p._fh, 0], [p._bh, 1]]) {
    if (!k) continue;
    flame(ctx, k.hx + 1, k.hy - 1, 4.5, t, i);
    flame(ctx, k.hx - 2, k.hy, 3.2, t, i + 2, 0.9);
  }
  ctx.restore();
}
function shieldBubble(ctx, t) {
  const pulse = 1 + 0.03 * Math.sin(t * 4);
  ctx.save();
  ctx.translate(0, -30);
  ctx.beginPath(); ctx.ellipse(0, 0, 33 * pulse, 40 * pulse, 0, 0, TAU);
  flat(ctx, '#6fa6d8', 0.2);
  ctx.beginPath(); ctx.ellipse(0, 0, 33 * pulse, 40 * pulse, 0, 0, TAU);
  ctx.strokeStyle = rgba(170, 215, 255, 0.85); ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, 28 * pulse, 35 * pulse, 0, 0, TAU);
  ctx.strokeStyle = rgba(120, 175, 225, 0.35); ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 29 * pulse, Math.PI * 1.1, Math.PI * 1.55);   // rim highlight
  ctx.strokeStyle = rgba(255, 255, 255, 0.9); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 29 * pulse, Math.PI * 0.2, Math.PI * 0.32);
  ctx.strokeStyle = rgba(255, 255, 255, 0.5); ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}
function speedTrail(ctx, t, pal) {
  for (let i = 1; i <= 3; i++) {
    ctx.save();
    ctx.translate(-i * 9, 0);
    ctx.globalAlpha = 0.26 / i;
    rr(ctx, -8, -44, 16, 30, 5); ctx.fillStyle = '#9fe6ff'; ctx.fill();
    ctx.beginPath(); ctx.arc(2, -50, 8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(-3, 0); ctx.lineTo(3, 0); ctx.lineTo(7, -16); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 4; i++) {
    const y = -50 + i * 14, len = 14 + 10 * Math.abs(Math.sin(t * 9 + i));
    line(ctx, -14, y, -14 - len, y, 1.6, rgba(190, 240, 255, 0.55));
  }
  void pal;
}

export function drawFighter(ctx, f, t = 0) {
  t = num(t);
  const alive = f.alive !== false;
  if (alive && num(f.invuln) > 0 && Math.floor(t / 0.08) % 2 === 0) return;
  const pal = PAL[f.id] || PAL.p1;
  const pw = f.powers || {};
  const on = (k) => alive && num(pw[k]) > 0;
  const lying = f.state === 'down' || !alive;
  const p = fighterPose(lying ? { ...f, state: 'down' } : f, t);
  ctx.save();
  ctx.translate(num(f.x), num(f.y));
  ctx.scale(f.facing === -1 ? -1 : 1, 1);
  OW = 1.6;
  setTint('#ffffff', p.flash);
  if (!alive) { setTint('#000000', 0.35); ctx.globalAlpha = 0.85; }

  shadow(ctx, lying ? 26 : 16, lying ? 5 : 4.5, 0.3);
  if (on('speed') && !lying) speedTrail(ctx, t, pal);
  if (on('fire') && !lying) fighterFirePower(ctx, p, t, 0);

  if (lying) {
    ctx.save();
    ctx.translate(9, -8.5);
    ctx.rotate(-Math.PI / 2);
    drawHeroBody(ctx, f, p, t, pal, true);
    ctx.restore();
  } else {
    drawHeroBody(ctx, f, p, t, pal, false);
    if (on('fire')) fighterFists(ctx, p, t, p._hipY);
    strikeArc(ctx, p, pal, p._hipY);
  }
  setTint('#ffffff', 0);
  if (on('shield') && !lying) shieldBubble(ctx, t);
  ctx.restore();
}

// ===============================================================================================
// HIT SPARK + CHEST
// ===============================================================================================
export function drawHitSpark(ctx, x, y, age) {
  age = num(age, 99);
  if (age < 0 || age > 0.25) return;
  const k = age / 0.25, out = 1 - Math.pow(1 - k, 2);
  ctx.save();
  ctx.translate(num(x), num(y));
  ctx.rotate(0.35);
  const R = 9 + 17 * out, r = 3.5 + 3 * out;
  const star = (R_, r_, col, a) => {
    const pts = [];
    for (let i = 0; i < 16; i++) { const ang = i * Math.PI / 8, rad = i % 2 ? r_ : (i % 4 === 0 ? R_ : R_ * 0.68); pts.push(Math.cos(ang) * rad, Math.sin(ang) * rad); }
    polyPath(ctx, pts); flat(ctx, col, a);
  };
  star(R * 1.25, r * 1.3, '#ff9a1f', 0.8 * (1 - k));
  star(R, r, '#ffe066', 1 - k);
  star(R * 0.55, r * 0.6, '#ffffff', 1 - k * 0.8);
  ctx.beginPath(); ctx.arc(0, 0, 5 + 22 * out, 0, TAU);
  ctx.strokeStyle = rgba(255, 255, 255, 0.7 * (1 - k)); ctx.lineWidth = 2 * (1 - k) + 0.5; ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + 0.5, d1 = 14 + 22 * out, d2 = d1 + 5 * (1 - k);
    line(ctx, Math.cos(a) * d1, Math.sin(a) * d1, Math.cos(a) * d2, Math.sin(a) * d2, 2, rgba(255, 240, 160, 1 - k));
  }
  ctx.restore();
}

export function drawChest(ctx, chest, t = 0) {
  t = num(t);
  const opened = !!chest.opened;
  const hidden = chest.hidden === true;
  ctx.save();
  ctx.translate(num(chest.x), num(chest.y));
  OW = 1.5; setTint('#ffffff', 0);
  shadow(ctx, 20, 4.5, 0.28);
  if (chest.near && !opened && !hidden) {
    // a hero is within punch reach: strong pulsing halo so players know to hit it
    const pulse = 0.5 + 0.5 * Math.sin(t * 8);
    ctx.beginPath(); ctx.ellipse(0, -10, 36 + 5 * pulse, 28 + 4 * pulse, 0, 0, TAU); flat(ctx, '#ffffff', 0.18 + 0.14 * pulse);
    ctx.beginPath(); ctx.ellipse(0, -10, 28 + 4 * pulse, 21 + 3 * pulse, 0, 0, TAU); flat(ctx, '#ffd24a', 0.3 + 0.2 * pulse);
  }
  if (opened) {
    // golden rays fanning up
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.2, len = 38 + 10 * Math.sin(t * 4 + i * 1.3), w = 0.07;
      ctx.beginPath(); ctx.moveTo(0, -16);
      ctx.lineTo(Math.cos(a - w) * len, -16 + Math.sin(a - w) * len);
      ctx.lineTo(Math.cos(a + w) * len, -16 + Math.sin(a + w) * len);
      ctx.closePath(); flat(ctx, '#ffe58a', 0.28 + 0.1 * Math.sin(t * 5 + i));
    }
    ctx.beginPath(); ctx.arc(0, -16, 18 + 2 * Math.sin(t * 6), 0, TAU); flat(ctx, '#fff0a0', 0.25);
  }
  // lid (behind when open)
  const lid = () => {
    ctx.beginPath();
    ctx.moveTo(-15, 0); ctx.lineTo(-15, -4); ctx.quadraticCurveTo(-15, -13, 0, -13); ctx.quadraticCurveTo(15, -13, 15, -4); ctx.lineTo(15, 0); ctx.closePath();
    paint(ctx, '#9a6232', -15, -13, 30, 13);
    for (const bx of [-9, 6]) boxP(ctx, bx, -12.2, 3.6, 12.2, 1, GOLD);
    line(ctx, -14, -6, 14, -6, 0.8, 'rgba(60,30,10,0.45)');
  };
  if (opened) {
    ctx.save(); ctx.translate(-15, -15); ctx.rotate(-1.9); ctx.translate(15, 0); lid(); ctx.restore();
  }
  // body
  boxP(ctx, -15, -15, 30, 15, 2.5, '#8a5a2b');
  line(ctx, -14, -10, 14, -10, 0.8, 'rgba(60,30,10,0.45)');
  line(ctx, -14, -5, 14, -5, 0.8, 'rgba(60,30,10,0.45)');
  for (const bx of [-10.5, 6.8]) boxP(ctx, bx, -15, 3.6, 15, 1, GOLD);
  for (const cx of [-15, 15]) { ctx.beginPath(); ctx.arc(cx, -2, 2, 0, TAU); flat(ctx, GOLD); }
  if (opened) {
    ctx.beginPath(); ctx.ellipse(0, -15, 13.5, 3.2, 0, 0, TAU); flat(ctx, '#2a1608');
    // gold pile
    ctx.beginPath(); ctx.moveTo(-13, -15); ctx.quadraticCurveTo(-8, -24, 0, -23); ctx.quadraticCurveTo(8, -24, 13, -15); ctx.closePath();
    paint(ctx, '#ffd24a', -13, -24, 26, 9);
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-9 + i * 3.6, -19 - (i % 3) * 1.6, 1.5, 0, TAU); flat(ctx, i % 2 ? '#fff3a0' : '#e0a21a'); }
  } else {
    ctx.save(); ctx.translate(0, -15); lid(); ctx.restore();
    boxP(ctx, -3.4, -18.4, 6.8, 7.6, 1.6, GOLD);          // lock plate
    ctx.beginPath(); ctx.arc(0, -15.6, 1.3, 0, TAU); flat(ctx, '#3a2410');
    ctx.beginPath(); ctx.rect(-0.6, -15.6, 1.2, 2.6); flat(ctx, '#3a2410');
  }
  // sparkles
  if (opened) {
    for (let i = 0; i < 6; i++) {
      const ph = (t * 1.6 + i * 0.37) % 1, a = Math.sin(ph * Math.PI);
      star4(ctx, -22 + i * 8.8 + Math.sin(t + i) * 2, -18 - ph * 30, 2.5 + 3 * a, '#fff6b8', a);
    }
  } else if (!hidden) {
    const g = 0.5 + 0.5 * Math.sin(t * 3.2);
    ctx.beginPath(); ctx.ellipse(0, -8, 22, 14, 0, 0, TAU); flat(ctx, '#ffe58a', 0.07 + 0.07 * g);
    const sx = -10 + 20 * ((t * 0.7) % 1);
    star4(ctx, sx, -12 + Math.sin(t * 2) * 1.5, 3 + 2.5 * g, '#fff6b8', 0.45 + 0.45 * g);
    star4(ctx, 12, -20 - g * 2, 1.6 + 1.4 * g, '#ffffff', 0.35 + 0.4 * g);
  } else if ((t % 4.3) < 0.28) {
    const a = Math.sin(((t % 4.3) / 0.28) * Math.PI);
    star4(ctx, 8, -11, 1.8 * a + 0.4, '#ffffff', 0.7 * a);
  }
  ctx.restore();
}

// ===============================================================================================
// ENEMIES: shared animation state
// ===============================================================================================
const BOX = { 'Shadow Pirate': [40, 70], 'Lava Golem': [56, 80], 'Ice Wolf': [60, 44], 'Vine Ninja': [38, 70], Drone: [46, 40] };
const DEATH_TIME = 0.5;
const TELL = '#ff2a2a';
const strHash = (s) => { let h = 7; for (let i = 0; i < String(s ?? '').length; i++) h = (h * 31 + String(s).charCodeAt(i)) % 9973; return h / 9973; };

function enemyAnim(e, t) {
  const st = num(e.stateTime);
  const alive = e.alive !== false && e.state !== 'dead' && e.state !== 'down';
  const A = {
    st, state: e.state, t, seed: strHash(e.id ?? e.type) * 6.28, boss: e.kind === 'boss',
    wind: -1, strike: -1, hurt: -1, dead: !alive, deadT: num(e.deathTime ?? e.stateTime),
    walking: e.state === 'walk', blocking: !!e.blocking,
  };
  A.rage = A.boss && alive && (!!e.enraged || num(e.hp, 1) < num(e.maxHp, 1) * 0.5);
  A.sp = A.rage ? 1.5 : 1;
  if (e.state === 'windup') A.wind = clamp(st / (num(e.windupTime, 0.4) || 0.4));
  if (e.state === 'recover') A.strike = st;
  if (e.state === 'hurt') A.hurt = clamp(st / 0.25);
  else if (num(e.flash) > 0) A.flashHit = clamp(num(e.flash) / 0.12);   // poise hits: flash only, no state change
  A.ph = t * 8 * A.sp + A.seed;
  A.deadK = clamp(A.deadT / DEATH_TIME);
  return A;
}
// idle -> raised (windup) -> slash (strike) -> relax. Arrays are blended element-wise.
function blend(A, idle, raised, slash, hold = 0.12, relaxT = 0.4) {
  const m = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  if (A.wind >= 0) return m(idle, raised, ease(A.wind));
  if (A.strike >= 0) {
    const s = A.strike;
    if (s < 0.06) return m(raised, slash, ease(s / 0.06));
    if (s < hold) return slash;
    return m(slash, idle, ease((s - hold) / relaxT));
  }
  return idle;
}
const slashAmt = (A) => (A.strike < 0 ? 0 : A.strike < 0.12 ? 1 : 1 - ease((A.strike - 0.12) / 0.4));

function eyeGlow(ctx, x, y, r, col, a = 1) {
  ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, TAU); flat(ctx, col, 0.22 * a);
  ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, TAU); flat(ctx, col, 0.4 * a);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); flat(ctx, col, a);
  ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.4, 0, TAU); flat(ctx, '#ffffff', 0.9 * a);
}
function crescent(ctx, cx, cy, r, a0, a1, a, w = 5) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1);
  ctx.strokeStyle = rgba(255, 255, 255, 0.8 * a); ctx.lineWidth = w; ctx.stroke();
  ctx.strokeStyle = rgba(255, 220, 140, 0.9 * a); ctx.lineWidth = w * 0.4; ctx.stroke();
  ctx.restore();
}
function legsPose(A, amp = 0.7, stance = 0.18, crouch = 0) {
  if (A.walking) {
    const s = Math.sin(A.ph), c = Math.cos(A.ph);
    return { F: [amp * s, amp * s - 0.9 * Math.max(0, c)], B: [-amp * s, -amp * s - 0.9 * Math.max(0, -c)] };
  }
  return { F: [stance + 0.5 * crouch, stance - 0.4 * crouch], B: [-stance - 0.7 * crouch, -stance + 0.2 * crouch] };
}
function drawBiped(ctx, legs, L, w, pants, boot, cuff, hx = 0) {
  const hipY = -Math.max(L * (Math.cos(legs.F[0]) + Math.cos(legs.F[1])), L * (Math.cos(legs.B[0]) + Math.cos(legs.B[1])));
  for (const [l, side] of [[legs.B, -1], [legs.F, 1]]) {
    const k = limb2(ctx, hx + side * 2, hipY, L, l[0], L, l[1], w, pants, side > 0 ? pants : C(pants));
    boxP(ctx, k.hx - 4.5, k.hy - 6, 11, 8, 3, boot);
    boxP(ctx, k.hx - 4.8, k.hy - 7, 8, 3, 1.2, cuff);
  }
  return hipY;
}
function sword(ctx, hx, hy, ang, len, steel = '#cdd8e6', hilt = '#c9a23c') {
  const dx = Math.sin(ang), dy = Math.cos(ang), px = Math.cos(ang), py = -Math.sin(ang);
  const tx = hx + dx * len, ty = hy + dy * len;
  const mx = hx + dx * len * 0.55 + px * 4.2, my = hy + dy * len * 0.55 + py * 4.2;
  ctx.beginPath();
  ctx.moveTo(hx - px * 1.8, hy - py * 1.8);
  ctx.quadraticCurveTo(mx - px * 2, my - py * 2, tx + px * 2.5, ty + py * 2.5);
  ctx.quadraticCurveTo(mx + px * 2.4, my + py * 2.4, hx + px * 1.8, hy + py * 1.8);
  ctx.closePath();
  paint(ctx, steel, Math.min(hx, tx) - 4, Math.min(hy, ty) - 4, Math.abs(tx - hx) + 8, Math.abs(ty - hy) + 8);
  ctx.beginPath(); ctx.moveTo(hx + dx * 3, hy + dy * 3); ctx.quadraticCurveTo(mx, my, tx, ty);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = OW * 0.7; ctx.stroke();
  line(ctx, hx - px * 4.4, hy - py * 4.4, hx + px * 4.4, hy + py * 4.4, 2.2, C(hilt));
  line(ctx, hx, hy, hx - dx * 4.2, hy - dy * 4.2, 2.6, C('#4a2a18'));
  return [tx, ty];
}
function leaf(ctx, x, y, ang, len, fill, vein = true) {
  const dx = Math.sin(ang), dy = -Math.cos(ang), px = -dy, py = dx, w = len * 0.32;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + dx * len * 0.5 + px * w, y + dy * len * 0.5 + py * w, x + dx * len, y + dy * len);
  ctx.quadraticCurveTo(x + dx * len * 0.5 - px * w, y + dy * len * 0.5 - py * w, x, y);
  ctx.closePath();
  paint(ctx, fill, x - len, y - len, len * 2, len * 2, true, false);
  if (vein) line(ctx, x, y, x + dx * len * 0.85, y + dy * len * 0.85, OW * 0.6, 'rgba(255,255,255,0.45)');
}
function emberField(ctx, t, n, spread, height, rise, col = '#ffb23a', seed = 0) {
  for (let i = 0; i < n; i++) {
    const ph = (t * rise + i / n + hash(i + seed) * 0.3) % 1;
    ctx.beginPath(); ctx.arc((hash(i * 3 + seed) - 0.5) * spread + Math.sin(ph * 7 + i) * 3, -ph * height, 1.1 + 1.3 * hash(i + 9), 0, TAU);
    flat(ctx, col, Math.sin(ph * Math.PI) * 0.9);
  }
}

// ===============================================================================================
// SHADOW PIRATE
// ===============================================================================================
function drawPirate(ctx, e, A, t) {
  const bob = Math.sin(t * 2.6 + A.seed) * 0.7;
  const w = A.wind >= 0 ? ease(A.wind) : 0;
  const legs = legsPose(A, 0.7, 0.2, w);
  const hipY = drawBiped(ctx, legs, 12.5, 7.4, '#2a1f3d', '#16101f', '#7b5bb0');
  const hurt = A.hurt >= 0;
  const sl = slashAmt(A);
  const lean = hurt ? -0.35 : A.walking ? 0.12 : lerp(0.05, -0.28, w) + 0.45 * sl;
  const armF = hurt ? [-0.8, -0.3] : blend(A, [0.5 + Math.sin(t * 2.6) * 0.04, 1.5], [2.7, 3.3], [1.25, 1.5]);
  const armB = hurt ? [-1.2, -0.8] : blend(A, A.walking ? [-0.5 - Math.sin(A.ph) * 0.5, 0.3] : [-0.25, 0.1], [-1.9, -2.2], [-0.6, -0.4]);
  const swordA = hurt ? 3.9 : blend(A, [2.35], [3.75], [1.45])[0];

  ctx.save();
  ctx.translate(0, hipY + bob + 2 * w);
  ctx.rotate(lean);
  // shadow wisps
  for (let i = 0; i < 4; i++) {
    const ph = (t * 0.6 + i * 0.25 + A.seed) % 1;
    ctx.beginPath(); ctx.ellipse(-8 + i * 5 + Math.sin(ph * 6) * 2, -24 - ph * 22, 3 * (1 - ph) + 1, 4 * (1 - ph) + 1, 0, 0, TAU);
    flat(ctx, '#7b5bb0', 0.35 * (1 - ph));
  }
  // back arm
  {
    const k = limb2(ctx, -1, -23, 8, armB[0], 8, armB[1], 5.6, '#2c2040');
    ellP(ctx, k.hx, k.hy, 3.2, 3.2, '#b9a7c9');
  }
  // coat with scalloped hem, tails flutter
  const fl = Math.sin(t * 4 + A.seed) * 1.5 + (A.walking ? 2.5 : 0);
  polyP(ctx, [-9.5, -26, 9.5, -26, 11, -10, 12.5, 6, 8, 9, 4, 5, 0, 9, -4, 5, -8 - fl * 0.4, 9, -13 - fl, 6, -11, -10], '#3a2a5a');
  polyP(ctx, [-9.5, -26, -3, -26, 0, -12, -5, 6, -11 - fl * 0.5, 5, -11, -10], '#2b1f45', false);   // shaded back panel
  polyP(ctx, [-3, -26, 1.2, -26, 5.5, -4, 1.2, -2], '#7b5bb0');                                     // lapel
  polyP(ctx, [3, -26, 8, -25, 8.5, -4, 4, -3], '#6a4b9c');
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(3.2 + i * 0.4, -21 + i * 5, 1.1, 0, TAU); flat(ctx, '#e0b84a'); }
  boxP(ctx, -10, -9, 21, 3.6, 1, '#14101c');
  boxP(ctx, 2, -9.4, 5, 4.4, 1, '#e0b84a');
  boxP(ctx, -10.5, -11, 22, 2.2, 1, '#6a4b9c');   // sash
  // head
  ctx.beginPath(); ctx.rect(-1.5, -29, 5, 4); flat(ctx, '#9988ac');
  ellP(ctx, 2, -35, 7.4, 8, '#b9a7c9');
  line(ctx, -2.5, -33.5, 8.6, -39.2, OW * 1.1, C('#14101c'));       // eyepatch strap
  ellP(ctx, 5.4, -36.4, 3, 2.9, '#14101c', 0, false);                // eyepatch
  eyeGlow(ctx, 9, -35, 1.5, '#b58cff');
  line(ctx, 7.2, -41, 9.6, -31, OW * 0.8, 'rgba(60,30,60,0.6)');     // scar
  boxP(ctx, 0.5, -30, 8.4, 2.6, 1, '#1d1626');                        // grin
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.rect(1.6 + i * 2.5, -29.8, 1.4, 1.6); flat(ctx, '#f2ecdf'); }
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-1 + i * 2.2, -27.4 + (i % 2) * 0.8, 0.5, 0, TAU); flat(ctx, '#3b3150'); }
  // tricorn hat
  polyP(ctx, [-17, -37, -9, -43.5, 1, -42.2, 13, -43.5, 21, -37.5, 12, -39.4, 2, -38.6, -8, -39.6], '#1a1422');
  polyP(ctx, [-8, -41.5, -5, -51, 5, -52.5, 11, -41.8], '#2a2038');
  ctx.beginPath(); ctx.moveTo(-17, -37); ctx.lineTo(-9, -43.5); ctx.lineTo(1, -42.2); ctx.lineTo(13, -43.5); ctx.lineTo(21, -37.5);
  ctx.strokeStyle = C('#c9a23c'); ctx.lineWidth = OW * 1.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(3.6, -46.6, 2.1, 0, TAU); flat(ctx, '#f2ecdf');
  line(ctx, 0.8, -44.2, 6.6, -48.6, OW * 0.9, '#f2ecdf'); line(ctx, 0.8, -48.6, 6.6, -44.2, OW * 0.9, '#f2ecdf');
  // front arm + cutlass
  {
    const k = limb2(ctx, 3, -23, 8.5, armF[0], 8.5, armF[1], 6, '#3a2a5a', '#2c2040');
    boxP(ctx, k.hx - 3.6, k.hy - 3, 4.5, 6, 1.2, '#7b5bb0');
    ellP(ctx, k.hx + 0.6, k.hy, 3.6, 3.6, '#b9a7c9');
    const tip = sword(ctx, k.hx + 0.6, k.hy, swordA, 28);
    if (sl > 0.2 && A.strike < 0.25) crescent(ctx, k.hx - 6, k.hy - 12, 32, -0.6, 1.2, sl, 6);
    void tip;
  }
  ctx.restore();
}

// ===============================================================================================
// LAVA GOLEM
// ===============================================================================================
const CRACKS = [
  [[-14, -52], [-9, -45], [-12, -38], [-6, -32]],
  [[6, -56], [10, -48], [5, -42], [11, -34], [8, -28]],
  [[-2, -50], [0, -43], [-4, -36]],
  [[16, -48], [20, -42], [16, -36]],
];
function crackLines(ctx, pulse, wide, ox = 0, oy = 0, sc = 1) {
  for (const c of CRACKS) {
    ctx.beginPath(); ctx.moveTo(c[0][0] * sc + ox, c[0][1] * sc + oy);
    for (let i = 1; i < c.length; i++) ctx.lineTo(c[i][0] * sc + ox, c[i][1] * sc + oy);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(255, 140, 30, 0.35 + 0.3 * pulse); ctx.lineWidth = wide * 2.6; ctx.stroke();
    ctx.strokeStyle = C('#ff9a1f'); ctx.lineWidth = wide * 1.3; ctx.stroke();
    ctx.strokeStyle = rgba(255, 238, 150, 0.55 + 0.4 * pulse); ctx.lineWidth = wide * 0.5; ctx.stroke();
  }
}
function drawGolem(ctx, e, A, t, titan = false) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 3 + A.seed);
  const w = A.wind >= 0 ? ease(A.wind) : 0;
  const open = !A.blocking && A.wind < 0 && A.strike < 0;
  const legs = legsPose(A, 0.45, 0.1, w * 0.6);
  const hipY = drawBiped(ctx, legs, 14, 12.5, '#4a3a38', '#2e2426', '#6a5450');
  const sl = slashAmt(A);
  const hurt = A.hurt >= 0;
  const guard = A.blocking && A.wind < 0 && A.strike < 0 && !hurt;
  const armF = hurt ? [-0.7, 0] : guard ? [0.85, 3.0] : blend(A, open ? [0.2, 0.25] : [0.3, 0.4], [3.0, 3.2], [0.95, 1.0]);
  const armB = hurt ? [-1, -0.3] : guard ? [0.55, 2.8] : blend(A, open ? [-0.15, -0.1] : [-0.1, 0], [2.7, 3.0], [0.7, 0.8]);
  const sway = A.walking ? Math.sin(A.ph) * 0.05 : Math.sin(t * 1.6) * 0.015;
  const lean = (hurt ? -0.25 : lerp(0.03, -0.1, w) + 0.12 * sl) + sway;
  ctx.save();
  ctx.translate(0, hipY + 2 * w);
  ctx.rotate(lean);
  ctx.translate(0, 28);   // torso is designed in feet-based coordinates; pivot the lean about the hips
  // back arm
  {
    const k = limb2(ctx, -17, -32, 15, armB[0], 15, armB[1], 12, '#3d302e', '#4a3a38');
    boxP(ctx, k.hx - 8, k.hy - 7, 16, 15, 3, '#2e2426');
    ctx.beginPath(); ctx.moveTo(k.hx - 4, k.hy - 3); ctx.lineTo(k.hx + 1, k.hy + 2); ctx.strokeStyle = rgba(255, 150, 40, 0.5 + 0.4 * pulse); ctx.lineWidth = OW * 1.2; ctx.stroke();
  }
  // torso: blocky rock mass
  polyP(ctx, [-21, -62, 21, -62, 25.5, -42, 19, -28, 12, -22, -12, -22, -19, -28, -25.5, -42], '#4a3a38');
  polyP(ctx, [-21, -62, -4, -62, -8, -44, -19, -30, -25.5, -42], '#5a4845', false);                 // lit plate
  polyP(ctx, [4, -62, 21, -62, 25.5, -42, 14, -36, 8, -50], '#3c2f2d', false);                      // dark plate
  polyP(ctx, [-12, -22, 12, -22, 15, -30, -15, -30], '#3a2d2b');                                       // hips
  // plate seams
  for (const s of [[-8, -62, -4, -44, -10, -32], [8, -62, 6, -46, 12, -34]]) {
    ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.lineTo(s[4], s[5]);
    ctx.strokeStyle = C('#241a1c'); ctx.lineWidth = OW * 1.1; ctx.stroke();
  }
  crackLines(ctx, open ? Math.min(1, pulse + 0.4) : pulse, 1 + (open ? 0.5 : 0) + 0.8 * (A.wind >= 0 ? A.wind : 0) + (titan && A.rage ? 0.8 : 0));
  if (titan) titanExtras(ctx, A, t, pulse);
  // shoulders
  ellP(ctx, -22, -58, 10, 8.5, '#5a4845'); ellP(ctx, 22, -58, 10.5, 9, '#4f3f3c');
  polyP(ctx, [-26, -64, -22, -73, -18, -63], '#3c2f2d'); polyP(ctx, [17, -64, 22, -74, 27, -63], '#3c2f2d');
  // head
  polyP(ctx, [-8, -64, -5, -75, 3, -79, 12, -74, 14, -65, 8, -61, -3, -60], '#4f3f3c');
  polyP(ctx, [-6, -70, 14, -72, 14, -66, -6, -66], '#2a1f20', false);                                  // brow
  eyeGlow(ctx, 5, -68.6, 2.1, '#ffd24a', 0.8 + 0.2 * pulse); eyeGlow(ctx, 11, -68.4, 1.8, '#ffd24a', 0.8 + 0.2 * pulse);
  ctx.beginPath(); ctx.moveTo(1, -63.5); ctx.lineTo(5, -62.2); ctx.lineTo(10, -63.4);
  ctx.strokeStyle = rgba(255, 170, 50, 0.9); ctx.lineWidth = OW * 1.5; ctx.stroke();
  // front arm and fist
  {
    const k = limb2(ctx, 17, -32, 15, armF[0], 15, armF[1], 13, '#4f3f3c', '#5a4845');
    boxP(ctx, k.hx - 8.5, k.hy - 8, 17, 16, 3, '#5a4845');
    ctx.beginPath(); ctx.moveTo(k.hx - 5, k.hy - 4); ctx.lineTo(k.hx, k.hy + 1); ctx.lineTo(k.hx + 4, k.hy - 3);
    ctx.strokeStyle = rgba(255, 150, 40, 0.55 + 0.4 * pulse); ctx.lineWidth = OW * 1.3; ctx.stroke();
    if (guard) {
      ctx.beginPath(); ctx.ellipse(k.hx + 2, k.hy + 3, 7, 17, 0.2, 0, TAU); flat(ctx, '#ffc24a', 0.2 + 0.1 * pulse);
      ctx.beginPath(); ctx.ellipse(k.hx + 2, k.hy + 3, 7, 17, 0.2, 0, TAU); ctx.strokeStyle = rgba(255, 210, 120, 0.8); ctx.lineWidth = OW * 1.4; ctx.stroke();
    }
  }
  ctx.restore();
  // shock ring on slam, embers, dripping lava
  if (A.strike >= 0 && A.strike < 0.35) {
    const k = A.strike / 0.35;
    ctx.beginPath(); ctx.ellipse(12, -1, 14 + 30 * k, 4 + 8 * k, 0, 0, TAU);
    ctx.strokeStyle = rgba(255, 190, 90, 1 - k); ctx.lineWidth = 2.5; ctx.stroke();
  }
  ctx.save(); ctx.translate(0, hipY - 20); emberField(ctx, t, 6, 40, 52, 0.45, '#ffb23a', A.seed); ctx.restore();
}

// ===============================================================================================
// ICE WOLF
// ===============================================================================================
function wolfLeg(ctx, x, y, a1, a2, fill, paw) {
  const k = limb2(ctx, x, y, 7.5, a1, 7.5, a2, 5.4, fill);
  boxP(ctx, k.hx - 2.5, k.hy - 2, 7, 4, 1.6, paw);
}
function drawWolf(ctx, e, A, t) {
  const w = A.wind >= 0 ? ease(A.wind) : 0;
  const charging = A.state === 'charge';
  const hurt = A.hurt >= 0;
  const ph = (charging ? t * 22 : t * 10) + A.seed;
  const gal = charging ? 1 : A.walking ? 0.55 : 0;
  const sw = Math.sin(ph) * gal, sw2 = Math.sin(ph + Math.PI * 0.8) * gal;
  const fur = '#dcecf7', furD = '#9fc4e0', furL = '#f6fbff';
  const snap = A.strike >= 0 ? 1 - ease(A.strike / 0.5) : 0;
  const crouch = 5 * w + 3 * snap, bodyY = -23 + crouch + (charging ? 3 : 0) + Math.sin(t * 2.4) * 0.5;
  const stretch = charging ? 1.14 : 1;
  const lean = hurt ? -0.25 : charging ? 0.07 : -0.03 * w;
  ctx.save();
  ctx.translate(0, 0);
  // back legs / front legs (far side darker)
  const fa = (base, s) => (charging ? [1.0 * s + 0.1, 0.7 * s - 0.3] : A.walking ? [0.8 * s, 0.8 * s - 0.5 * Math.max(0, Math.cos(ph))] : [0.1 + 0.55 * w, 0.1 + 0.2 * w]);
  void fa;
  const lg = (s, front) => {
    if (charging) return [s * 1.0 + (front ? 0.5 : -0.4), s * 1.0 + (front ? 0.1 : -0.7)];
    if (A.walking) return [s * 0.8, s * 0.8 - 0.55 * Math.max(0, Math.cos(ph))];
    return front ? [0.12 + 0.6 * w, 0.0 + 0.1 * w] : [-0.1 - 0.4 * w, 0.15 + 0.5 * w];
  };
  const hipH = -15 + crouch * 0.8;
  const lb = lg(sw, false), lf = lg(sw2, true);
  wolfLeg(ctx, -15, hipH, lb[0], lb[1], furD, '#7ea6c4');
  wolfLeg(ctx, 10, hipH, lf[0], lf[1], furD, '#7ea6c4');
  // tail
  {
    const wag = Math.sin(t * 5 + A.seed) * 3 + (charging ? 4 : 0), tl = w * 6;
    ctx.beginPath();
    ctx.moveTo(-21 * stretch, bodyY - 2);
    ctx.quadraticCurveTo(-34, bodyY - 6 - tl, -33 + wag * 0.4, bodyY - 20 - tl + wag);
    ctx.quadraticCurveTo(-26, bodyY - 12, -20 * stretch, bodyY + 3);
    ctx.closePath();
    paint(ctx, fur, -36, bodyY - 24, 18, 26);
    polyP(ctx, [-33 + wag * 0.4, bodyY - 20 - tl + wag, -36, bodyY - 22 + wag, -30, bodyY - 15], furL, false);
  }
  ctx.save();
  ctx.translate(0, bodyY);
  ctx.rotate(lean);
  // body with jagged frosty ridge
  ctx.beginPath(); ctx.ellipse(-3, 0, 22 * stretch, 10.5, 0, 0, TAU);
  paint(ctx, fur, -25, -10.5, 44 * stretch, 21);
  ctx.beginPath(); ctx.ellipse(-2, 4.5, 17 * stretch, 5, 0, 0, TAU); flat(ctx, furL, 0.9);   // belly
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(-14 + i * 8, -4.5, 3.4, 2, 0.4, 0, TAU); flat(ctx, furD, 0.55); }  // fur patches
  {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const x = -21 * stretch + i * 5.2 * stretch; pts.push(x, -9.4 - Math.sin(i / 8 * Math.PI) * 1.2); if (i < 8) pts.push(x + 2.6 * stretch, -15 - (i % 2) * 2 - Math.sin(i / 8 * Math.PI) * 1); }
    pts.push(19 * stretch, -8, -21 * stretch, -8);
    polyP(ctx, pts, '#c9e2f3');
  }
  // far-side shoulder haunch
  ellP(ctx, -13, 1, 7, 8, furD); ellP(ctx, 9, 1, 6.2, 7.6, furD);
  // head
  const hy = -5 + (w ? 4 * w : 0) + (charging ? 5 : 0) + 4 * snap, hx = 21 * stretch;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(charging ? 0.15 : -0.05 + 0.2 * w);
  polyP(ctx, [-5, -8, -1, -16, 3, -8], furD);                                      // far ear
  polyP(ctx, [1, -9, 6, -18, 9, -8], fur);                                          // near ear
  polyP(ctx, [3, -9, 6, -15, 7.4, -9], '#8cc2e6', false);
  ellP(ctx, 0, -1, 9, 8.2, fur);
  polyP(ctx, [4, -5, 17, -1.5, 18, 2, 14, 6, 4, 6], fur);                           // snout
  ellP(ctx, 17.4, -0.8, 2.1, 1.7, '#273244', 0, false);                             // nose
  const open = A.wind >= 0 ? 0.6 + 0.4 * w : charging || snap > 0 ? 1 : 0.2;
  polyP(ctx, [7, 2.4, 17, 2.2, 14 - 1, 2.4 + 5 * open], '#3a1f2f', false);          // mouth
  polyP(ctx, [9, 2.4, 10.4, 2.4, 9.8, 5.6], '#ffffff', false); polyP(ctx, [13.4, 2.4, 14.8, 2.4, 14.3, 5.2], '#ffffff', false);
  eyeGlow(ctx, 6.4, -3, 1.9, '#7fe9ff');
  line(ctx, 3.4, -6.4, 9.4, -4.4, OW * 1.2, C('#6a8fb0'));                          // brow
  for (let i = 0; i < 3; i++) polyP(ctx, [-7 - i * 1.2, -2 + i * 2.6, -11 - i * 1.2, -0.5 + i * 3, -7, 0.6 + i * 2.6], furL, false);   // mane tufts
  ctx.restore();
  // near legs drawn over body
  ctx.restore();
  const nb = lg(-sw, false), nf = lg(-sw2, true);
  wolfLeg(ctx, -11, hipH, nb[0], nb[1], fur, '#c9e2f3');
  wolfLeg(ctx, 14, hipH, nf[0], nf[1], fur, '#c9e2f3');
  // breath
  for (let i = 0; i < 3; i++) {
    const p = (t * (charging ? 1.6 : 0.9) + i / 3 + A.seed) % 1;
    ctx.beginPath(); ctx.arc(hx + 21 + p * 16, bodyY + hy - 3 - p * 9, 1.8 + p * 3.4, 0, TAU); flat(ctx, '#e8f6ff', 0.55 * (1 - p));
  }
  if (charging) for (let i = 0; i < 4; i++) {   // snow kicked up + speed lines
    const p = (t * 3 + i * 0.25) % 1;
    line(ctx, -26 - p * 18, -8 - i * 7, -38 - p * 22, -8 - i * 7, 1.6, rgba(235, 248, 255, 0.55 * (1 - p)));
    ctx.beginPath(); ctx.arc(-22 - p * 14, -2 - p * 6, 2 + p * 2, 0, TAU); flat(ctx, '#ffffff', 0.6 * (1 - p));
  }
  ctx.restore();
}

// ===============================================================================================
// VINE NINJA
// ===============================================================================================
function tendril(ctx, x, y, ang, len, t, ph, col, leafCol) {
  const sg = Math.sin(t * 3 + ph) * 5;
  const x1 = x + Math.cos(ang) * len * 0.5, y1 = y + Math.sin(ang) * len * 0.5 + sg;
  const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len - sg * 0.6;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x1, y1 - 4, x2, y2);
  ctx.lineCap = 'round'; ctx.strokeStyle = C(OUTL); ctx.lineWidth = 3.2 + OW; ctx.stroke();
  ctx.strokeStyle = C(col); ctx.lineWidth = 2.4; ctx.stroke();
  leaf(ctx, x2, y2, ang + Math.PI / 2 - 0.2, 7, leafCol);
  leaf(ctx, x1, y1 - 2, ang + Math.PI / 2 + 1.1, 5, leafCol);
}
function drawNinja(ctx, e, A, t) {
  const w = A.wind >= 0 ? ease(A.wind) : 0;
  const lunging = A.state === 'lunge';
  const hurt = A.hurt >= 0;
  const hop = lunging ? Math.sin(Math.PI * clamp(A.st / 0.3)) * 26 : 0;
  const legs = lunging ? { F: [1.2, 0.2], B: [-0.5, 0.9] } : legsPose(A, 0.8, 0.22, w * 1.1);
  ctx.save();
  ctx.translate(0, -hop);
  const hipY = drawBiped(ctx, legs, 12.5, 6.4, '#2d7a43', '#1a2a1e', '#8a5a2c');
  const sl = slashAmt(A);
  const lean = hurt ? -0.3 : lunging ? 1.0 : lerp(0.1, -0.3, w) + 0.3 * sl;
  const armF = hurt ? [-0.8, -0.3] : lunging ? [1.45, 1.55] : blend(A, [0.35, 1.2], [-1.2, -1.0], [1.4, 1.55], 0.12, 0.35);
  const armB = hurt ? [-1.2, -0.8] : lunging ? [-1.2, -1.6] : blend(A, A.walking ? [-0.5 - Math.sin(A.ph) * 0.5, 0.2] : [-0.3, 0.1], [0.6, 1.6], [-0.6, -0.4]);
  const bladeA = hurt ? 3.2 : lunging ? 1.57 : blend(A, [2.2], [-1.5], [1.5], 0.12, 0.35)[0];
  ctx.translate(0, hipY + Math.sin(t * 3 + A.seed) * 0.6 + 3 * w);
  ctx.rotate(lean);
  // tendrils from the back
  for (let i = 0; i < 3; i++) tendril(ctx, -7, -24 - i * 5, Math.PI + 0.35 - i * 0.35 + (lunging ? 0.35 : 0), 16 + i * 4 + (lunging ? 8 : 0), t, i * 1.9 + A.seed, '#3f9b4d', '#7fd35a');
  // back arm
  { const k = limb2(ctx, -1, -23, 8, armB[0], 8, armB[1], 5, '#245f36'); ellP(ctx, k.hx, k.hy, 3, 3, '#2d7a43'); }
  // tunic + vine bands
  polyP(ctx, [-8, -27, 8, -27, 7, -4, 9, 5, -9, 5, -7, -4], '#2d7a43');
  polyP(ctx, [-8, -27, -2, -27, -3, -4, -9, 5, -7, -4], '#245f36', false);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(-8, -24 + i * 7); ctx.quadraticCurveTo(0, -18 + i * 7 + Math.sin(t * 2 + i) * 0.6, 8, -25 + i * 7);
    ctx.lineCap = 'round'; ctx.strokeStyle = C('#58b85a'); ctx.lineWidth = 2; ctx.stroke();
    leaf(ctx, -4 + i * 5, -20 + i * 6, 0.7 + i, 4.5, '#8ee06a', false);
  }
  boxP(ctx, -8.6, -5.6, 17.4, 4.2, 1.2, '#7a4a22');           // sash
  polyP(ctx, [3, -4, 8, 4, 5, 5, 2, -2], '#7a4a22');            // sash knot tails
  polyP(ctx, [5, -4, 12, 2, 10, 4, 4, -1], '#8a5a2c');
  // hood + face
  ctx.beginPath(); ctx.moveTo(-9, -31); ctx.quadraticCurveTo(-15 - Math.sin(t * 4 + A.seed) * 3, -38, -22 - (lunging ? 6 : 0), -34 - Math.sin(t * 4) * 3);
  ctx.quadraticCurveTo(-13, -43, -4, -45); ctx.lineTo(0, -30); ctx.closePath();
  paint(ctx, '#1f5a35', -22, -45, 22, 15);                      // hood tail
  ellP(ctx, 2, -36, 8.4, 9.2, '#1f5a35');
  ctx.beginPath(); ctx.ellipse(5, -35.4, 5.4, 3.4, 0, 0, TAU); flat(ctx, '#0e1f14');
  eyeGlow(ctx, 4.6, -35.6, 1.2, '#c8ff5a'); eyeGlow(ctx, 8.4, -35.6, 1.2, '#c8ff5a');
  polyP(ctx, [-4, -31, 10, -31, 9, -25, -3, -26], '#16301f', false);   // mask cloth
  line(ctx, -4, -41, 9, -41, OW * 1.2, C('#7a4a22'));          // forehead wrap
  leaf(ctx, 3, -44, 0.2, 6, '#8ee06a');                          // leaf ornament
  // front arm + leaf blade
  {
    const k = limb2(ctx, 3, -23, 8.5, armF[0], 8.5, armF[1], 5.6, '#2d7a43', '#245f36');
    boxP(ctx, k.hx - 3, k.hy - 2.6, 4, 5.4, 1, '#8a5a2c');
    ellP(ctx, k.hx + 0.6, k.hy, 3.2, 3.2, '#d9b88f');
    leaf(ctx, k.hx + 0.6, k.hy, bladeA + Math.PI, 22, '#b6e86a');
    line(ctx, k.hx + 0.6, k.hy, k.hx + 0.6 + Math.sin(bladeA) * 4, k.hy + Math.cos(bladeA) * 4, 2.4, C('#4a2a18'));
    if (sl > 0.2 || lunging) crescent(ctx, k.hx - 4, k.hy, 22, -0.9, 0.9, lunging ? 0.8 : sl, 5);
  }
  ctx.restore();
  // drifting leaves
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.4 + i / 3 + A.seed) % 1;
    leaf(ctx, -14 + i * 14 + Math.sin(p * 9 + i) * 5, -10 - p * 55 - (lunging ? hop : 0), p * 6 + i, 4.5, '#7fd35a', false);
  }
}

// ===============================================================================================
// DRONE
// ===============================================================================================
function rotor(ctx, x, y, r, t, ph, col) {
  ctx.beginPath(); ctx.ellipse(x, y, r, 2.4, 0, 0, TAU); flat(ctx, '#c9d6e6', 0.22);
  for (let i = 0; i < 2; i++) {
    const a = t * 55 + ph + i * Math.PI / 2, cx = Math.cos(a) * r;
    line(ctx, x - cx, y - Math.sin(a) * 1.4, x + cx, y + Math.sin(a) * 1.4, 1.6, rgba(60, 74, 94, 0.55));
  }
  ctx.beginPath(); ctx.arc(x, y, 1.8, 0, TAU); flat(ctx, col);
}
function thruster(ctx, x, y, len, t, ph, a = 1) {
  const L = len * (0.8 + 0.4 * Math.abs(Math.sin(t * 47 + ph)));
  ctx.beginPath(); ctx.moveTo(x - 3.2, y); ctx.lineTo(x, y + L); ctx.lineTo(x + 3.2, y); ctx.closePath(); flat(ctx, '#4fc3ff', 0.75 * a);
  ctx.beginPath(); ctx.moveTo(x - 1.6, y); ctx.lineTo(x, y + L * 0.62); ctx.lineTo(x + 1.6, y); ctx.closePath(); flat(ctx, '#ffffff', 0.95 * a);
}
function drawDrone(ctx, e, A, t) {
  const w = A.wind >= 0 ? ease(A.wind) : 0;
  const dive = A.state === 'dive';
  const hurt = A.hurt >= 0;
  const hover = 25 + Math.sin(t * 3 + A.seed) * 3 + 6 * w - (dive ? 14 : 0);
  const tilt = hurt ? -0.35 : dive ? 0.75 : A.walking ? 0.16 : -0.35 * w;
  const spark = A.strike >= 0 && A.strike < 0.5;
  ctx.save();
  ctx.translate(0, -hover + (spark ? Math.sin(t * 60) * 0.8 : 0));
  ctx.rotate(tilt);
  const flare = dive ? 1.8 : 1 + 0.9 * w + (A.walking ? 0.3 : 0);
  // thrusters, rear first
  thruster(ctx, -9, 10, 7 * flare, t, 0); thruster(ctx, 8, 10, 7 * flare, t, 1.7);
  // rotor pylons
  line(ctx, -12, -6, -15, -14, 2.4, C('#4a5668')); line(ctx, 12, -6, 15, -14, 2.4, C('#4a5668'));
  rotor(ctx, -15, -15, 12, t, 0, '#2a3342');
  // claws
  for (const s of [-1, 1]) {
    const open = A.wind >= 0 || dive ? 0.8 : 0.2 + 0.1 * Math.sin(t * 3 + s);
    ctx.beginPath(); ctx.moveTo(s * 5, 10); ctx.lineTo(s * 6 + s * open * 4, 15); ctx.lineTo(s * 3, 14.5); ctx.closePath(); paint(ctx, '#4a5668', -8, 8, 16, 8, true, false);
  }
  // hull
  ctx.beginPath(); ctx.ellipse(0, 0, 18, 11.5, 0, 0, TAU);
  paint(ctx, '#8fa0b4', -18, -11.5, 36, 23);
  ctx.beginPath(); ctx.ellipse(0, 4.5, 15, 6, 0, 0, TAU); flat(ctx, '#4a5668', 0.55);                  // belly band
  ctx.beginPath(); ctx.arc(0, -3, 12, Math.PI * 1.08, Math.PI * 1.9); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = OW * 1.3; ctx.stroke();   // rim light
  line(ctx, -17, 0.5, 17, 0.5, OW * 0.8, 'rgba(26,32,44,0.7)');                                          // panel seam
  line(ctx, -6, -10.5, -6, 10, OW * 0.7, 'rgba(26,32,44,0.45)');
  for (const rx of [-13, -9, 12]) { ctx.beginPath(); ctx.arc(rx, -6, 0.9, 0, TAU); flat(ctx, '#2a3342'); }
  // armor shell, steel-blue
  polyP(ctx, [-12, -9, 2, -12, 10, -9, 6, -5, -9, -5], '#6b819a', false);
  // eye lens
  ctx.beginPath(); ctx.arc(8, -0.5, 7, 0, TAU); paint(ctx, '#2a3342', 1, -7.5, 14, 14, true, false);
  const px = 8.8 + Math.sin(t * 1.8 + A.seed) * 1.2 + (dive ? 1.5 : 0);
  eyeGlow(ctx, px, -0.5, 3.4 + 0.8 * w, '#4fc3ff', 0.85 + 0.15 * Math.sin(t * 9));
  ctx.beginPath(); ctx.arc(8, -0.5, 7, -0.6, 2.4); ctx.strokeStyle = C('#9fb0c4'); ctx.lineWidth = OW; ctx.stroke();
  // antenna with blinking light
  line(ctx, -7, -10, -9, -17, 1.4, C('#4a5668'));
  ctx.beginPath(); ctx.arc(-9, -17.6, 1.7, 0, TAU); flat(ctx, Math.sin(t * 6) > 0 ? '#ffd24a' : '#7a6a2a');
  rotor(ctx, 15, -15, 12, t, 1.3, '#2a3342');
  if (spark) for (let i = 0; i < 3; i++) { const a = t * 30 + i * 2; star4(ctx, Math.cos(a) * 12, Math.sin(a) * 7, 2.4, '#ffe58a', 0.8); }
  ctx.restore();
  if (dive) for (let i = 0; i < 4; i++) line(ctx, -14 - i * 3, -hover - 12 + i * 7, -34 - i * 5, -hover - 22 + i * 8, 1.6, rgba(190, 235, 255, 0.5));
}

// ===============================================================================================
// ENEMY WRAPPER (shadow, telegraph, death, flash, scale)
// ===============================================================================================
const REGULAR = { 'Shadow Pirate': drawPirate, 'Lava Golem': drawGolem, 'Ice Wolf': drawWolf, 'Vine Ninja': drawNinja, Drone: drawDrone };
const BOSSES = {};   // filled by the boss section below

function tellBadge(ctx, pulse, size) {
  ctx.save();
  ctx.scale(size, size);
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(12, 8); ctx.lineTo(-12, 8); ctx.closePath();
  ctx.fillStyle = TELL; ctx.globalAlpha = 0.7 + 0.3 * pulse; ctx.fill();
  ctx.globalAlpha = 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.rect(-1.6, -6.5, 3.2, 8); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 4.6, 1.8, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawEnemy(ctx, e, t = 0) {
  t = num(t);
  const A = enemyAnim(e, t);
  if (A.dead && A.deadK >= 1) return;
  const box = BOX[e.type] || BOX.Drone;
  const sc = Math.max(0.2, num(e.scale, 1));
  const fn = (A.boss ? BOSSES[e.type] : REGULAR[e.type]) || REGULAR[e.type] || drawDrone;
  ctx.save();
  ctx.translate(num(e.x), num(e.y));
  if (!A.dead) {
    const hov = e.type === 'Drone' ? 0.7 : 1;
    shadow(ctx, box[0] * sc * 0.5 * hov, box[0] * sc * 0.09 * hov, 0.28 * hov);
  }
  const pulse = 0.5 + 0.5 * Math.sin(t * 28);
  if (A.wind >= 0) {   // ground ring that tightens toward the moment of impact
    const rad = box[0] * sc * (0.95 - 0.35 * A.wind);
    ctx.beginPath(); ctx.ellipse(0, 1, rad, rad * 0.22, 0, 0, TAU);
    ctx.strokeStyle = TELL; ctx.globalAlpha = 0.45 + 0.5 * pulse; ctx.lineWidth = 2.5; ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.scale((e.facing === -1 ? -1 : 1) * sc, sc);
  OW = (A.boss ? 1.5 : 1.8) / sc;
  let tint = 0, tcol = '#ffffff';
  if (A.hurt >= 0) tint = 0.55 * (1 - A.hurt);
  else if (A.flashHit > 0) tint = 0.55 * A.flashHit;
  if (A.wind >= 0) { tcol = TELL; tint = 0.2 + 0.3 * pulse; }
  if (A.dead) {
    ctx.globalAlpha = 1 - A.deadK;
    ctx.translate(0, A.deadK * 5);
    ctx.rotate(A.deadK * 1.1);
    tcol = '#ffffff'; tint = 0.55 * (1 - A.deadK);
  }
  setTint(tcol, tint);
  fn(ctx, e, A, t);
  setTint('#ffffff', 0);
  ctx.restore();
  if (A.wind >= 0) {
    ctx.translate(0, -(box[1] * sc * (A.boss ? 1.3 : 1) + 16 + 2 * Math.sin(t * 20)));
    tellBadge(ctx, pulse, Math.min(1.8, 0.8 + sc * 0.25));
  }
  ctx.restore();
}

// ===============================================================================================
// BOSSES (drawn in the same local box as the regular enemy of the world, then scaled 2.4..4.0)
// ===============================================================================================
function zap(ctx, x1, y1, x2, y2, t, seed, col, amp = 4, w = 1.6) {
  const n = 6, q = Math.floor(t * 18);
  ctx.beginPath(); ctx.moveTo(x1, y1);
  for (let i = 1; i < n; i++) {
    const k = i / n, o = (hash(q * 7 + i * 3 + seed) - 0.5) * 2 * amp;
    ctx.lineTo(lerp(x1, x2, k) + o * 0.6, lerp(y1, y2, k) + o);
  }
  ctx.lineTo(x2, y2);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(120, 200, 255, 0.35); ctx.lineWidth = w * 3; ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
function aura(ctx, cx, cy, rx, ry, col, t, a = 0.18) {
  for (let i = 0; i < 3; i++) {
    const p = 1 + 0.05 * Math.sin(t * 6 + i * 2);
    ctx.beginPath(); ctx.ellipse(cx, cy, rx * (1 - i * 0.16) * p, ry * (1 - i * 0.16) * p, 0, 0, TAU);
    flat(ctx, col, a * (0.6 + i * 0.35));
  }
}
function tentacle(ctx, x, y, ang, len, w0, t, speed, ph, col, suck = '#e8b6c0', curl = 0.35) {
  const N = 10; let px = x, py = y, a = ang;
  const pts = [[px, py]];
  for (let i = 0; i < N; i++) {
    a += Math.sin(t * speed - i * 0.7 + ph) * 0.2 * (0.4 + i / N) + curl * (i / N) * 0.35;
    px += Math.sin(a) * len / N; py += Math.cos(a) * len / N;
    pts.push([px, py, a]);
  }
  for (let i = 0; i < N; i++) {
    const w = Math.max(2, w0 * (1 - i / N * 0.8));
    limb(ctx, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, col);
  }
  for (let i = 1; i < N - 1; i++) {
    const a_ = pts[i][2] ?? ang, w = Math.max(2, w0 * (1 - i / N * 0.8)) * 0.3;
    ctx.beginPath(); ctx.arc(pts[i][0] - Math.cos(a_) * w * 1.6, pts[i][1] + Math.sin(a_) * w * 1.6, Math.max(0.6, w * 0.6), 0, TAU);
    flat(ctx, suck, 0.95);
  }
  return { x: px, y: py };
}

// ---- Kraken Captain ----------------------------------------------------------------------------
function drawKraken(ctx, e, A, t) {
  const w = A.wind >= 0 ? ease(A.wind) : 0, sl = slashAmt(A), hurt = A.hurt >= 0, ts = t * A.sp;
  const eyeCol = A.rage ? '#fff27a' : '#6ff0d6';
  const legs = legsPose(A, 0.5, 0.14, w * 0.7);
  const hipY = drawBiped(ctx, legs, 13, 10, '#23324d', '#141c2b', '#d7a933');
  const lean = hurt ? -0.2 : lerp(0.03, -0.22, w) + 0.22 * sl + (A.walking ? Math.sin(A.ph) * 0.03 : 0);
  const ten = hurt ? -0.6 : blend(A, [0.6], [3.0], [1.15])[0];
  const hookA = hurt ? [-1, -0.4] : blend(A, [-0.3, 0.4], [-1.2, -1.6], [-0.5, -0.2]);
  if (A.rage) aura(ctx, 0, -34, 30, 42, '#5fd0c0', t, 0.2);
  ctx.save();
  ctx.translate(0, hipY + 2 * w);
  ctx.rotate(lean);
  // hem tentacles
  tentacle(ctx, -9, 4, 2.3, 24, 6, ts, 3, 0, '#3f8a7c', '#e8b6c0', -0.6);
  tentacle(ctx, 8, 5, -2.2, 20, 5, ts, 3.4, 2, '#3f8a7c', '#e8b6c0', 0.6);
  // hook arm (back)
  {
    const k = limb2(ctx, -10, -27, 9, hookA[0], 9, hookA[1], 7, '#1a2640');
    ellP(ctx, k.hx, k.hy, 3.8, 3.8, '#6fa89a');
    ctx.beginPath(); ctx.moveTo(k.hx, k.hy + 2); ctx.quadraticCurveTo(k.hx + 2, k.hy + 12, k.hx - 5, k.hy + 11); ctx.quadraticCurveTo(k.hx + 0, k.hy + 8, k.hx - 1.5, k.hy + 2);
    paint(ctx, '#c9d6e6', k.hx - 6, k.hy, 8, 12);
  }
  // coat
  polyP(ctx, [-14, -34, 14, -34, 16, -12, 18, 7, 9, 10, 0, 6, -9, 10, -18, 7, -16, -12], '#23324d');
  polyP(ctx, [-14, -34, -4, -34, -6, -10, -12, 8, -18, 7, -16, -12], '#1a2640', false);
  polyP(ctx, [-3, -34, 2, -34, 7, -6, 2, -4], '#d7a933', false);                         // gold lapel stripe
  polyP(ctx, [2, -36, 9, -30, 4, -8, 0, -10], '#f3eede');                                  // shirt / jabot
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(2.5 + i * 0.3, -29 + i * 6, 1.3, 0, TAU); flat(ctx, '#e8b830'); }
  boxP(ctx, -15, -10, 31, 4.6, 1.4, '#141c2b');
  boxP(ctx, 1, -10.6, 7, 5.8, 1.4, '#d7a933');
  line(ctx, 4.5, -9.6, 4.5, -5.2, OW * 1.2, '#14101c'); line(ctx, 2.5, -7.6, 6.5, -7.6, OW * 1.2, '#14101c');   // anchor buckle
  // epaulettes
  boxP(ctx, -19, -36, 12, 5, 2, '#d7a933'); boxP(ctx, 8, -37, 13, 5.4, 2, '#d7a933');
  for (let i = 0; i < 5; i++) { line(ctx, 9.4 + i * 2.4, -31.6, 9 + i * 2.5, -26, 1.4, C('#e8b830')); }
  // head, beard
  ctx.beginPath(); ctx.rect(-2, -41, 8, 6); flat(ctx, '#5a8c80');
  ellP(ctx, 3.5, -47, 10, 10.4, '#6fa89a');
  polyP(ctx, [11, -46, 18, -44, 12, -42], '#5a8c80');                                       // nose
  {
    const wv = (k) => Math.sin(ts * 3 + k) * 2;
    ctx.beginPath(); ctx.moveTo(-5, -44); ctx.quadraticCurveTo(-8, -36, 2, -33);
    ctx.quadraticCurveTo(10, -31, 14, -40); ctx.quadraticCurveTo(9, -41, 8, -43); ctx.quadraticCurveTo(0, -38, -5, -44); ctx.closePath();
    paint(ctx, '#2f6f6a', -8, -44, 22, 12);
    for (let i = 0; i < 3; i++) tentacle(ctx, -1 + i * 6, -34, 0.2 - i * 0.25 + wv(i) * 0.05, 11 + i * 2, 3.4, ts, 4, i, '#2f6f6a', '#9fd8c8', 0.7);
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0 + i * 5, -35 + (i % 2) * 2, 1.2, 0, TAU); flat(ctx, '#c9c2a8'); }   // barnacles
  }
  boxP(ctx, 6, -52.4, 9, 2.6, 1, '#1a2640');                                                // heavy brow
  eyeGlow(ctx, 10.6, -49, A.rage ? 2.6 : 2, eyeCol);
  ctx.beginPath(); ctx.arc(3.4, -49.6, 3, 0, TAU); flat(ctx, '#0e1620'); line(ctx, -1, -53, 8, -47, OW * 1.2, '#0e1620');   // eyepatch
  // giant hat
  polyP(ctx, [-22, -50, -11, -58, 4, -57, 20, -58, 31, -50, 18, -53, 4, -52.4, -10, -53.4], '#141c2b');
  polyP(ctx, [-9, -56, -6, -72, 8, -75, 17, -57], '#1d2840');
  ctx.beginPath(); ctx.moveTo(-22, -50); ctx.lineTo(-11, -58); ctx.lineTo(4, -57); ctx.lineTo(20, -58); ctx.lineTo(31, -50);
  ctx.strokeStyle = C('#d7a933'); ctx.lineWidth = OW * 2; ctx.stroke();
  // kraken emblem
  ctx.beginPath(); ctx.arc(5.6, -66, 3.6, 0, TAU); flat(ctx, '#e8b830');
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(3 + i * 1.7, -64); ctx.quadraticCurveTo(1 + i * 2.6, -59, 3 + i * 2.2, -57.6); ctx.strokeStyle = C('#e8b830'); ctx.lineWidth = OW * 1.5; ctx.stroke(); }
  // plume
  ctx.beginPath(); ctx.moveTo(-8, -58); ctx.quadraticCurveTo(-24, -72 + Math.sin(ts * 3) * 2, -34, -60 + Math.sin(ts * 3 + 1) * 3);
  ctx.quadraticCurveTo(-20, -62, -8, -55); ctx.closePath(); paint(ctx, '#f3eede', -34, -72, 26, 16, true, false);
  // tentacle arm (front)
  {
    const tipPos = tentacle(ctx, 14, -29, ten, 36 + 4 * sl, 11, ts, A.rage ? 7 : 4, A.seed, '#4f9a8c', '#e8b6c0', 0.5);
    if (sl > 0.2) crescent(ctx, 8, -26, 40, -0.2, 1.4, sl, 7);
    void tipPos;
  }
  ctx.restore();
  if (A.strike >= 0 && A.strike < 0.35) {
    const k = A.strike / 0.35;
    ctx.beginPath(); ctx.ellipse(18, -1, 16 + 36 * k, 4 + 8 * k, 0, 0, TAU); ctx.strokeStyle = rgba(160, 235, 225, 1 - k); ctx.lineWidth = 2.5; ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {   // drips / bubbles
    const p = (ts * 0.5 + i / 5) % 1;
    ctx.beginPath(); ctx.arc(-14 + i * 8, -60 + p * 56, 1.1 + hash(i) * 0.8, 0, TAU); flat(ctx, '#9fe0f0', 0.7 * (1 - p));
  }
}
BOSSES['Shadow Pirate'] = drawKraken;

// ---- Magma Titan: the golem body plus core, crown and volcano shoulders -------------------------
function titanExtras(ctx, A, t, pulse) {
  const ts = t * A.sp, core = 1 + 0.12 * Math.sin(ts * 4) + (A.rage ? 0.2 : 0);
  // ribcage arches around the core
  for (let i = -1; i <= 1; i += 2) {
    ctx.beginPath(); ctx.moveTo(i * 5, -57); ctx.quadraticCurveTo(i * 20, -50, i * 17, -33);
    ctx.strokeStyle = C('#2a1d1f'); ctx.lineWidth = 4.2; ctx.stroke();
    ctx.strokeStyle = C('#5a4845'); ctx.lineWidth = 2.2; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, -45, 13 * core, 0, TAU); flat(ctx, '#ff8a1f', 0.28);
  ctx.beginPath(); ctx.arc(0, -45, 9.4, 0, TAU); paint(ctx, '#1a1214', -9.4, -54.4, 18.8, 18.8, true, false);
  ctx.beginPath(); ctx.arc(0, -45, 7.4 * core, 0, TAU); flat(ctx, '#ff9a1f');
  ctx.beginPath(); ctx.arc(0, -45, 4.6 * core, 0, TAU); flat(ctx, A.rage ? '#ffffff' : '#fff0a0');
  for (let i = 0; i < 6; i++) {
    const a = ts * 1.5 + i * Math.PI / 3;
    line(ctx, Math.cos(a) * 4.8, -45 + Math.sin(a) * 4.8, Math.cos(a) * 8.6, -45 + Math.sin(a) * 8.6, 1, rgba(255, 120, 20, 0.8));
  }
  // crown of spikes with little flames
  for (let i = 0; i < 5; i++) {
    const x = -6 + i * 4.4, h = 8 + (i % 2) * 4;
    polyP(ctx, [x - 2.2, -77 - (i === 2 ? 3 : 0), x, -77 - h - (i === 2 ? 3 : 0), x + 2.2, -77 - (i === 2 ? 3 : 0)], '#2e2224', true);
    flame(ctx, x, -77 - h - (i === 2 ? 3 : 0), 2.2 + (A.rage ? 1.2 : 0), ts, i, 0.9);
  }
  // volcano peaks on shoulders with plumes
  for (const sx of [-23, 24]) {
    polyP(ctx, [sx - 8, -64, sx - 2, -80, sx + 2, -80, sx + 8, -64], '#3c2f2d');
    ctx.beginPath(); ctx.ellipse(sx, -79.5, 3.4, 1.4, 0, 0, TAU); flat(ctx, '#ff9a1f');
    flame(ctx, sx, -80, 3 + (A.rage ? 1.5 : 0), ts, sx, 0.9);
  }
  // lava drips from hands and chin
  for (let i = 0; i < 3; i++) {
    const p = (ts * 0.7 + i / 3) % 1;
    ctx.beginPath(); ctx.ellipse(-12 + i * 12, -24 + p * 22, 1.3, 2.4, 0, 0, TAU); flat(ctx, '#ff9a1f', 1 - p);
  }
  if (A.rage) emberField(ctx, ts, 10, 60, 70, 0.9, '#ffe066', 4);
  void pulse;
}
BOSSES['Lava Golem'] = (ctx, e, A, t) => drawGolem(ctx, e, A, t, true);

// ---- Frost Giant (wolf-sized box: a hunched brute) ----------------------------------------------
function iceChunk(ctx, pts, base = '#9fd6f5') {
  polyP(ctx, pts, base);
  const b = bbox(pts);
  ctx.beginPath(); ctx.moveTo(b[0] + b[2] * 0.2, b[1] + b[3] * 0.15); ctx.lineTo(b[0] + b[2] * 0.5, b[1] + b[3] * 0.1); ctx.lineTo(b[0] + b[2] * 0.3, b[1] + b[3] * 0.55);
  ctx.closePath(); flat(ctx, '#ffffff', 0.45);
}
function drawFrostGiant(ctx, e, A, t) {
  const w = A.wind >= 0 ? ease(A.wind) : 0, sl = slashAmt(A), hurt = A.hurt >= 0, ts = t * A.sp;
  const eyeCol = A.rage ? '#ffffff' : '#7fe9ff';
  const charging = A.state === 'charge';
  const legs = legsPose(A, 0.4, 0.1, w * 0.5);
  const hipY = drawBiped(ctx, legs, 9, 10.5, '#7fa6c4', '#4a6a86', '#dcecf7', -2);
  const lean = hurt ? -0.2 : charging ? 0.3 : lerp(0.18, -0.12, w) + 0.25 * sl;
  const clubA = hurt ? 3.0 : charging ? 1.3 : blend(A, [2.55 + Math.sin(ts * 1.6) * 0.04], [3.5], [1.0])[0];
  const armF = hurt ? [-0.6, 0] : charging ? [1.4, 1.5] : blend(A, [0.7, 1.8], [2.8, 3.2], [1.0, 1.1]);
  if (A.rage) aura(ctx, 0, -22, 36, 30, '#9fe0ff', t, 0.2);
  ctx.save();
  ctx.translate(-1, hipY + 3 + 2 * w);
  ctx.rotate(lean);
  // back arm (fur-wrapped)
  { const k = limb2(ctx, -11, -19, 9, hurt ? -1 : -0.2 + Math.sin(ts * 2) * 0.05, 9, hurt ? -0.5 : 0.35, 10, '#c8dcea'); iceChunk(ctx, [k.hx - 5, k.hy - 4, k.hx + 5, k.hy - 5, k.hx + 6, k.hy + 5, k.hx - 4, k.hy + 6], '#7fc2ea'); }
  // torso: hunched mass with fur mantle and ice armor plates
  polyP(ctx, [-18, -26, -4, -34, 14, -32, 22, -20, 18, -4, 6, 4, -12, 4, -20, -8], '#c8dcea');
  polyP(ctx, [-18, -26, -4, -34, -2, -22, -12, -12, -20, -8], '#a9c4d8', false);
  iceChunk(ctx, [-12, -29, 0, -33, 3, -21, -6, -15, -13, -19]);                      // pauldron / chest plates
  iceChunk(ctx, [4, -31, 14, -30, 19, -20, 16, -10, 6, -14], '#8ccbf0');
  iceChunk(ctx, [-9, -12, 7, -10, 5, 2, -8, 2], '#7fb8e0');
  for (let i = 0; i < 6; i++) polyP(ctx, [-16 + i * 6.4, -27 + Math.abs(i - 2) * 1.2, -14 + i * 6.4, -37 + (i % 2) * 3 + Math.abs(i - 2), -11.4 + i * 6.4, -27 + Math.abs(i - 2) * 1.2], '#f6fbff', false);   // fur mantle tufts
  boxP(ctx, -12, -6, 28, 4.4, 1.4, '#4a6a86');
  // head + helm with horns
  ellP(ctx, 11, -33, 8.2, 8, '#d9e8f2');
  polyP(ctx, [3, -35, 6, -43, 17, -43, 20, -35, 14, -37, 8, -37], '#8ccbf0');
  polyP(ctx, [4, -41, -1, -52, 8, -44], '#e9f6ff'); polyP(ctx, [17, -42, 24, -52, 20, -41], '#e9f6ff');
  eyeGlow(ctx, 14.8, -33.6, 1.9, eyeCol); eyeGlow(ctx, 9.4, -33.6, 1.6, eyeCol);
  boxP(ctx, 9, -28.6, 9, 2.4, 1, '#27384a');
  for (let i = 0; i < 4; i++) polyP(ctx, [9.6 + i * 2.1, -26.4, 10.6 + i * 2.1, -20 - (i % 2) * 3, 11.6 + i * 2.1, -26.4], '#e9f6ff', false);   // icicle beard
  // front arm + ice club
  {
    const k = limb2(ctx, 15, -22, 11, armF[0], 11, armF[1], 10, '#c8dcea', '#8ccbf0');
    ellP(ctx, k.hx, k.hy, 5.4, 5.4, '#dcecf7');
    const dx = Math.sin(clubA), dy = Math.cos(clubA), px = Math.cos(clubA), py = -Math.sin(clubA), L = 30;
    const tx = k.hx + dx * L, ty = k.hy + dy * L;
    polyP(ctx, [k.hx - px * 2.4 - dx * 6, k.hy - py * 2.4 - dy * 6, k.hx + px * 2.4 - dx * 6, k.hy + py * 2.4 - dy * 6, tx + px * 3.4, ty + py * 3.4, tx - px * 3.4, ty - py * 3.4], '#cfe9f8');
    // spiked ice head
    const hx = k.hx + dx * (L - 4), hy = k.hy + dy * (L - 4);
    iceChunk(ctx, [hx - px * 8, hy - py * 8, hx + dx * 10 - px * 4, hy + dy * 10 - py * 4, hx + dx * 14, hy + dy * 14, hx + dx * 10 + px * 4, hy + dy * 10 + py * 4, hx + px * 8, hy + py * 8, hx - dx * 6, hy - dy * 6], '#8ccbf0');
    for (const s of [-1, 1]) polyP(ctx, [hx + s * px * 6, hy + s * py * 6, hx + s * px * 12 + dx * 2, hy + s * py * 12 + dy * 2, hx + s * px * 5 + dx * 5, hy + s * py * 5 + dy * 5], '#e9f6ff');
    if (sl > 0.2) crescent(ctx, k.hx - 4, k.hy - 10, 38, -0.4, 1.5, sl, 7);
  }
  ctx.restore();
  // frost mist and snow
  for (let i = 0; i < 4; i++) {
    const p = (ts * 0.8 + i / 4) % 1;
    ctx.beginPath(); ctx.arc(24 + p * 14, -30 - p * 10, 2 + p * 4, 0, TAU); flat(ctx, '#e8f6ff', 0.5 * (1 - p));
  }
  for (let i = 0; i < 7; i++) {
    const p = (ts * 0.35 + i / 7) % 1;
    star4(ctx, -26 + i * 9, -62 + p * 62, 1.8, '#ffffff', 0.8 * Math.sin(p * Math.PI));
  }
  if (A.strike >= 0 && A.strike < 0.35) {
    const k = A.strike / 0.35;
    ctx.beginPath(); ctx.ellipse(22, -1, 14 + 34 * k, 4 + 8 * k, 0, 0, TAU); ctx.strokeStyle = rgba(200, 235, 255, 1 - k); ctx.lineWidth = 2.5; ctx.stroke();
  }
}
BOSSES['Ice Wolf'] = drawFrostGiant;

// ---- Idol of Ruin -------------------------------------------------------------------------------
function glyph(ctx, x, y, s, col, a, kind) {
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = clamp(a); ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.5, OW); ctx.lineCap = 'round';
  ctx.beginPath();
  if (kind === 0) { ctx.moveTo(-s, -s); ctx.lineTo(s, -s); ctx.lineTo(s, s); ctx.lineTo(-s, s); ctx.closePath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); }
  else if (kind === 1) { ctx.moveTo(-s, s); ctx.lineTo(0, -s); ctx.lineTo(s, s); ctx.moveTo(-s * 0.5, s * 0.2); ctx.lineTo(s * 0.5, s * 0.2); }
  else { ctx.arc(0, 0, s, 0, TAU); ctx.moveTo(0, -s); ctx.lineTo(0, s); }
  ctx.stroke(); ctx.restore();
}
function drawIdol(ctx, e, A, t) {
  const w = A.wind >= 0 ? ease(A.wind) : 0, sl = slashAmt(A), hurt = A.hurt >= 0, ts = t * A.sp;
  const lunging = A.state === 'lunge';
  const eyeCol = A.rage ? '#fff27a' : '#7dffb0';
  const hop = lunging ? Math.sin(Math.PI * clamp(A.st / 0.3)) * 24 : (A.walking ? Math.abs(Math.sin(A.ph)) * 3 : 0);
  const glow = 0.55 + 0.35 * Math.sin(ts * 3) + (A.rage ? 0.3 : 0) + w * 0.4;
  const lean = hurt ? -0.15 : lunging ? 0.55 : lerp(0.02, -0.12, w) + 0.1 * sl;
  const arms = hurt ? [-0.7, -0.2] : lunging ? [1.4, 1.5] : blend(A, [0.2, 0.25], [2.9, 3.0], [1.1, 1.2]);
  if (A.rage) aura(ctx, 0, -36, 28, 44, '#7dffb0', t, 0.16);
  ctx.save();
  ctx.translate(0, -hop);
  ctx.rotate(lean * 0.4);
  // floating stone shards
  for (let i = 0; i < (A.rage ? 5 : 3); i++) {
    const a = ts * 1.3 + i * TAU / 5, r = 26 + (i % 2) * 5;
    polyP(ctx, [Math.cos(a) * r - 2.4, -34 + Math.sin(a) * 18 - 2, Math.cos(a) * r + 2.6, -34 + Math.sin(a) * 18 - 1, Math.cos(a) * r, -34 + Math.sin(a) * 18 + 3.4], '#6a6358');
  }
  // legs: two stone pillars
  const step = A.walking ? Math.sin(A.ph) * 2 : 0;
  boxP(ctx, -12, -16 - Math.max(0, step), 10, 16 + Math.max(0, step), 1.5, '#6a6358');
  boxP(ctx, 2, -16 + Math.min(0, step), 11, 16 - Math.min(0, step), 1.5, '#7a7366');
  boxP(ctx, -15, -5, 14, 5, 1.5, '#554f46'); boxP(ctx, 0, -5, 16, 5, 1.5, '#5f584d');
  ctx.save();
  ctx.rotate(lean * 0.6);
  // back arm slab
  { const k = limb2(ctx, -15, -44, 11, arms[0] - 0.4, 11, arms[1] - 0.4, 10, '#5f584d'); boxP(ctx, k.hx - 6, k.hy - 5, 12, 11, 2, '#6a6358'); }
  // torso: stacked carved blocks
  polyP(ctx, [-17, -16, 17, -16, 19, -34, 16, -52, -16, -52, -19, -34], '#7a7366');
  polyP(ctx, [-17, -16, -6, -16, -8, -52, -16, -52, -19, -34], '#8a8374', false);
  polyP(ctx, [8, -16, 17, -16, 19, -34, 16, -52, 7, -52], '#5f584d', false);
  boxP(ctx, -13, -34, 26, 4, 1, '#554f46');
  glyph(ctx, -7, -26, 3.4, '#7dffb0', glow, 0); glyph(ctx, 6, -26, 3.4, '#7dffb0', glow, 1); glyph(ctx, 0, -43, 3.8, '#7dffb0', glow, 2);
  // moss
  for (const [mx, my, r] of [[-14, -20, 4], [12, -48, 3.4], [-3, -17, 3]]) { ctx.beginPath(); ctx.ellipse(mx, my, r * 1.5, r * 0.8, 0, 0, TAU); flat(ctx, '#4f8a3a', 0.9); }
  // vines wrapping the body
  for (let i = 0; i < 3; i++) {
    const y0 = -48 + i * 11 + Math.sin(ts * 2 + i) * 0.8;
    ctx.beginPath(); ctx.moveTo(-18, y0); ctx.quadraticCurveTo(0, y0 + 9, 18, y0 - 2);
    ctx.lineCap = 'round'; ctx.strokeStyle = C(OUTL); ctx.lineWidth = 3.6; ctx.stroke();
    ctx.strokeStyle = C('#3f9b4d'); ctx.lineWidth = 2.2; ctx.stroke();
    leaf(ctx, -10 + i * 9, y0 + 5, 1 + i * 1.3, 5, '#7fd35a'); leaf(ctx, 8 - i * 5, y0 + 2, -1 + i, 4.4, '#8ee06a');
  }
  ctx.beginPath(); ctx.arc(14, -49, 2, 0, TAU); flat(ctx, '#ffd24a'); ctx.beginPath(); ctx.arc(14, -49, 1, 0, TAU); flat(ctx, '#ff9ab0');   // flower
  // headdress: stepped stone feathers
  for (let i = -2; i <= 2; i++) polyP(ctx, [i * 6 - 2.6, -66, i * 6, -78 - (2 - Math.abs(i)) * 4, i * 6 + 2.6, -66], i % 2 ? '#6a6358' : '#7a7366');
  boxP(ctx, -14, -68, 30, 5, 1.5, '#554f46');
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-9 + i * 7, -65.4, 1.4, 0, TAU); flat(ctx, '#7dffb0', glow); }
  // carved face: big square mask
  boxP(ctx, -14, -64, 30, 20, 2.5, '#8a8374');
  polyP(ctx, [-14, -58, 16, -58, 16, -54, -14, -54], '#554f46', false);                // brow ridge
  polyP(ctx, [-9, -55, -3, -55, -5, -50, -9, -52], '#1a2a22', false);                  // eye sockets
  polyP(ctx, [4, -55, 12, -55, 12, -52, 8, -50], '#1a2a22', false);
  eyeGlow(ctx, -5.4, -53, A.rage ? 2.8 : 2.2, eyeCol, 0.7 + 0.3 * glow); eyeGlow(ctx, 8.4, -53, A.rage ? 2.8 : 2.2, eyeCol, 0.7 + 0.3 * glow);
  polyP(ctx, [0, -53, 3, -53, 4.4, -47, -1.4, -47], '#6a6358', false);                  // nose
  boxP(ctx, -8, -47, 20, 3.6, 1, '#1a2a22');
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.rect(-7 + i * 3.8, -47, 2, 2.2 + (i % 2)); flat(ctx, '#d9d3c0'); }
  line(ctx, -12, -62, -9, -56, OW * 0.8, 'rgba(30,25,20,0.7)'); line(ctx, 10, -48, 13, -44, OW * 0.8, 'rgba(30,25,20,0.7)');   // cracks
  // front arm slab, fist
  {
    const k = limb2(ctx, 17, -44, 12, arms[0], 12, arms[1], 11, '#7a7366', '#8a8374');
    boxP(ctx, k.hx - 7, k.hy - 6, 14, 13, 2, '#8a8374');
    glyph(ctx, k.hx, k.hy, 2.6, '#7dffb0', glow, 0);
    for (let i = 0; i < 2; i++) leaf(ctx, k.hx - 4 + i * 6, k.hy - 6, i * 2 - 1, 5, '#7fd35a', false);
    if (sl > 0.2 || lunging) crescent(ctx, k.hx - 6, k.hy - 6, 28, -0.8, 1.0, lunging ? 0.7 : sl, 6);
  }
  ctx.restore();
  // vine tendrils lashing (rage: more)
  for (let i = 0; i < (A.rage ? 4 : 2); i++) tendril(ctx, -14, -30 - i * 8, Math.PI + 0.4 - i * 0.3, 20 + i * 3, ts, i * 1.7, '#3f9b4d', '#7fd35a');
  ctx.restore();
  for (let i = 0; i < 3; i++) {   // leaves drifting
    const p = (ts * 0.35 + i / 3) % 1;
    leaf(ctx, -16 + i * 16 + Math.sin(p * 8 + i) * 5, -6 - p * 70, p * 5 + i, 5, '#7fd35a', false);
  }
}
BOSSES['Vine Ninja'] = drawIdol;

// ---- Dark Overlord (drone-sized box: a hovering warlord) --------------------------------------
function drawOverlord(ctx, e, A, t) {
  const w = A.wind >= 0 ? ease(A.wind) : 0, sl = slashAmt(A), hurt = A.hurt >= 0, ts = t * A.sp;
  const dive = A.state === 'dive';
  const eyeCol = A.rage ? '#ffffff' : '#4fc3ff';
  const hover = 15 + Math.sin(ts * 2.4 + A.seed) * 3 + 5 * w - (dive ? 9 : 0);
  const tilt = hurt ? -0.2 : dive ? 0.55 : A.walking ? 0.1 : -0.12 * w;
  const armF = hurt ? [-0.9, -0.3] : dive ? [1.5, 1.6] : blend(A, [0.5, 1.7], [2.8, 3.0], [1.3, 1.5]);
  const armB = hurt ? [-1.2, -0.7] : blend(A, [-0.4, 0.5], [-1.9, -2.4], [-0.8, -0.4]);
  if (A.rage) aura(ctx, 0, -30 - hover * 0.3, 32, 36, '#3a7fe0', t, 0.2);
  ctx.save();
  ctx.translate(0, -hover);
  ctx.rotate(tilt);
  // cape behind
  {
    const wv = (k) => Math.sin(ts * 4 + k) * (3 + (A.walking ? 3 : 0) + (dive ? 6 : 0));
    ctx.beginPath(); ctx.moveTo(-8, -38);
    ctx.quadraticCurveTo(-28, -30 + wv(0), -34 + wv(1), -4 + wv(2));
    ctx.lineTo(-26 + wv(3), 8); ctx.lineTo(-18 + wv(4), 2 + wv(1) * 0.3); ctx.lineTo(-10 + wv(5), 9); ctx.lineTo(-3, 0); ctx.lineTo(6, -22); ctx.closePath();
    paint(ctx, '#1b2238', -36, -38, 36, 48);
    ctx.beginPath(); ctx.moveTo(-34 + wv(1), -4 + wv(2)); ctx.lineTo(-26 + wv(3), 8); ctx.lineTo(-18 + wv(4), 2 + wv(1) * 0.3); ctx.lineTo(-10 + wv(5), 9);
    ctx.strokeStyle = C('#4fc3ff'); ctx.lineWidth = OW * 1.6; ctx.stroke();
  }
  // thruster skirt
  thruster(ctx, -6, 6, 9 * (dive ? 1.9 : 1 + w), t, 0); thruster(ctx, 6, 6, 9 * (dive ? 1.9 : 1 + w), t, 1.4); thruster(ctx, 0, 8, 11 * (dive ? 1.9 : 1 + w), t, 2.5);
  polyP(ctx, [-13, -8, 13, -8, 9, 5, 3, 8, -3, 8, -9, 5], '#3b465c');
  polyP(ctx, [-13, -8, -3, -8, -3, 8, -9, 5], '#2a3342', false);
  // back arm (floating gauntlet)
  { const k = limb2(ctx, -10, -30, 9, armB[0], 9, armB[1], 7, '#4a5668'); boxP(ctx, k.hx - 5, k.hy - 5, 10, 10, 2.5, '#6b819a'); ctx.beginPath(); ctx.arc(k.hx, k.hy, 2, 0, TAU); flat(ctx, eyeCol); }
  // torso armor
  polyP(ctx, [-15, -38, 15, -38, 17, -22, 11, -6, -11, -6, -17, -22], '#6b819a');
  polyP(ctx, [-15, -38, -4, -38, -6, -18, -11, -6, -17, -22], '#8fa0b4', false);
  polyP(ctx, [5, -38, 15, -38, 17, -22, 11, -6, 6, -12], '#4a5668', false);
  boxP(ctx, -11, -14, 22, 4, 1, '#2a3342');
  // chest reactor
  ctx.beginPath(); ctx.arc(1, -26, 6.4, 0, TAU); paint(ctx, '#1a2030', -5.4, -32.4, 12.8, 12.8, true, false);
  ctx.beginPath(); ctx.arc(1, -26, 4.2 + 0.5 * Math.sin(ts * 6), 0, TAU); flat(ctx, eyeCol);
  ctx.beginPath(); ctx.arc(1, -26, 2, 0, TAU); flat(ctx, '#ffffff');
  for (const [x1, y1, x2, y2] of [[-13, -34, -13, -20], [14, -34, 14, -20]]) line(ctx, x1, y1, x2, y2, 1.1, rgba(79, 195, 255, 0.8));
  // pauldrons with spikes
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * 17, -36, 8, 6.4, 0, 0, TAU); paint(ctx, '#4a5668', s * 17 - 8, -42.4, 16, 12.8);
    polyP(ctx, [s * 17 - 3, -40, s * 17 + s * 1, -50, s * 17 + 3, -40], '#c9d6e6');
    line(ctx, s * 17 - 5, -35, s * 17 + 5, -35, 1.2, rgba(79, 195, 255, 0.9));
  }
  // helm: horned, glowing visor
  ctx.beginPath(); ctx.rect(-3, -44, 8, 6); flat(ctx, '#2a3342');
  polyP(ctx, [-8, -42, -8, -52, -3, -58, 6, -58, 11, -52, 11, -42, 5, -39, -3, -39], '#6b819a');
  polyP(ctx, [-8, -52, -3, -58, 1, -58, -2, -44, -8, -42], '#8fa0b4', false);
  polyP(ctx, [-6, -57, -12, -70, -2, -60], '#c9d6e6'); polyP(ctx, [8, -57, 14, -70, 4, -60], '#c9d6e6');                // horns
  polyP(ctx, [-6, -50, 10, -50, 10, -46, -4, -46], '#0e1624', false);                                                      // visor slit
  ctx.beginPath(); ctx.rect(-4, -49, 13, 2.4); flat(ctx, eyeCol, 0.95); ctx.beginPath(); ctx.rect(-4, -49, 13, 2.4); ctx.strokeStyle = rgba(255, 255, 255, 0.9); ctx.lineWidth = 0.7; ctx.stroke();
  ctx.beginPath(); ctx.arc(2.5, -48, A.rage ? 9 : 6, 0, TAU); flat(ctx, eyeCol, A.rage ? 0.25 : 0.14);
  line(ctx, 2, -58, 2, -41, 1.4, C('#4a5668'));
  // front arm + energy orb / blade
  {
    const k = limb2(ctx, 11, -31, 10, armF[0], 10, armF[1], 7.4, '#6b819a', '#8fa0b4');
    boxP(ctx, k.hx - 5.4, k.hy - 5.4, 11, 11, 2.5, '#8fa0b4');
    const orb = 3.2 + 7 * w + (A.strike >= 0 && A.strike < 0.3 ? 8 * (1 - A.strike / 0.3) : 0);
    ctx.beginPath(); ctx.arc(k.hx + 3, k.hy - 6 - orb * 0.4, orb * 1.8, 0, TAU); flat(ctx, '#4fc3ff', 0.2);
    ctx.beginPath(); ctx.arc(k.hx + 3, k.hy - 6 - orb * 0.4, orb, 0, TAU); flat(ctx, '#4fc3ff', 0.9);
    ctx.beginPath(); ctx.arc(k.hx + 3, k.hy - 6 - orb * 0.4, orb * 0.5, 0, TAU); flat(ctx, '#ffffff');
    zap(ctx, k.hx + 3, k.hy - 6 - orb * 0.4, 14, -30, ts, 1, '#bfe6ff', 3.5, 1.3);
    if (sl > 0.2) crescent(ctx, k.hx - 6, k.hy, 30, -0.9, 0.9, sl, 7);
  }
  // crackling energy
  const nz = (A.rage ? 4 : 1) + (w > 0.3 ? 2 : 0);
  for (let i = 0; i < nz; i++) {
    const a = ts * 0.6 + i * 1.7;
    zap(ctx, Math.cos(a) * 17, -26 + Math.sin(a) * 14, Math.cos(a + 1.1) * 25, -28 + Math.sin(a + 1.1) * 20, ts, i * 5, '#ffffff', 3, 1.2);
  }
  ctx.restore();
  if (dive) for (let i = 0; i < 5; i++) line(ctx, -20 - i * 3, -hover - 36 + i * 9, -48 - i * 6, -hover - 44 + i * 10, 2, rgba(190, 235, 255, 0.5));
}
BOSSES.Drone = drawOverlord;

export function drawBoss(ctx, e, t = 0) { drawEnemy(ctx, e, t); }
