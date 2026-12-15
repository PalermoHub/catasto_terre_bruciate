// Scadenze dei vincoli e ricorrenza: le somme della vista regionale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riassunto, ANNI_SCADENZA } from '../js/analisi.js';

const incendi = { 1: { anno: 2016, data: '2016-07-10' }, 2: { anno: 2020, data: '2020-08-01' }, 3: { anno: 2025 } };
const particelle = {
  a: { bruciati: 10000, incendi: [[1, 10000]] },
  b: { bruciati: 20000, incendi: [[1, 5000], [2, 15000]] },
  c: { bruciati: 30000, incendi: [[3, 30000]] },
};

test('ogni particella esce dal vincolo alla scadenza dell’ultimo incendio', () => {
  const { scadenze } = riassunto({ particelle, incendi }, '2026-01-15', 2010, 2025);
  assert.equal(scadenze.edificazione.length, ANNI_SCADENZA);
  // a: 10 anni da luglio 2016 -> 2026; b: 10 anni da agosto 2020 -> 2030; c: senza data, 31/12/2025 + 10 -> 2035
  assert.deepEqual([0, 4, 9].map((i) => scadenze.edificazione[i]), [1, 2, 3]);
  // destinazione, 15 anni: a -> 2031, b -> 2035, c -> 2040
  assert.deepEqual([5, 9, 14].map((i) => scadenze.destinazione[i]), [1, 2, 3]);
  assert.equal(scadenze.edificazione.reduce((t, v) => t + v, 0), 6);
});

test('un vincolo già scaduto non entra nelle scadenze', () => {
  const { scadenze } = riassunto({ particelle, incendi }, '2026-12-15', 2010, 2025);
  assert.equal(scadenze.edificazione[0], 0);
  assert.equal(scadenze.edificazione.reduce((t, v) => t + v, 0), 5);
});

test('la ricorrenza conta gli anni distinti di incendio per particella', () => {
  const { ricorrenza } = riassunto({ particelle, incendi }, '2026-01-15', 2010, 2025);
  assert.deepEqual(ricorrenza.particelle, [2, 1, 0, 0]);
  assert.deepEqual(ricorrenza.ettari, [4, 2, 0, 0]);
});

test('fineVincoli dà la scadenza di ogni particella e vuoto se è già passata', async () => {
  const { fineVincoli, volteBruciata } = await import('../js/analisi.js');
  assert.deepEqual(fineVincoli(particelle.b.incendi, incendi, '2026-01-15'), { edificazione: '2030-08-01', destinazione: '2035-08-01' });
  assert.equal(fineVincoli(particelle.a.incendi, incendi, '2026-12-15').edificazione, '');
  assert.equal(volteBruciata(particelle.b.incendi, incendi), 2);
});

test('concentrazione: quota degli ettari fatta dagli incendi più estesi', async () => {
  const { concentrazione, SOGLIE } = await import('../js/analisi.js');
  // 100 incendi: uno da 100, il resto da 1 (totale 199)
  const c = concentrazione([100, ...Array(99).fill(1)]);
  assert.equal(c.n, 100);
  assert.equal(c.quote.length, SOGLIE.length);
  assert.equal(c.quote[0], 50.3); // 1% = 1 incendio = 100/199
  assert.equal(c.quote.at(-1), 74.9); // 50% = 50 incendi = 149/199
  assert.equal(c.curva.at(-1), 100); // tutti gli incendi fanno tutti gli ettari
  assert.ok(c.curva.every((q, i, v) => i === 0 || q >= v[i - 1]), 'la curva non scende');
  assert.deepEqual(concentrazione([]).quote, [0, 0, 0, 0, 0]);
  assert.equal(concentrazione([]).n, 0);
});
