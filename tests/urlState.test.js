import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHash, formatHash, MODES } from '../src/shared/urlState.js';

const ids = ['AOI_0000', 'AOI_0003', 'AOI_0008'];

test('unknown aoi falls back to AOI_0008, no layer = bare earth, patch kept', () => {
  const s = parseHash('#aoi=NOPE&patch=x', ids, MODES);
  assert.equal(s.aoi, 'AOI_0008');
  assert.equal(s.mode, 1);
  assert.equal(s.patch, 'x');
  assert.equal(s.heat, true);
  assert.equal(s.towers, false);
  assert.equal(s.grid, false);
});

test('unknown layer gives mode 0, known layer its index', () => {
  assert.equal(parseHash('layer=zzz', ids).mode, 0);
  assert.equal(parseHash('#layer=slope', ids).mode, 3);
  assert.equal(parseHash('', ids).patch, null);
});

test('formatHash(parseHash(h)) round-trips', () => {
  for (const h of ['#aoi=AOI_0003&layer=ndwi&heat=0&towers=1&grid=1&patch=AOI_0003_p12', '#aoi=AOI_0008&layer=bare']) {
    assert.equal(formatHash(parseHash(h, ids, MODES), MODES), h);
  }
});

test('MODES has 9 entries', () => assert.equal(MODES.length, 9));
