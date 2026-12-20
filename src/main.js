// Bootstrap: wires the DOM (canvas, keyboard, gamepads, visibility) to scenes.js / render.js.
import { createGameState, handle, tick } from './scenes.js';
import { drawFrame, setBackdrops } from './render.js';
import { loadBackdropsInto } from './art/worlds.js';
import { buildIntents, actionsForPad, createKeyboard, createPlayGate, touchPointerDown, touchIntents, swapTapsFor } from './controls.js';
import { backingSize } from './sizing.js';
import { createTouchControls } from './touch.js';
import { view, drawTouchControls, drawFinishButton } from './ui.js';

const LW = 640, LH = 360;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Backing store follows the displayed size x devicePixelRatio (max 2, at most 1920 x 1080); drawing stays in 640x360 logical px.
function resize() {
  const { w, h } = backingSize(canvas.getBoundingClientRect().width, window.devicePixelRatio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.setTransform(canvas.width / LW, 0, 0, canvas.height / LH, 0, 0);
  ctx.imageSmoothingEnabled = true;
}
resize();
addEventListener('resize', resize);
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(canvas.parentElement);

const state = createGameState();
state.reducedMotion = !!matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const kb = createKeyboard();
const gate = createPlayGate(kb);
const padMemory = [{}, {}];
window.__sfb = { state, get touch() { return touch; } };
loadBackdropsInto(setBackdrops); // each painting is used as soon as it loads (code-art fallback until then)
document.getElementById('nojs')?.remove(); // the 'open through a web server' notice: main.js is running

// ---- touch: on-screen controls, shown once a finger touches the screen (or on coarse-pointer devices) ----
let touch = createTouchControls({ players: state.players }), touchPlayers = state.players;
const root = document.documentElement;
view.fullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen);
function setTouchMode(on) {
  if (view.touch === on) return;
  view.touch = on;
  document.body.classList.toggle('touch', on);
  if (!on) touch.cancelAll();
}
setTouchMode(!!matchMedia?.('(pointer: coarse)').matches);
const toLogical = (e) => {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / (r.width || LW) * LW, (e.clientY - r.top) / (r.height || LH) * LH];
};
function toggleFullscreen() {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
  } catch { /* unsupported: ignore */ }
}
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'touch' || e.pointerType === 'pen') setTouchMode(true);
  if (state.scene === 'play' && !view.touch) return; // mouse clicks do not drive hidden controls
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  const [x, y] = toLogical(e);
  if (touchPointerDown(state, touch, e.pointerId, x, y) === 'fullscreen') toggleFullscreen();
});
canvas.addEventListener('pointermove', (e) => { if (state.scene === 'play') { const [x, y] = toLogical(e); touch.pointerMove(e.pointerId, x, y); } e.preventDefault(); });
const release = (e) => touch.pointerUp(e.pointerId);
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => touch.cancelAll());
// Rotating to portrait on a touch device covers the game: pause and let go of every finger.
function onOrientation() {
  touch.cancelAll();
  if (matchMedia('(pointer: coarse) and (max-aspect-ratio: 1/1)').matches) handle(state, 'hidden');
}
addEventListener('resize', onOrientation);
addEventListener('orientationchange', onOrientation);

addEventListener('keydown', (e) => {
  setTouchMode(false); view.pad = false;
  const r = kb.down(e, state.scene);
  if (r.preventDefault) e.preventDefault();
  if (r.action) handle(state, r.action);
});
addEventListener('keyup', (e) => kb.up(e));
addEventListener('blur', () => { kb.clear(); handle(state, 'hidden'); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { kb.clear(); handle(state, 'hidden'); } });

addEventListener('gamepadconnected', () => setTouchMode(false));

function getPads() {
  try { return Array.from(navigator.getGamepads?.() ?? []); } catch { return []; }
}

let last = performance.now();
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (!Number.isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.05);

  const pads = getPads();
  if (pads.some((p) => p && (p.buttons?.some((b) => b.pressed) || p.axes?.some((a) => Math.abs(a) > 0.8)))) view.pad = true;
  if (view.touch && pads.some((p) => p && (p.buttons?.some((b) => b.pressed) || p.axes?.some((a) => Math.abs(a) > 0.8)))) setTouchMode(false);
  if (state.scene !== 'play' && touchPlayers !== state.players) { touch = createTouchControls({ players: state.players }); touchPlayers = state.players; }
  for (let i = 0; i < 2; i++) for (const a of actionsForPad(pads[i], padMemory[i], state.scene)) handle(state, a);

  const input = gate.frame(state.scene, pads); // after actions, so a confirm that started play is masked this frame
  const taps = swapTapsFor(state, kb); // stays buffered during the power hit-stop
  if (taps.size && state.scene === 'play') input.keys = new Set([...input.keys, ...taps]); // a swap tapped between two frames still counts
  const ti = touchIntents(state, touch); // also releases every finger when play is not live
  tick(state, dt, state.scene === 'play' ? buildIntents(input.keys, input.pads, state.players, ti) : []);
  drawFrame(ctx, state, now / 1000);
  if (view.touch && state.scene === 'play') {
    drawTouchControls(ctx, touch.layout());
    if (state.session?.waitingForChest) drawFinishButton(ctx);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
