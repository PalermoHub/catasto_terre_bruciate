// L. 353/2000, art. 10, comma 1 (testo vigente dal 9/11/2021, Normattiva).
// Le durate decorrono dalla data dell'incendio; se manca, dal 31 dicembre dell'annata.
export const VINCOLI = [
  { id: 'destinazione', anni: 15, nome: 'Destinazione d’uso non modificabile', su: 'boschi e pascoli',
    eccezione: 'salve le opere pubbliche necessarie alla pubblica incolumità e all’ambiente' },
  { id: 'edificazione', anni: 10, nome: 'Divieto di edificazione', su: 'boschi e pascoli',
    eccezione: 'salvo quanto già previsto dallo strumento urbanistico vigente prima dell’incendio' },
  { id: 'pascolo', anni: 10, nome: 'Divieto di pascolo e caccia', su: 'boschi' },
  { id: 'rimboschimento', anni: 5, nome: 'Divieto di rimboschimento con fondi pubblici', su: 'boschi e pascoli',
    eccezione: 'salvo autorizzazione specifica' },
  { id: 'sottobosco', anni: 3, nome: 'Divieto di raccolta dei prodotti del sottobosco', su: 'boschi' },
];

const DURATA = Object.fromEntries(VINCOLI.map((v) => [v.id, v.anni]));

/** Ultimo giorno del vincolo, come stringa AAAA-MM-GG. */
export function scadenza(incendio, anni) {
  if (!incendio.data) return `${incendio.anno + anni}-12-31`;
  const [a, m, g] = incendio.data.split('-').map(Number);
  return new Date(Date.UTC(a + anni, m - 1, g)).toISOString().slice(0, 10);
}

/** L'incendio è già avvenuto alla data di riferimento (senza data: nell'annata). */
export function avvenuto(incendio, rif) {
  return incendio.data ? incendio.data <= rif : incendio.anno <= Number(rif.slice(0, 4));
}

export function attivo(incendio, anni, rif) {
  return avvenuto(incendio, rif) && rif <= scadenza(incendio, anni);
}

/**
 * Stato di una particella alla data rif.
 * voci = [[oid, mq, percentuale, bordo], ...]
 * Restituisce 'edificazione' | 'destinazione' | 'scaduto' | null.
 * bordo (la striscia in comune scompare togliendo 5 m) è solo un avviso: il vincolo conta come gli altri,
 * perché i Comuni elencano anche quelle particelle (docs/verifica-palermo.md).
 */
export function stato(voci, incendi, rif) {
  let esito = null;
  for (const [oid] of voci) {
    const incendio = incendi[oid];
    if (!avvenuto(incendio, rif)) continue;
    if (attivo(incendio, DURATA.edificazione, rif)) return 'edificazione';
    if (attivo(incendio, DURATA.destinazione, rif)) esito = 'destinazione';
    else esito ??= 'scaduto';
  }
  return esito;
}

/** Contatto di bordo da segnalare: striscia sottile che non copre tutta la particella.
 *  Una particella stretta interamente percorsa ha il quarto valore acceso, ma non è al bordo di niente. */
export const diBordo = ([, , pct, sottile]) => Boolean(sottile) && pct < 99;

/** Anni distinti in cui la particella è stata percorsa dal fuoco, fino alla data rif, in ordine. */
export function anniBruciati(voci, incendi, rif) {
  const anni = voci.map(([oid]) => incendi[oid]).filter((i) => avvenuto(i, rif)).map((i) => i.anno);
  return [...new Set(anni)].sort((a, b) => a - b);
}

// Riferimento AdE: comune (4) + '_' oppure lettera di sezione + foglio (6) + '.' + particella.
// La "chiave foglio" è il foglio, preceduto dalla sezione dove il comune ne ha.

/** [chiave foglio, particella] */
export function scomponi(rif) {
  const punto = rif.indexOf('.');
  return [rif.slice(4, punto).replace(/^_/, ''), rif.slice(punto + 1)];
}

export const riferimento = (comune, foglio, particella) =>
  `${comune}${foglio.length === 6 ? '_' : ''}${foglio}.${particella}`;

/** Chiave foglio (es. '0030D0', 'C039800') in etichetta leggibile. */
export function nomeFoglio(chiave) {
  const codice = chiave.slice(-6);
  const sezione = chiave.length > 6 ? `, sez. ${chiave[0]}` : '';
  const numero = Number(codice.slice(0, 4));
  const allegato = codice[4] === '0' ? '' : ` allegato ${codice[4]}`;
  const sviluppo = codice[5] === '0' ? '' : ` sviluppo ${codice[5]}`;
  return `${numero}${allegato}${sviluppo}${sezione}`;
}

/** Particelle che rispondono a foglio e numero: più di una se il foglio ha allegati. */
export function cerca(indice, foglio, numero) {
  // il SIF scrive '00029', il catasto '29'
  const n = String(numero).trim().toUpperCase().replace(/^0+(?=.)/, '');
  return Object.keys(indice)
    .filter((codice) => Number(codice.slice(-6, -2)) === Number(foglio) && indice[codice][n])
    .sort()
    .map((codice) => ({ codice, numero: n, punto: indice[codice][n] }));
}

/** Incendi di una particella che spiegano la categoria mostrata (per filtrare i perimetri). */
export function incendiDi(categoria, voci, incendi, rif) {
  return voci.filter(([oid]) => {
    const i = incendi[oid];
    if (!avvenuto(i, rif)) return false;
    if (categoria === 'scaduto') return true;
    return attivo(i, DURATA[categoria], rif);
  }).map(([oid]) => oid);
}
