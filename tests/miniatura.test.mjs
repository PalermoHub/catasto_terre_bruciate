import test from 'node:test';
import assert from 'node:assert/strict';
import { proiezione } from '../js/miniatura.js';

const quadrato = (x, y, l) => ({ type: 'Polygon', coordinates: [[[x, y], [x + l, y], [x + l, y + l], [x, y + l], [x, y]]] });

test('tutta la regione sta nel riquadro, con il nord in alto', () => {
  const p = proiezione([{ properties: { bbox: [12, 36, 16, 38] } }]);
  assert.equal(p.larghezza, 1000);
  assert.deepEqual(p.punto([12, 38]), [0, 0]);
  assert.deepEqual(p.punto([16, 36]), [1000, p.altezza]);
});

test('tracciato chiuso, senza punti ripetuti; vale anche per più poligoni', () => {
  const p = proiezione([{ properties: { bbox: [12, 36, 16, 38] } }]);
  const d = p.tracciato(quadrato(13, 37, 1));
  assert.match(d, /^M\d+ \d+(L\d+ \d+){4}Z$/);
  assert.equal(p.tracciato(quadrato(13, 37, 0.00001)).match(/L/g), null);
  const due = { type: 'MultiPolygon', coordinates: [quadrato(13, 37, 1).coordinates, quadrato(15, 37, 1).coordinates] };
  assert.equal(p.tracciato(due).match(/M/g).length, 2);
});
