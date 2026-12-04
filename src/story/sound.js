// Story cue sheet: soft, natural sounds at each scroll beat. Thresholds match the visuals in main.js / layers.js.
import { createAudio } from '../shared/audio.js';
import { clamp01 } from './camera.js';

const layerAt = i => 6.05 + 0.7 * (i + 0.5) / 7; // layers.js: layer i lights up when peel passes i + 0.5
// [beat, sound, volume, pitch, delay s]
const CUES = [
  [0.35, 'rustle', 0.7, 0.9],          // dropping through the canopy
  [1.1, 'rustle2', 0.5, 0.8],
  [2.95, 'drop', 0.6, 1.0],             // point cloud: a few drops of light
  [2.95, 'drop', 0.45, 1.25, 0.35],
  [2.95, 'drop', 0.35, 0.85, 0.8],
  [4.05, 'rustle', 0.8, 1.0],           // canopy peeled away
  [4.15, 'rustle2', 0.6, 0.9, 0.4],
  [4.5, 'drop', 0.5, 0.6],              // bare earth settles
  ...[0, 1, 2, 3, 4, 5, 6].map(i => [layerAt(i), 'drop', 0.45, 0.8 + i * 0.1]), // fusion: one drop per layer, rising
  [6.85, 'bell', 0.35, 0.7],            // layers merge
  [7.0, 'rustleshort', 0.5, 1.0],       // patch grid laid down
  ...[0, 1, 2, 3, 4].map(i => [8.05, 'drop', 0.35, 0.9 + i * 0.12, i * 0.18]), // towers rise
  [9.1, 'bell', 0.6, 0.75],             // top candidate: a slow, low bell
  [9.1, 'bell', 0.3, 1.0, 0.6],
  [9.6, 'rustle2', 0.5, 0.8],           // back out to the map
];

export function createStorySound(parent) {
  const audio = createAudio({ parent, loops: ['forest', 'rain', 'plane'] });
  let last = null;
  return Object.assign(function update(b) {
    // forest until the canopy is peeled; soft rain while the laser "rains" points down; distant plane through the survey
    audio.level('forest', 0.9 * (1 - clamp01((b - 3.6) / 0.9)));
    audio.level('rain', 0.5 * clamp01((b - 2.0) / 0.5) * (1 - clamp01((b - 3.8) / 0.6)));
    audio.level('plane', 0.35 * clamp01((b - 1.6) / 0.4) * (1 - clamp01((b - 2.95) / 0.35)));
    // one-shots fire only when scrolling forward across their beat
    if (last !== null && b > last) for (const [at, name, vol, rate, delay] of CUES) if (last < at && b >= at) audio.cue(name, vol, rate, delay);
    last = b;
  }, { enable: audio.enable });
}
