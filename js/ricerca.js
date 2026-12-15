// Suggerimenti della ricerca: funzioni senza DOM, provate in tests/ricerca.test.mjs.
export const PROVINCE = {
  AG: 'Agrigento', CL: 'Caltanissetta', CT: 'Catania', EN: 'Enna', ME: 'Messina',
  PA: 'Palermo', RG: 'Ragusa', SR: 'Siracusa', TP: 'Trapani',
};
export const MINIMO = 3;

/** Minuscole, senza accenti; apostrofi, trattini e spazi valgono uguale. */
export const normalizza = (testo) => testo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

// 0 = il nome inizia così, 1 = lo inizia una parola, 2 = è nel mezzo, -1 = assente
function posto(nome, cercato) {
  const n = normalizza(nome);
  if (n.startsWith(cercato)) return 0;
  if (` ${n}`.includes(` ${cercato}`)) return 1;
  return n.includes(cercato) ? 2 : -1;
}

const ordina = (voci, cercato) => voci.map((v) => [posto(v.nome, cercato), v]).filter(([p]) => p >= 0)
  .sort((a, b) => a[0] - b[0] || a[1].nome.localeCompare(b[1].nome, 'it')).map(([, v]) => v);

/**
 * Province e comuni che corrispondono al testo. Con una provincia scelta i suoi comuni stanno in `comuni`,
 * gli altri in `altrove`: un filtro non deve mai far sparire un risultato senza dirlo.
 */
export function suggerisci(comuni, testo, provincia = '') {
  const cercato = normalizza(testo);
  if (cercato.length < MINIMO) return { province: [], comuni: [], altrove: [] };
  const province = Object.entries(PROVINCE).map(([sigla, nome]) => ({ sigla, nome }));
  const trovati = ordina(comuni, cercato);
  const qui = (c) => !provincia || c.provincia === provincia;
  return {
    province: ordina(province, cercato).filter((p) => p.sigla !== provincia),
    comuni: trovati.filter(qui),
    altrove: trovati.filter((c) => !qui(c)),
  };
}

/** Numeri di foglio, o di particella di un foglio, che esistono nell'indice e passano il filtro della legenda. */
export function fogli(indice, ammessa = () => true) {
  return [...new Set(Object.keys(indice)
    .filter((codice) => Object.keys(indice[codice]).some((n) => ammessa(codice, n)))
    .map((codice) => Number(codice.slice(-6, -2))))].sort((a, b) => a - b).map(String);
}

export function particelle(indice, foglio, ammessa = () => true) {
  return [...new Set(Object.keys(indice)
    .filter((codice) => Number(codice.slice(-6, -2)) === Number(foglio))
    .flatMap((codice) => Object.keys(indice[codice]).filter((n) => ammessa(codice, n))))]
    .sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
}
