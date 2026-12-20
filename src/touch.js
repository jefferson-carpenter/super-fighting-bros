// On-screen touch controls: pure logic, no DOM. Coordinates are logical 640x360 canvas pixels.
// Each pointer id is owned by the first control it lands on and keeps it until released.
import { slotAt } from './stockhud.js';
export const TOUCH_DEADZONE = 0.3; // same as the gamepad (input.js)

const STICK_R = 44, STICK_HIT = 56, BTN_R = 28, BTN_HIT = 30;
export const PAUSE_RECT = { x: 590, y: 64, w: 44, h: 44 };

function playerLayout(side, solo) {
  // side 'left': stick far left, buttons just right of it. 'right' mirrors; solo puts buttons in the right corner.
  const stick = { x: side === 'left' ? 62 : 578, y: 292, r: STICK_R, hit: STICK_HIT };
  let punch, kick;
  if (solo) { punch = { x: 516, y: 298 }; kick = { x: 584, y: 298 }; }
  else if (side === 'left') { punch = { x: 150, y: 300 }; kick = { x: 214, y: 300 }; }
  else { punch = { x: 490, y: 300 }; kick = { x: 426, y: 300 }; }
  return {
    stick,
    punch: { ...punch, r: BTN_R, hit: BTN_HIT },
    kick: { ...kick, r: BTN_R, hit: BTN_HIT },
  };
}

const inCircle = (c, x, y) => Math.hypot(x - c.x, y - c.y) <= c.hit;
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export function createTouchControls({ players = 1 } = {}) {
  const base = players === 2 ? [playerLayout('left', false), playerLayout('right', false)] : [playerLayout('left', true)];
  const owners = new Map(); // pointerId -> { player, control }
  const knob = base.map((p) => ({ x: p.stick.x, y: p.stick.y }));
  const held = base.map(() => ({ punch: false, kick: false }));
  const stickOwner = base.map(() => null);
  let pause = false;
  const pendingSlot = base.map(() => null); // a tap on a HUD weapon slot: one selectSlot intent, then cleared

  function recompute() {
    for (const h of held) { h.punch = false; h.kick = false; }
    for (const { player, control } of owners.values()) if (control !== 'stick') held[player][control] = true;
  }
  function setKnob(player, x, y) {
    const s = base[player].stick;
    let dx = x - s.x, dy = y - s.y;
    const d = Math.hypot(dx, dy);
    if (d > s.r) { dx = dx / d * s.r; dy = dy / d * s.r; }
    knob[player] = { x: s.x + dx, y: s.y + dy };
  }

  return {
    pointerDown(id, x, y) {
      if (owners.has(id)) return null;
      if (inRect(PAUSE_RECT, x, y)) { pause = true; return 'pause'; }
      for (let p = 0; p < base.length; p++) { // the weapon strip under each health bar (44 px slots on touch)
        const slot = slotAt(p, x, y, true);
        if (slot !== null) { pendingSlot[p] = slot; return `p${p}.slot${slot}`; }
      }
      for (let p = 0; p < base.length; p++) {
        if (stickOwner[p] == null && inCircle(base[p].stick, x, y)) {
          owners.set(id, { player: p, control: 'stick' }); stickOwner[p] = id; setKnob(p, x, y);
          return `p${p}.stick`;
        }
        for (const control of ['punch', 'kick']) {
          if (inCircle(base[p][control], x, y) && !held[p][control]) {
            owners.set(id, { player: p, control }); held[p][control] = true;
            return `p${p}.${control}`;
          }
        }
      }
      return null;
    },
    pointerMove(id, x, y) {
      const o = owners.get(id);
      if (o && o.control === 'stick') setKnob(o.player, x, y);
    },
    pointerUp(id) {
      const o = owners.get(id);
      if (!o) return;
      owners.delete(id);
      if (o.control === 'stick') { stickOwner[o.player] = null; knob[o.player] = { x: base[o.player].stick.x, y: base[o.player].stick.y }; }
      recompute();
    },
    cancelAll() {
      owners.clear(); pause = false; pendingSlot.fill(null);
      base.forEach((p, i) => { stickOwner[i] = null; knob[i] = { x: p.stick.x, y: p.stick.y }; });
      recompute();
    },
    intents() {
      return base.map((p, i) => {
        const nx = (knob[i].x - p.stick.x) / p.stick.r, ny = (knob[i].y - p.stick.y) / p.stick.r;
        const out = {
          x: (nx > TOUCH_DEADZONE ? 1 : 0) - (nx < -TOUCH_DEADZONE ? 1 : 0),
          y: (ny > TOUCH_DEADZONE ? 1 : 0) - (ny < -TOUCH_DEADZONE ? 1 : 0),
          punch: held[i].punch, kick: held[i].kick,
        };
        if (pendingSlot[i] !== null) { out.selectSlot = pendingSlot[i]; pendingSlot[i] = null; }
        return out;
      });
    },
    layout() {
      return {
        players: base.map((p, i) => ({
          stick: { ...p.stick, knob: { ...knob[i] }, active: stickOwner[i] != null },
          punch: { ...p.punch, held: held[i].punch },
          kick: { ...p.kick, held: held[i].kick },
        })),
        pause: { ...PAUSE_RECT },
      };
    },
    pausePressed() { const v = pause; pause = false; return v; },
  };
}
