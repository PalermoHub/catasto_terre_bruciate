// Scheda del comune secondo l'atlante «Sicilia brucia» (scripts/atlante.py): perimetri SIF sul confine comunale.
const FONTE = 'https://github.com/pigreco/sicilia_brucia_2010_2022';
const nodo = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};
const numero = (n, cifre = 0) => n.toLocaleString('it-IT', { maximumFractionDigits: cifre, useGrouping: 'always' });

/** null se il file manca: la scheda non si mostra, il resto della pagina funziona. */
export async function leggiAtlante() {
  try {
    const r = await fetch('data/atlante.json');
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** elenco2026: quello di leggiCommissariati(), null se non si è caricato (allora la riga non compare: mai un «No» inventato). */
export function schedaAtlante({ comuni, primoAnno, ultimoAnno }, codice, elenco2026) {
  const c = comuni[codice];
  if (!c) return [];
  const tabella = nodo('table', undefined, 'atlante');
  tabella.append(...[
    ['Commissariato nel 2023', c.commissariato2023 ? 'Sì' : 'No'],
    ...(elenco2026 ? [['Commissariato nel 2026', elenco2026.insieme.has(codice) ? 'Sì' : 'No']] : []),
    ['Aree bruciate', numero(c.aree)],
    ['Superficie totale, ripetizioni comprese', `${numero(c.ettari, c.ettari < 10 ? 1 : 0)} ha`],
    ['Anni con incendi', `${c.anni} su ${ultimoAnno - primoAnno + 1}`],
    ['Territorio bruciato, sul comune senza centri abitati', `${numero(c.quota, 1)}%`],
    ['Aree sovrapposte negli anni', `${numero(c.sovrapposte, 1)}%`],
  ].map(([nome, valore]) => {
    const riga = nodo('tr');
    riga.append(nodo('td', nome), nodo('td', valore));
    return riga;
  }));
  const fonte = nodo('p', 'Misure sui perimetri degli incendi, non sulle particelle: differiscono dalle altre cifre della pagina. ' +
    'Metodo dell’atlante di Totò Fiandaca (OpenDataSicilia), repository ', 'fonti');
  fonte.append(Object.assign(nodo('a', 'sicilia_brucia_2010_2022'), { href: FONTE, target: '_blank', rel: 'noopener' }), ', CC BY 4.0.');
  return [nodo('h3', `Il comune in sintesi, ${primoAnno}–${ultimoAnno}`), tabella, fonte];
}
