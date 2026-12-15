// Statistiche di un comune. I contatti di bordo contano come gli altri.
import { stato } from './regole.js';

/** Ciò che la vista regionale somma fra comuni: ettari per vincolo alla data rif, ripetute, ettari per anno. */
export function riassunto({ particelle, incendi }, rif, primoAnno, ultimoAnno) {
  const a = analisi({ particelle, incendi }, primoAnno, ultimoAnno);
  const vincoli = { edificazione: 0, destinazione: 0, scaduto: 0 };
  let ettariRipetuti = 0;
  for (const scheda of Object.values(particelle)) {
    const categoria = stato(scheda.incendi, incendi, rif);
    if (categoria) vincoli[categoria] += scheda.bruciati / 1e4;
    if (new Set(scheda.incendi.map((v) => incendi[v[0]].anno)).size > 1) ettariRipetuti += scheda.bruciati / 1e4;
  }
  return { vincoli, ripetute: a.ripetute, ettariRipetuti, anni: a.anni.map((v) => v.ettari) };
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
  return { ettari: mq / 1e4, incendi: perIncendio.size, particelle: interessate, ripetute, anni, mesi, senzaData, maggiori };
}

/** Posto del comune per ettari percorsi, in Sicilia e nella sua provincia; null se non ha fuoco. */
export function posizione(comuni, codice) {
  const mio = comuni.find((c) => c.codice === codice);
  if (!mio?.certe) return null;
  const vicini = comuni.filter((c) => c.provincia === mio.provincia);
  const posto = (lista) => 1 + lista.filter((c) => c.certe && c.ettari > mio.ettari).length;
  return { sicilia: posto(comuni), comuni: comuni.length, provincia: posto(vicini), inProvincia: vicini.length };
}
