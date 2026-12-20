// Health-boost art for Super Fighting Bros: food and meal pickups, floating "+N" heal numbers, heart ring burst.
// Canvas 2D only. World space (x = centre, y = feet). Deterministic (no Math.random). Every draw is save/restore balanced.
export const HEAL_NUMBER_TIME = 0.9;
export const HEAL_RING_TIME = 0.6;
const BOUNCE_TIME = 0.4, BLINK_TIME = 3;
const TAU = Math.PI * 2;
const FONT = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
const GREEN = '#5dff7a', GREEN_DARK = '#0a3d1a';

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, a = 0, b = 1) => { v = num(v, a); return v < a ? a : v > b ? b : v; };
const R = (r) => Math.max(0.01, num(r, 0.01));

function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, R(rx), R(ry), 0, 0, TAU); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, R(r), 0, TAU); }

// Heart outline centred at (x, y), size s (half width).
function heart(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.8, y - s * 1.2, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.8, y - s * 1.2, x + s * 1.6, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

function apple(ctx) {
  ellipse(ctx, 0, -9, 9, 8.5); ctx.fillStyle = '#d9333f'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#7a1018'; ctx.stroke();
  ellipse(ctx, -3.5, -12, 2.6, 3.6); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#5a3a1a'; ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(1.5, -21); ctx.stroke();
  ellipse(ctx, 5, -19, 4, 2); ctx.fillStyle = '#4fcf6a'; ctx.fill();
}

function drumstick(ctx) {
  ctx.lineCap = 'round';
  ctx.lineWidth = 4; ctx.strokeStyle = '#f3ead8'; ctx.beginPath(); ctx.moveTo(-3, -6); ctx.lineTo(-11, -1); ctx.stroke();
  circle(ctx, -12, -1, 2.6); ctx.fillStyle = '#f3ead8'; ctx.fill();
  ellipse(ctx, 3, -12, 10, 8); ctx.fillStyle = '#b8621f'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#6a3410'; ctx.stroke();
  ellipse(ctx, 0, -15, 5, 2.6); ctx.fillStyle = 'rgba(255,214,150,0.6)'; ctx.fill();
}

// Golden plate with a cloche lifted off it, glowing.
function meal(ctx, t) {
  const pulse = 0.5 + 0.5 * Math.sin(num(t) * 5);
  const g = ctx.createRadialGradient(0, -12, 2, 0, -12, 30);
  g.addColorStop(0, `rgba(255,236,140,${(0.5 + 0.25 * pulse).toFixed(3)})`); g.addColorStop(1, 'rgba(255,200,60,0)');
  ctx.fillStyle = g; circle(ctx, 0, -12, 30); ctx.fill();
  ellipse(ctx, 0, -5, 17, 6); ctx.fillStyle = '#c99a1c'; ctx.fill();
  ellipse(ctx, 0, -7, 15, 5); ctx.fillStyle = '#f6d65a'; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = '#8a6410'; ctx.stroke();
  // food on the plate
  ellipse(ctx, 0, -10, 8, 4.5); ctx.fillStyle = '#b8621f'; ctx.fill();
  circle(ctx, -3, -12, 2); ctx.fillStyle = '#4fcf6a'; ctx.fill();
  // cloche, tilted up and off to the side
  ctx.save();
  ctx.translate(11, -14 - pulse * 1.5); ctx.rotate(-0.5);
  ctx.beginPath(); ctx.arc(0, 0, 11, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = '#e8eef5'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#7d8b9a'; ctx.stroke();
  circle(ctx, 0, -12, 2); ctx.fillStyle = '#f6d65a'; ctx.fill();
  ctx.restore();
  // sparkles
  for (let i = 0; i < 3; i++) {
    const a = num(t) * 2 + i * 2.1, k = 0.5 + 0.5 * Math.sin(num(t) * 6 + i * 1.7);
    ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.55 * k).toFixed(3)})`;
    ctx.fillRect(Math.cos(a) * 18 - 1, -14 + Math.sin(a) * 9 - 1, 2.4, 2.4);
  }
}

export function drawPickup(ctx, pickup, t = 0) {
  const age = Math.max(0, num(pickup.age)), life = num(pickup.life, 10);
  const x = num(pickup.x), y = num(pickup.y);
  const u = clamp(age / BOUNCE_TIME);
  const lift = u < 1 ? Math.abs(Math.sin(u * Math.PI * 2.5)) * (1 - u) * 26 : 0;
  const left = life - age;
  const blinkOff = left < BLINK_TIME && Math.floor(num(t) * 8) % 2 === 0;
  ctx.save();
  // ground shadow shrinks as the item is airborne
  ctx.globalAlpha = blinkOff ? 0.2 : 1;
  ellipse(ctx, x, y, 14 - lift * 0.2, 4.5); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  ctx.translate(x, y - lift - Math.sin(num(t) * 4) * 1.2);
  ctx.globalAlpha = blinkOff ? 0.35 : 1;
  if (pickup.kind === 'meal') meal(ctx, t);
  else if ((parseInt(String(pickup.id).replace(/\D/g, ''), 10) || 0) % 2 === 1) apple(ctx);
  else drumstick(ctx);
  ctx.restore();
}

// Green "+N" floating up over HEAL_NUMBER_TIME seconds.
export function drawHealNumber(ctx, x, y, amount, age) {
  age = num(age, -1);
  if (!(age >= 0 && age <= HEAL_NUMBER_TIME)) return;
  const k = age / HEAL_NUMBER_TIME;
  const rise = 38 * (1 - (1 - k) * (1 - k));
  const alpha = k < 0.65 ? 1 : clamp(1 - (k - 0.65) / 0.35);
  const pop = k < 0.15 ? 1 + (0.15 - k) * 4 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `900 ${Math.round(20 * pop)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = GREEN_DARK;
  const label = `+${Math.round(num(amount))}`;
  const tx = num(x), ty = num(y) - 56 - rise;
  ctx.strokeText(label, tx, ty);
  ctx.fillStyle = GREEN; ctx.fillText(label, tx, ty);
  ctx.restore();
}

// Ring of hearts bursting outward around the collector over HEAL_RING_TIME seconds.
export function drawHealRing(ctx, x, y, age) {
  age = num(age, -1);
  if (!(age >= 0 && age <= HEAL_RING_TIME)) return;
  const k = age / HEAL_RING_TIME;
  const e = 1 - (1 - k) * (1 - k);
  const rx = 12 + 34 * e, ry = rx * 0.45, cy = num(y) - 30 - 14 * e;
  ctx.save();
  ctx.globalAlpha = clamp(1 - k * k);
  ctx.lineWidth = 2; ctx.strokeStyle = GREEN; ellipse(ctx, num(x), cy, rx, ry); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + k * 2;
    const hx = num(x) + Math.cos(a) * rx, hy = cy + Math.sin(a) * ry - 10 * e;
    heart(ctx, hx, hy, 3.2 + 1.5 * (1 - k));
    ctx.fillStyle = i % 2 ? '#ff6f86' : GREEN; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  }
  ctx.restore();
}
