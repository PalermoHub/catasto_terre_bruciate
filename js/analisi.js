// Statistiche di un comune. I contatti di bordo contano come gli altri.
import { VINCOLI, avvenuto, scadenza, stato } from './regole.js';

const FINE = ['edificazione', 'destinazione'];
const DURATA = Object.fromEntries(VINCOLI.map((v) => [v.id, v.anni]));
/** Anni di scadenza coperti dal grafico: dall'anno di riferimento, 16 voci (l'ultima scadenza possibile è ultimo incendio + 15). */
export const ANNI_SCADENZA = 16;

/**
 * Ultimo giorno di ciascun vincolo di una particella (AAAA-MM-GG, '' se non è più attivo alla data rif):
 * la scadenza più lontana fra gli incendi già avvenuti.
 */
export function fineVincoli(voci, incendi, rif) {
  const fine = {};
  for (const id of FINE) {
    fine[id] = '';
    for (const [oid] of voci) {
      const incendio = incendi[oid];
      if (!avvenuto(incendio, rif)) continue;
      const f = scadenza(incendio, DURATA[id]);
      if (f >= rif && f > fine[id]) fine[id] = f;
    }
  }
  return fine;
}

/** Anni distinti in cui la particella è stata percorsa dal fuoco nel periodo caricato. */
export const volteBruciata = (voci, incendi) => new Set(voci.map((v) => incendi[v[0]].anno)).size;

/**
 * Ciò che la vista regionale somma fra comuni: ettari per vincolo alla data rif, ripetute, ettari per anno,
 * ettari che escono da ciascun vincolo per anno di scadenza (indice 0 = anno di rif) e ricorrenza
 * (particelle ed ettari bruciati in 1, 2, 3, 4 o più anni distinti).
 */
export function riassunto({ particelle, incendi }, rif, primoAnno, ultimoAnno) {
  const a = analisi({ particelle, incendi }, primoAnno, ultimoAnno);
  const vincoli = { edificazione: 0, destinazione: 0, scaduto: 0 };
  let ettariRipetuti = 0;
  const annoRif = Number(rif.slice(0, 4));
  const scadenze = Object.fromEntries(FINE.map((id) => [id, Array(ANNI_SCADENZA).fill(0)]));
  const ricorrenza = { particelle: Array(4).fill(0), ettari: Array(4).fill(0) };
  for (const scheda of Object.values(particelle)) {
    const fine = fineVincoli(scheda.incendi, incendi, rif);
    for (const id of FINE) if (fine[id]) scadenze[id][Number(fine[id].slice(0, 4)) - annoRif] += scheda.bruciati / 1e4;
    const volte = volteBruciata(scheda.incendi, incendi);
    if (volte) {
      ricorrenza.particelle[Math.min(volte, 4) - 1] += 1;
      ricorrenza.ettari[Math.min(volte, 4) - 1] += scheda.bruciati / 1e4;
    }
    const categoria = stato(scheda.incendi, incendi, rif);
    if (categoria) vincoli[categoria] += scheda.bruciati / 1e4;
    if (volte > 1) ettariRipetuti += scheda.bruciati / 1e4;
  }
  return { vincoli, ripetute: a.ripetute, ettariRipetuti, anni: a.anni.map((v) => v.ettari), scadenze, ricorrenza };
}

/** Cifre, andamento per anno e per mese, incendi più estesi (ettari nelle particelle del comune). */
export function analisi({ particelle, incendi }, primoAnno, ultimoAnno) {
  const anni = Array.from({ length: ultimoAnno - primoAnno + 1 }, (_, i) => ({ anno: primoAnno + i, ettari: 0, incendi: 0 }));
  const perIncendio = new Map(); // oid -> m²
  let mq = 0, interessate = 0, ripetute = 0;
  for (const scheda of Object.values(particelle)) {
    const voci = scheda.incendi;
    if (!voci.length) continue;
    mq += scheda.bruciati;
    interessate += 1;
    if (new Set(voci.map((v) => incendi[v[0]].anno)).size > 1) ripetute += 1;
    for (const [oid, area] of voci) {
      perIncendio.set(oid, (perIncendio.get(oid) ?? 0) + area);
      const voce = anni[incendi[oid].anno - primoAnno];
      if (voce) voce.ettari += area / 1e4;
    }
  }
  const mesi = Array(12).fill(0);
  let senzaData = 0;
  for (const oid of perIncendio.keys()) {
    const { data, anno } = incendi[oid];
    const voce = anni[anno - primoAnno];
    if (voce) voce.incendi += 1;
    if (data) mesi[Number(data.slice(5, 7)) - 1] += 1;
    else senzaData += 1;
  }
  const maggiori = [...perIncendio].sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([oid, area]) => ({ oid, ettari: area / 1e4 }));
  return { ettari: mq / 1e4, incendi: perIncendio.size, particelle: interessate, ripetute, anni, mesi, senzaData, maggiori,
    concentrazione: concentrazione([...perIncendio.values()]) };
}

/** Quota del territorio comunale percorsa dal fuoco, in percentuale (0 se manca la superficie). */
export const quotaBruciata = (c) => (c.certe && c.superficie ? (c.ettari / c.superficie) * 100 : 0);

/** Posto del comune per ettari percorsi e per quota di territorio, in Sicilia e nella sua provincia; null se non ha fuoco. */
export function posizione(comuni, codice) {
  const mio = comuni.find((c) => c.codice === codice);
  if (!mio?.certe) return null;
  const vicini = comuni.filter((c) => c.provincia === mio.provincia);
  const posto = (lista, misura = (c) => c.ettari) => 1 + lista.filter((c) => c.certe && misura(c) > misura(mio)).length;
  return { sicilia: posto(comuni), comuni: comuni.length, provincia: posto(vicini), inProvincia: vicini.length,
    quota: quotaBruciata(mio), quotaSicilia: posto(comuni, quotaBruciata), quotaProvincia: posto(vicini, quotaBruciata) };
}

/** Quote di incendi (i più estesi) citate nel testo: sono punti della curva (stanno tutte in PUNTI). */
export const SOGLIE = [1, 5, 10, 20, 50];
/** Ascisse della curva di concentrazione, % degli incendi dal più esteso: fitte in testa, dove la curva sale ripida. */
export const PUNTI = [0.1, 0.2, 0.5, 1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100];

/**
 * Concentrazione: aree (qualsiasi unità) dei singoli incendi -> { n, curva, quote }.
 * curva[i] = % dell'area totale fatta dal PUNTI[i]% di incendi più estesi (almeno uno); quote lo dà per SOGLIE.
 */
export function concentrazione(aree) {
  const v = aree.filter((x) => x > 0).sort((a, b) => b - a);
  const totale = v.reduce((t, x) => t + x, 0);
  let somma = 0;
  const cumulata = v.map((x) => (somma += x));
  const curva = PUNTI.map((p) => {
    const k = Math.max(1, Math.ceil((v.length * p) / 100));
    return totale ? Math.round((cumulata[k - 1] / totale) * 1000) / 10 : 0;
  });
  return { n: v.length, curva, quote: SOGLIE.map((p) => curva[PUNTI.indexOf(p)]) };
}
