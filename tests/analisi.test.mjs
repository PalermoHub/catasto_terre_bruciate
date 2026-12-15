import test from 'node:test';
import assert from 'node:assert/strict';
import { analisi, posizione, riassunto } from '../js/analisi.js';

const incendi = {
  1: { anno: 2012, data: '2012-07-01' },
  2: { anno: 2014, data: '2014-08-10' },
  3: { anno: 2014, data: '2014-07-02' },
};
const particelle = {
  a: { bruciati: 30000, incendi: [[1, 20000, 50, 0], [2, 20000, 50, 0]] },
  b: { bruciati: 10000, incendi: [[2, 10000, 10, 0]] },
  c: { bruciati: 100, incendi: [[3, 100, 1, 1]] }, // solo contatto di bordo
};

test('cifre del comune, contatti di bordo compresi', () => {
  const a = analisi({ particelle, incendi }, 2010, 2015);
  assert.equal(a.ettari, 4.01);
  assert.equal(a.incendi, 3);
  assert.equal(a.particelle, 3);
  assert.equal(a.ripetute, 1);
});

test('ettari per anno, con gli anni senza fuoco a zero', () => {
  const { anni } = analisi({ particelle, incendi }, 2010, 2015);
  assert.deepEqual(anni.map((v) => v.anno), [2010, 2011, 2012, 2013, 2014, 2015]);
  assert.deepEqual(anni.map((v) => v.ettari), [0, 0, 2, 0, 3.01, 0]);
});

test('incendi per mese e incendi più estesi', () => {
  const a = analisi({ particelle, incendi }, 2010, 2015);
  assert.equal(a.mesi.length, 12);
  assert.equal(a.mesi[6], 2);
  assert.equal(a.mesi[7], 1);
  assert.deepEqual(a.maggiori, [{ oid: 2, ettari: 3 }, { oid: 1, ettari: 2 }, { oid: 3, ettari: 0.01 }]);
});

test('gli incendi senza data si contano a parte', () => {
  const senza = { particelle: { a: { bruciati: 100, incendi: [[1, 100, 1, 0]] } }, incendi: { 1: { anno: 2012, data: null } } };
  const a = analisi(senza, 2010, 2015);
  assert.equal(a.senzaData, 1);
  assert.deepEqual(a.mesi, Array(12).fill(0));
  assert.equal(analisi({ particelle, incendi }, 2010, 2015).senzaData, 0);
});

test('posto in classifica nell’ambito; nessun posto senza fuoco', () => {
  const comuni = [
    { codice: 'A', provincia: 'PA', ettari: 5, certe: 1, superficie: 10 },
    { codice: 'B', provincia: 'CT', ettari: 9, certe: 1, superficie: 100 },
    { codice: 'C', provincia: 'PA', ettari: 0, certe: 0, superficie: 50 },
  ];
  // A è seconda per ettari ma prima per quota di territorio (50% contro 9%)
  assert.deepEqual(posizione(comuni, 'A'), { sicilia: 2, comuni: 3, provincia: 1, inProvincia: 2,
    quota: 50, quotaSicilia: 1, quotaProvincia: 1 });
  assert.equal(posizione(comuni, 'B').quotaSicilia, 2);
  assert.equal(posizione(comuni, 'C'), null);
});

test('riassunto per la vista regionale: vincoli alla data, ripetute, anni', () => {
  const r = riassunto({ particelle, incendi }, '2023-01-01', 2010, 2015);
  // a e b: l'incendio del 2014 è ancora entro i 10 anni; anche c, di solo bordo, conta
  assert.deepEqual(r.vincoli, { edificazione: 4.01, destinazione: 0, scaduto: 0 });
  assert.equal(r.ripetute, 1);
  assert.equal(r.ettariRipetuti, 3);
  assert.deepEqual(r.anni, [0, 0, 2, 0, 3.01, 0]);
  // nel 2025 restano solo i 15 anni della destinazione; nel 2030 è tutto scaduto
  assert.equal(riassunto({ particelle, incendi }, '2025-01-01', 2010, 2015).vincoli.destinazione, 4.01);
  assert.equal(riassunto({ particelle, incendi }, '2030-01-01', 2010, 2015).vincoli.scaduto, 4.01);
});
