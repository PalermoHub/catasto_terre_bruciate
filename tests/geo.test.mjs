import test from 'node:test';
import assert from 'node:assert/strict';
import { dentro, distanzaBordo, metriPerPixel } from '../js/geo.js';

const quadrato = { type: 'Polygon', coordinates: [[[13, 38], [13.01, 38], [13.01, 38.01], [13, 38.01], [13, 38]]] };
const bucato = { type: 'MultiPolygon', coordinates: [[quadrato.coordinates[0],
  [[13.004, 38.004], [13.006, 38.004], [13.006, 38.006], [13.004, 38.006], [13.004, 38.004]]]] };

test('dentro, fuori e nel buco', () => {
  assert.equal(dentro(quadrato, [13.005, 38.005]), true);
  assert.equal(dentro(quadrato, [13.02, 38.005]), false);
  assert.equal(dentro(bucato, [13.005, 38.005]), false);
});

test('distanza dal bordo in metri', () => {
  const d = distanzaBordo(quadrato, [13.005, 38.001]);
  assert.ok(Math.abs(d - 111) < 2, String(d));
});

test('un pixel a zoom 17 vale meno di mezzo metro', () => {
  assert.ok(metriPerPixel(38.1, 17) < 0.5);
});
