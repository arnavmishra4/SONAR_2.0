import test from 'node:test';
import assert from 'node:assert/strict';
import { patchAt, latLngAt, cellBox } from '../src/shared/geo.js';

test('patchAt picks the higher score, null outside', () => {
  const a = { id: 'a', r0: 0, r1: 64, c0: 0, c1: 64, score: 0.6 };
  const b = { id: 'b', r0: 32, r1: 96, c0: 32, c1: 96, score: 0.9 };
  assert.equal(patchAt([a, b], 40, 40), b);
  assert.equal(patchAt([a, b], 10, 10), a);
  assert.equal(patchAt([a, b], 64, 10), null); // r1 is exclusive
  assert.equal(patchAt([a, b], 500, 500), null);
});

test('latLngAt top-left is [max_lat, min_lon]', () => {
  const bounds = { min_lat: -3.4, max_lat: -3.3, min_lon: -55.1, max_lon: -55.0 };
  assert.deepEqual(latLngAt(bounds, 1000, 906, 0, 0), [bounds.max_lat, bounds.min_lon]);
  assert.deepEqual(latLngAt(bounds, 1000, 906, 1000, 906), [bounds.min_lat, bounds.max_lon]);
});

test('cellBox snaps to 32 px stride, 64 px wide, clamped', () => {
  assert.deepEqual(cellBox(40, 70, 1000, 906), { r0: 32, c0: 64, r1: 96, c1: 128 });
  assert.deepEqual(cellBox(990, 900, 1000, 906), { r0: 960, c0: 896, r1: 1000, c1: 906 });
});
