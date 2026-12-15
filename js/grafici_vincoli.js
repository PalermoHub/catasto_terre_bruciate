// Grafici sui vincoli, uguali nella vista regionale (somme di più comuni) e nella scheda di un comune.
import { barre } from './grafico.js';
import { VINCOLI } from './regole.js';

export const DURATA = Object.fromEntries(VINCOLI.map((v) => [v.id, v.anni]));

/** Ettari che escono da un vincolo, anno per anno: per[i] è l'anno annoRif + i; la coda vuota si toglie. */
export function graficoScadenze(per, annoRif, scrivi, id, scegli) {
  const fine = per.findLastIndex((v) => v > 0) + 1;
  return barre(per.slice(0, fine).map((valore, i) => ({ breve: `’${String(annoRif + i).slice(2)}`,
    nome: String(annoRif + i), valore, chiave: `${id}:${annoRif + i}` })), scrivi, ['Fine del vincolo', 'Ettari'], { scegli });
}

/** Ettari bruciati in 1, 2, 3 o 4+ anni distinti. */
export function graficoRicorrenza(ettari, scrivi, scegli) {
  return barre(ettari.map((valore, i) => ({ breve: i === 3 ? '4+' : String(i + 1),
    nome: i === 3 ? '4 anni o più' : `${i + 1} ${i ? 'anni' : 'anno'}`, valore, chiave: `volte:${i + 1}` })),
  scrivi, ['Anni di incendio', 'Ettari'], { scegli });
}
