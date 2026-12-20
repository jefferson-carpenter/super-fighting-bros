export const KEYMAPS = {
  p1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], punch: ['KeyF'], kick: ['KeyG'] },
  p2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], punch: ['KeyK'], kick: ['KeyL'] },
};

const DEADZONE = 0.3;
const axis = (neg, pos) => (pos ? 1 : 0) - (neg ? 1 : 0);

export function intentFromKeys(keys, player) {
  const m = KEYMAPS[player];
  if (!m) throw new Error(`unknown player ${player}`);
  const down = (list) => list.some((c) => keys.has(c));
  return {
    x: axis(down(m.left), down(m.right)),
    y: axis(down(m.up), down(m.down)),
    punch: down(m.punch),
    kick: down(m.kick),
  };
}

export function intentFromGamepad(pad) {
  if (!pad) return { x: 0, y: 0, punch: false, kick: false };
  const ax = pad.axes ?? [];
  const pressed = (i) => !!pad.buttons?.[i]?.pressed;
  const sx = ax[0] ?? 0;
  const sy = ax[1] ?? 0;
  return {
    x: axis(sx < -DEADZONE || pressed(14), sx > DEADZONE || pressed(15)),
    y: axis(sy < -DEADZONE || pressed(12), sy > DEADZONE || pressed(13)),
    punch: pressed(0),
    kick: pressed(1),
  };
}
