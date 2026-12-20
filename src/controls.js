// Pure helpers that turn raw keys / gamepad state into game intents and menu actions.
import { intentFromKeys, intentFromGamepad, KEYMAPS } from './input.js';
import { handle, setTipsPage, inHitStop, openIsland } from './scenes.js';
import { tapTarget, FINISH_RECT } from './ui.js';
import { canStart } from './save.js';

export const IDLE = { x: 0, y: 0, punch: false, kick: false, swap: false };

export function mergeIntents(...list) {
  const out = { x: 0, y: 0, punch: false, kick: false, swap: false };
  for (const i of list) {
    if (!i) continue;
    out.x = Math.max(-1, Math.min(1, out.x + i.x));
    out.y = Math.max(-1, Math.min(1, out.y + i.y));
    out.punch = out.punch || i.punch;
    out.kick = out.kick || i.kick;
    out.swap = out.swap || !!i.swap;
    if (Number.isInteger(i.selectSlot)) out.selectSlot = i.selectSlot; // a touch tap on a weapon slot
  }
  return out;
}

// Intents array for a session: solo merges both keyboard halves and both pads into the lone hero.
export function buildIntents(keys, pads, players, touch = []) {
  const k1 = intentFromKeys(keys, 'p1'), k2 = intentFromKeys(keys, 'p2');
  const g1 = intentFromGamepad(pads?.[0] ?? null), g2 = intentFromGamepad(pads?.[1] ?? null);
  if (players === 1) return [mergeIntents(k1, k2, g1, g2, touch[0])];
  return [mergeIntents(k1, g1, touch[0]), mergeIntents(k2, g2, touch[1])];
}

// Touch taps on menus go through handle(), so locked levels and the confirm lockout still apply.
// Returns 'fullscreen' when the tap asks main.js for fullscreen, true if the game acted, else false.
export function applyTap(state, x, y) {
  const t = tapTarget(state, x, y);
  if (!t) return false;
  if (t.type === 'fullscreen') return 'fullscreen';
  if (t.type === 'item') { if (state.lockout > 0) return false; state.index = t.index; handle(state, 'confirm'); }
  else if (t.type === 'level') { if (!canStart(state.progress, t.n)) return false; state.cursor = t.n; state.diffFocus = false; handle(state, 'confirm'); }
  else if (t.type === 'island') { state.diffFocus = false; openIsland(state, t.world); } // a locked island only shows its toast
  else if (t.type === 'page') setTipsPage(state, t.n);
  else handle(state, t.type);
  return true;
}

// One pointerdown. During play it feeds the on-screen controls (the pause button pauses and releases
// every finger); in menus it is a tap. A finger that starts in a menu never owns a control, so a tap
// that begins play cannot punch on the first play frame.
export function touchPointerDown(state, touch, id, x, y) {
  if (state.scene === 'play') {
    if (state.session?.waitingForChest && x >= FINISH_RECT.x && x <= FINISH_RECT.x + FINISH_RECT.w && y >= FINISH_RECT.y && y <= FINISH_RECT.y + FINISH_RECT.h) {
      handle(state, 'finish'); return 'finish';
    }
    const r = touch.pointerDown(id, x, y);
    if (r === 'pause') { touch.cancelAll(); handle(state, 'pause'); }
    return r;
  }
  return applyTap(state, x, y);
}

// Per frame: anything but live play releases every touch (pause, results, ...).
export function touchIntents(state, touch) {
  if (state.scene !== 'play') { touch.cancelAll(); return []; }
  if (inHitStop(state)) return []; // frozen: a slot tap stays pending (intents() would consume it) until the first live frame
  return touch.intents();
}

// Swap keys tapped between frames. While the game is frozen for the power hit-stop they stay buffered for the first live frame.
export function swapTapsFor(state, kb) {
  if (state.scene === 'play' && inHitStop(state)) return new Set();
  return kb.takeSwapTaps();
}

const KEY_ACTIONS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm', KeyF: 'confirm',
};
export const GAME_KEYS = new Set([...Object.keys(KEY_ACTIONS), 'Escape', 'Tab', 'KeyG', 'KeyK', 'KeyL', 'KeyH', 'Semicolon']);

export function actionForKey(code, scene) {
  if (scene === 'play') { // F is the P1 punch in play, so it must never act as a menu confirm there
    if (code === 'Enter' || code === 'Space') return 'finish'; // skips the end-of-level chest wait
    if (code === 'KeyF') return null;
  }
  if (code === 'Escape') return scene === 'play' || scene === 'paused' ? 'pause' : 'back';
  if (code === 'KeyG' && scene !== 'play') return 'back';
  if (code === 'Tab') return scene === 'levelSelect' ? 'difficulty' : null; // cycles Easy / Normal / Hard
  return KEY_ACTIONS[code] ?? null;
}

