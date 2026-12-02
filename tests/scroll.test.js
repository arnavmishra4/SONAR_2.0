import test from 'node:test';
import assert from 'node:assert/strict';
import { beatFromScroll } from '../src/story/scroll.js';

const sections = [[0, 100], [100, 100], [200, 100], [300, 100]];

test('beatFromScroll', () => {
  assert.equal(beatFromScroll(0, sections), 0);
  assert.equal(beatFromScroll(250, sections), 2.5);
  assert.equal(beatFromScroll(99999, sections), 3);
  assert.equal(beatFromScroll(-50, sections), 0);
  assert.equal(beatFromScroll(10, []), 0);
  assert.ok(Number.isFinite(beatFromScroll(0, [[0, 0], [0, 0]]))); // zero-size viewport: no NaN
});
