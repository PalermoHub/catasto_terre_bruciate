import test from 'node:test';
import assert from 'node:assert/strict';
import { scadenza, stato, cerca, nomeFoglio, incendiDi } from '../js/regole.js';

const incendi = {
  1: { anno: 2016, data: '2016-06-16' },
  2: { anno: 2012, data: null },
  3: { anno: 2024, data: '2024-08-01' },
};

test('la scadenza parte dalla data; senza data dal 31 dicembre', () => {
  assert.equal(scadenza(incendi[1], 10), '2026-06-16');
  assert.equal(scadenza(incendi[2], 15), '2027-12-31');
});

test('dopo 10 anni resta la sola destinazione, dopo 15 scade', () => {
  const voci = [[1, 100, 50, 0]];
  assert.equal(stato(voci, incendi, '2026-06-16'), 'edificazione');
  assert.equal(stato(voci, incendi, '2026-06-17'), 'destinazione');
  assert.equal(stato(voci, incendi, '2031-06-17'), 'scaduto');
  assert.equal(stato(voci, incendi, '2016-06-15'), null);
});

test('un contatto di bordo vincola come ogni altro', () => {
  const voci = [[1, 100, 50, 0], [3, 5, 0.1, 1]]; // il quarto valore segna il contatto di bordo
  assert.equal(stato(voci, incendi, '2030-01-01'), 'edificazione');
  assert.equal(stato([[3, 5, 0.1, 1]], incendi, '2040-01-01'), 'scaduto');
  assert.deepEqual(incendiDi('edificazione', voci, incendi, '2030-01-01'), [3]);
});

test('gli zeri iniziali del numero non contano', () => {
  assert.equal(cerca({ '004600': { 29: [13, 38] } }, '46', '00029').length, 1);
});

test('foglio con allegati: la ricerca restituisce tutte le corrispondenze', () => {
  const indice = { '003000': { 1128: [13, 38] }, '0030D0': { 1128: [13, 38] }, '004600': { 1: [13, 38] } };
  assert.deepEqual(cerca(indice, '30', '1128').map((r) => r.codice), ['003000', '0030D0']);
  assert.equal(cerca(indice, '30', '9').length, 0);
  assert.equal(nomeFoglio('0030D0'), '30 allegato D');
});

test('il filtro tiene solo gli incendi che spiegano la categoria', () => {
  const voci = [[1, 100, 50, 0], [3, 100, 50, 0]];
  assert.deepEqual(incendiDi('edificazione', voci, incendi, '2030-01-01'), [3]);
  assert.deepEqual(incendiDi('destinazione', voci, incendi, '2030-01-01'), [1, 3]);
});

test('comuni con sezioni censuarie: riferimento, foglio e ricerca', async () => {
  const { scomponi, riferimento, nomeFoglio, cerca } = await import('../js/regole.js');
  assert.deepEqual(scomponi('H163C039800.1'), ['C039800', '1']);
  assert.deepEqual(scomponi('G273_004600.1096'), ['004600', '1096']);
  assert.equal(riferimento('H163', 'C039800', '1'), 'H163C039800.1');
  assert.equal(riferimento('G273', '004600', '1096'), 'G273_004600.1096');
  assert.equal(nomeFoglio('C039800'), '398, sez. C');
  const indice = { A000400: { 7: [1, 1] }, C000400: { 7: [2, 2] } };
  assert.deepEqual(cerca(indice, '4', '7').map((t) => t.codice), ['A000400', 'C000400']);
});

test('anni percorsi dal fuoco: distinti e in ordine, contatti di bordo compresi, fino alla data', async () => {
  const { anniBruciati } = await import('../js/regole.js');
  const incendi = { 1: { anno: 2012, data: '2012-07-01' }, 2: { anno: 2016, data: '2016-06-16' },
    3: { anno: 2016, data: '2016-08-02' }, 4: { anno: 2023, data: null }, 5: { anno: 2014, data: '2014-07-07' } };
  const voci = [[2, 1, 1, 0], [3, 1, 1, 0], [1, 1, 1, 0], [4, 1, 1, 0], [5, 1, 1, 1]];
  assert.deepEqual(anniBruciati(voci, incendi, '2026-12-14'), [2012, 2014, 2016, 2023]);
  assert.deepEqual(anniBruciati(voci, incendi, '2015-01-01'), [2012, 2014]);
});

test('una particella stretta ma tutta percorsa non è un contatto di bordo', async () => {
  const { diBordo } = await import('../js/regole.js');
  assert.equal(diBordo([1, 199, 100, 1]), false);
  assert.equal(diBordo([1, 199, 99.2, 1]), false);
  assert.equal(diBordo([1, 5, 0.1, 1]), true);
  assert.equal(diBordo([1, 5000, 60, 0]), false);
});
