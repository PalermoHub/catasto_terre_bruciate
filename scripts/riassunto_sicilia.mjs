// Aggiunge a data/comuni.geojson le cifre che la vista regionale somma (da lanciare dopo elabora_sicilia.py).
// Usa le stesse regole del sito (js/regole.js): nessuna regola di legge è riscritta altrove.
import { readFileSync, writeFileSync } from 'node:fs';
import { riassunto } from '../js/analisi.js';

const PRIMO = 2010;
const leggi = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url)));
const ultimo = leggi('stato.json').perimetri.ultimo_anno;
const rif = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
const tondo = (n) => Math.round(n * 10) / 10;
const panoramica = leggi('comuni.geojson');

for (const { properties: p } of panoramica.features) {
  // le schede hanno la data di ogni incendio (incendi.geojson no): senza, i vincoli scadrebbero il 31 dicembre
  const schede = p.certe ? leggi(`comuni/${p.codice}/schede.json`) : { particelle: {}, incendi: {} };
  const r = riassunto(schede, rif, PRIMO, ultimo);
  Object.assign(p, {
    vincoli: Object.fromEntries(Object.entries(r.vincoli).map(([k, v]) => [k, tondo(v)])),
    ripetute: r.ripetute, ettariRipetuti: tondo(r.ettariRipetuti), anni: r.anni.map(tondo),
  });
}
panoramica.riassunto = { al: rif, primoAnno: PRIMO };
writeFileSync(new URL('../data/comuni.geojson', import.meta.url), JSON.stringify(panoramica));
console.log(`Riassunto al ${rif} per ${panoramica.features.length} comuni`);
