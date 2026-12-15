import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { statistiche } from '../js/commissariati.js';

const leggi = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));

test('ogni commissariato è un comune, una volta sola', () => {
  const { codici } = leggi('commissariati.json');
  const comuni = leggi('comuni.json');
  assert.equal(codici.length, 142);
  assert.equal(new Set(codici).size, 142);
  assert.deepEqual(codici.filter((c) => !comuni[c]), []);
});

test('statistiche d’insieme', () => {
  const s = statistiche([
    { codice: 'A', ettari: 30, certe: 2 }, { codice: 'B', ettari: 10, certe: 1 }, { codice: 'C', ettari: 0, certe: 0 },
  ], new Set(['B', 'C', 'Z']));
  assert.equal(s.commissariati, 2);
  assert.equal(s.ettariCommissariati, 10);
  assert.equal(s.quota, 25);
  assert.equal(s.senzaFuoco, 1);
  assert.deepEqual(s.primi.map((c) => c.codice), ['A', 'B']);
});
