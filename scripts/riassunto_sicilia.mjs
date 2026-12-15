// Aggiunge a data/comuni.geojson le cifre che la vista regionale somma (da lanciare dopo elabora_sicilia.py).
// Usa le stesse regole del sito (js/regole.js): nessuna regola di legge è riscritta altrove.
import { readFileSync, writeFileSync } from 'node:fs';
import { riassunto, concentrazione } from '../js/analisi.js';
import { ettariDi } from '../js/area.js';

const PRIMO = 2010;
const leggi = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url)));
const ultimo = leggi('stato.json').perimetri.ultimo_anno;
const rif = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
const tondo = (n) => Math.round(n * 10) / 10;
const panoramica = leggi('comuni.geojson');
// per ambito ('' = Sicilia, o la sigla della provincia): area di ogni incendio nelle particelle di quei comuni.
// Un incendio che attraversa un confine si somma una volta sola: l'oid è unico in tutta la regione.
const ambiti = new Map();
const ambito = (sigla) => {
  if (!ambiti.has(sigla)) ambiti.set(sigla, { aree: new Map(), date: new Map() });
  return ambiti.get(sigla);
};

for (const { properties: p } of panoramica.features) {
  // le schede hanno la data di ogni incendio (incendi.geojson no): senza, i vincoli scadrebbero il 31 dicembre
  const schede = p.certe ? leggi(`comuni/${p.codice}/schede.json`) : { particelle: {}, incendi: {} };
  const r = riassunto(schede, rif, PRIMO, ultimo);
  for (const sigla of ['', p.provincia]) {
    const { aree, date } = ambito(sigla);
    for (const scheda of Object.values(schede.particelle)) {
      for (const [oid, mq] of scheda.incendi) {
        aree.set(oid, (aree.get(oid) ?? 0) + mq / 1e4);
        date.set(oid, schede.incendi[oid].data ?? null);
      }
    }
  }
  // superficie del territorio coperto dai fogli catastali (confine.geojson): denominatore della quota bruciata
  const superficie = ettariDi(leggi(`comuni/${p.codice}/confine.geojson`));
  Object.assign(p, {
    superficie: Math.round(superficie),
    vincoli: Object.fromEntries(Object.entries(r.vincoli).map(([k, v]) => [k, tondo(v)])),
    ripetute: r.ripetute, ettariRipetuti: tondo(r.ettariRipetuti), anni: r.anni.map(tondo),
    scadenze: Object.fromEntries(Object.entries(r.scadenze).map(([k, v]) => [k, v.map(tondo)])),
    ricorrenza: { particelle: r.ricorrenza.particelle, ettari: r.ricorrenza.ettari.map(tondo) },
  });
}
panoramica.riassunto = { al: rif, primoAnno: PRIMO };
panoramica.concentrazione = Object.fromEntries([...ambiti].map(([sigla, { aree, date }]) => {
  const mesi = Array(12).fill(0);
  let senzaData = 0;
  for (const data of date.values()) (data ? mesi[Number(data.slice(5, 7)) - 1]++ : senzaData++);
  return [sigla, { ...concentrazione([...aree.values()]), mesi, senzaData }];
}));
writeFileSync(new URL('../data/comuni.geojson', import.meta.url), JSON.stringify(panoramica));
console.log(`Riassunto al ${rif} per ${panoramica.features.length} comuni`);
