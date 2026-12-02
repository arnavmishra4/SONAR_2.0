// Pixel <-> patch / lat-lng helpers. Pure: no three, no DOM. r = row (north = 0), c = column.

/** Highest-scoring patch whose [r0,r1) x [c0,c1) contains the pixel, or null. */
export function patchAt(patches, r, c) {
  let best = null;
  for (const p of patches) if (r >= p.r0 && r < p.r1 && c >= p.c0 && c < p.c1 && (!best || p.score > best.score)) best = p;
  return best;
}

/** [lat, lng] of pixel (r, c) in an area of rows x cols with the given bounds (north up). */
export function latLngAt(bounds, rows, cols, r, c) {
  return [bounds.max_lat - (r / rows) * (bounds.max_lat - bounds.min_lat), bounds.min_lon + (c / cols) * (bounds.max_lon - bounds.min_lon)];
}

/** The 64 px patch box at (r, c), snapped to the 32 px stride and clamped to the area. */
export function cellBox(r, c, rows, cols) {
  const r0 = Math.floor(r / 32) * 32, c0 = Math.floor(c / 32) * 32;
  return { r0, c0, r1: Math.min(r0 + 64, rows), c1: Math.min(c0 + 64, cols) };
}
