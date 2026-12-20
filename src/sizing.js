// Canvas backing-store size: displayed width x devicePixelRatio (max 2), never below the logical 640 px, never above 1920 x 1080.
export const LW = 640, LH = 360, MAX_BACKING_W = 1920;
export function backingSize(cssWidth, dpr) {
  const d = Math.min(2, Math.max(1, Number.isFinite(dpr) ? dpr : 1));
  const css = Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : LW;
  const w = Math.min(MAX_BACKING_W, Math.max(LW, Math.round(css * d)));
  return { w, h: Math.round(w * LH / LW) };
}
