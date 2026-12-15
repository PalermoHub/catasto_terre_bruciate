// La vista regionale deve dire le stesse cose delle schede particella.
// Legge i dati costruiti: se mancano (copia appena clonata) la prova si salta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { riassunto } from '../js/analisi.js';

const url = (p) => new URL(`../data/${p}`, import.meta.url);
const leggi = (p) => JSON.parse(readFileSync(url(p)));
const regione = existsSync(url('comuni.geojson')) ? leggi('comuni.geojson') : null;
const pronto = regione?.riassunto && existsSync(url('comuni'));

test('i vincoli della vista regionale coincidono con le schede particella', { skip: !pronto }, () => {
  const { al, primoAnno } = regione.riassunto;
  const ultimo = leggi('stato.json').perimetri.ultimo_anno;
  const tondo = (n) => Math.round(n * 10) / 10;
  const diversi = [];
  for (const { properties: p } of regione.features) {
    if (!p.certe) continue;
    const { vincoli } = riassunto(leggi(`comuni/${p.codice}/schede.json`), al, primoAnno, ultimo);
    for (const [categoria, ettari] of Object.entries(vincoli)) {
      if (tondo(ettari) !== p.vincoli[categoria]) diversi.push(`${p.codice} ${categoria}: ${p.vincoli[categoria]} invece di ${tondo(ettari)}`);
    }
  }
  assert.equal(diversi.length, 0, `${diversi.length} cifre diverse, ad esempio:\n${diversi.slice(0, 5).join('\n')}`);
});
