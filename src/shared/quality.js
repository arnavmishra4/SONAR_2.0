// Adaptive quality: 0 full -> 1 pixel ratio 1 -> 2 half points. Never upgrades. Pure: no three, no DOM.

const WINDOW_MS = 2000, MIN_FPS = 45, MAX_DT = 250; // frames longer than MAX_DT (tab switch, load hitch) are ignored

/** createQuality({ onDowngrade(level) }) -> { tick(dtMs), level } */
export function createQuality({ onDowngrade }) {
  let level = 0, acc = 0, frames = 0;
  return {
    get level() { return level; },
    tick(dtMs) {
      if (level >= 2 || !(dtMs > 0) || dtMs > MAX_DT) return;
      acc += dtMs; frames++;
      if (acc < WINDOW_MS) return;
      const fps = frames * 1000 / acc;
      acc = frames = 0;
      if (fps < MIN_FPS) onDowngrade(++level);
    },
  };
}
