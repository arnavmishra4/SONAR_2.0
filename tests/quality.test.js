import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuality } from '../src/shared/quality.js';

test('downgrades on slow frames, never upgrades, ignores spikes', () => {
  const levels = [];
  const q = createQuality({ onDowngrade: l => levels.push(l) });
  q.tick(5000); // tab switch spike
  for (let i = 0; i < 60; i++) q.tick(16);
  assert.deepEqual(levels, []);
  for (let i = 0; i < 200; i++) q.tick(40); // 25 fps
  assert.deepEqual(levels, [1, 2]);
  for (let i = 0; i < 500; i++) q.tick(8);
  assert.deepEqual(levels, [1, 2]);
  assert.equal(q.level, 2);
});
