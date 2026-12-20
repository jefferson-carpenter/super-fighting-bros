// The weapon strip in the HUD: pure geometry shared by drawing (ui.js) and touch hit tests (touch.js).
// Slot index -1 is FISTS, 0..MAX_STOCK-1 the stock slots. Logical 640x360 px.
import { MAX_STOCK } from './weapons.js';

export const TOUCH_SLOT = 44;              // tap target size on touch devices
export const COMPACT_SLOT = { w: 30, h: 26 };
export const SLOT_GAP = 4;
export const STRIP_Y = 62;                  // just under the 56 px player panels (which end at y 60)
export const STRIP_EDGE = 8;                // distance from the left / right screen edge
export const TOUCH_P2_RIGHT = 586;          // on touch the pause button (x 590..634) sits at the right edge, so P2's strip stops short of it
export const SLOT_IDS = Array.from({ length: MAX_STOCK + 1 }, (_, i) => i - 1); // [-1, 0, 1, 2]

export function slotSize(touch) { return touch ? { w: TOUCH_SLOT, h: TOUCH_SLOT } : { ...COMPACT_SLOT }; }

// Rects for one hero's strip: [{slot: -1..2, x, y, w, h}], fists first. player 0 sits on the left, player 1 (2P only) on the right.
export function stripRects(player, touch) {
  const { w, h } = slotSize(touch);
  const total = SLOT_IDS.length * w + (SLOT_IDS.length - 1) * SLOT_GAP;
  const x0 = player === 0 ? STRIP_EDGE : (touch ? TOUCH_P2_RIGHT : 640 - STRIP_EDGE) - total;
  return SLOT_IDS.map((slot, i) => ({ slot, x: x0 + i * (w + SLOT_GAP), y: STRIP_Y, w, h }));
}
export function stripBounds(player, touch) {
  const r = stripRects(player, touch);
  const last = r[r.length - 1];
  return { x: r[0].x, y: STRIP_Y, w: last.x + last.w - r[0].x, h: r[0].h };
}
// The uses count is drawn under the selected slot: a 12 px strip of text below it.
export const COUNT_H = 12;
export function countRect(player, slot, touch) {
  const r = stripRects(player, touch).find((q) => q.slot === slot);
  return r ? { x: r.x, y: r.y + r.h, w: r.w, h: COUNT_H } : null;
}
export function slotAt(player, x, y, touch) {
  const r = stripRects(player, touch).find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
  return r ? r.slot : null;
}
// Every other piece of HUD the strips must not touch (player panels, banner, difficulty label, pause button, boss bar).
export const HUD_OTHER_RECTS = {
  panelP1: { x: 4, y: 4, w: 178, h: 56 },
  panelP2: { x: 458, y: 4, w: 178, h: 56 },
  banner: { x: 196, y: 4, w: 248, h: 40 },
  difficulty: { x: 255, y: 48, w: 130, h: 16 }, // the label is centred and about 110 px wide; 130 leaves slack
  pause: { x: 590, y: 64, w: 44, h: 44 },
};
