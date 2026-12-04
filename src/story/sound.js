// Story cue sheet: which sound plays at which scroll beat. Thresholds match the visuals in main.js / layers.js.
import { createAudio } from '../shared/audio.js';
import { clamp01 } from './camera.js';

const layerAt = i => 6.05 + 0.7 * (i + 0.5) / 7; // layers.js: layer i lights up when peel passes i + 0.5
const CUES = [
  [0.35, 'whoosh', 0.8],        // descent starts
  [2.05, 'whoosh', 0.5],        // aircraft starts its pass
  [2.95, 'shimmer', 0.7],       // point cloud appears
  [4.05, 'peel', 0.8],          // canopy points stripped away
  [4.5, 'rumble', 0.5],         // bare earth surface rebuilt
  ...[0, 1, 2, 3, 4, 5, 6].map(i => [layerAt(i), 'layer', 0.5]), // fusion: each layer lights up
  [6.85, 'merge', 0.7],         // layers merge into one stack
  [7.0, 'grid', 0.6],           // patch grid drawn
  [8.05, 'rise', 0.8],          // score towers rise
  [9.1, 'found', 0.9],          // top candidate found
  [9.15, 'chime', 0.6],
  [9.6, 'whoosh', 0.7],         // zoom out to the map
];

export function createStorySound() {
  const audio = createAudio({ loops: ['forest', 'plane', 'scanner'] });
  let last = null;
  return function update(b, swath) {
    // ambience: jungle until the canopy is peeled; plane through the survey; scanner while swaths are being laid
    audio.level('forest', 0.9 * (1 - clamp01((b - 3.6) / 0.9)));
    audio.level('plane', 0.6 * clamp01((b - 1.6) / 0.4) * (1 - clamp01((b - 2.95) / 0.35)));
    audio.level('scanner', swath > 0 && swath < 3 ? 0.25 : 0);
    // one-shots fire only when scrolling forward across their beat
    if (last !== null && b > last) for (const [at, name, vol] of CUES) if (last < at && b >= at) audio.cue(name, vol);
    last = b;
  };
}