// Edge-detected menu actions from a pad. prev is a mutable {key:boolean} memory.
export function actionsForPad(pad, prev, scene) {
  const out = [];
  if (!pad) return out;
  const p = (i) => !!pad.buttons?.[i]?.pressed;
  const sx = pad.axes?.[0] ?? 0, sy = pad.axes?.[1] ?? 0;
  const now = {
    up: p(12) || sy < -0.5, down: p(13) || sy > 0.5, left: p(14) || sx < -0.5, right: p(15) || sx > 0.5,
    confirm: p(0), back: p(1), start: p(9), finish: p(3), select: p(8), lb: p(4), rb: p(5),
  };
  for (const k of Object.keys(now)) {
    if (now[k] && !prev[k]) {
      if (k === 'start') out.push(scene === 'play' || scene === 'paused' ? 'pause' : 'confirm');
      else if (k === 'back') out.push(scene === 'play' ? null : 'back');
      else if (k === 'finish') out.push(scene === 'play' ? 'finish' : null);
      else if (k === 'select') out.push(scene === 'levelSelect' ? 'difficulty' : null);
      else if (k === 'lb' || k === 'rb') out.push(scene === 'howToPlay' ? (k === 'lb' ? 'left' : 'right') : null); // bumpers turn the How to play pages
      else out.push(k);
    }
    prev[k] = now[k];
  }
  return out.filter(Boolean);
}

const SWAP_CODES = new Set([...KEYMAPS.p1.swap, ...KEYMAPS.p2.swap]);

// Keyboard state: pure so modifier and repeat handling can be tested.
export function createKeyboard() {
  const keys = new Set();
  const suppressed = new Set();
  let taps = new Set(); // swap keys pressed and released between two frames still count once (the swap is an edge, a quick tap must not be lost)
  return {
    keys,
    // The swap keys pressed since the last call (then forgotten), as a Set of key codes.
    takeSwapTaps() { const t = taps; taps = new Set(); return t; },
    down(e, scene) {
      if (e.code === 'MetaLeft' || e.code === 'MetaRight') { keys.clear(); suppressed.clear(); return { preventDefault: false, action: null }; }
      if (e.ctrlKey || e.metaKey || e.altKey) return { preventDefault: false, action: null };
      if (!e.repeat) suppressed.delete(e.code); // fresh press after a missed keyup
      if (!e.repeat && SWAP_CODES.has(e.code)) taps.add(e.code);
      keys.add(e.code); // repeats too, so a key still held after a blur works again
      const preventDefault = GAME_KEYS.has(e.code);
      return { preventDefault, action: e.repeat ? null : actionForKey(e.code, scene) };
    },
    up(e) { keys.delete(e.code); suppressed.delete(e.code); },
    clear() { keys.clear(); suppressed.clear(); taps = new Set(); },
    // Keys held right now must be released before they count (no first-frame punch).
    suppressHeld() { for (const k of keys) suppressed.add(k); },
    effective() {
      if (!suppressed.size) return keys;
      return new Set([...keys].filter((k) => !suppressed.has(k)));
    },
  };
}

// Masks keys and punch/kick pad buttons that are already held when play begins, until released.
export function createPlayGate(kb) {
  let active = false;
  const sup = [new Set(), new Set()];
  return {
    frame(scene, pads) {
      if (scene === 'play' && !active) {
        active = true;
        kb.suppressHeld();
        for (let i = 0; i < 2; i++) for (const b of [0, 1]) if (pads?.[i]?.buttons?.[b]?.pressed) sup[i].add(b);
      } else if (scene !== 'play' && scene !== 'paused') {
        active = false; sup[0].clear(); sup[1].clear();
      }
      const out = Array.from(pads ?? []);
      for (let i = 0; i < 2; i++) {
        const p = out[i];
        if (!p) { sup[i].clear(); continue; }
        for (const b of [...sup[i]]) if (!p.buttons?.[b]?.pressed) sup[i].delete(b);
        if (sup[i].size) out[i] = { axes: p.axes, buttons: Array.from(p.buttons, (btn, j) => (sup[i].has(j) ? { pressed: false } : btn)) };
      }
      return { keys: kb.effective(), pads: out };
    },
  };
}
