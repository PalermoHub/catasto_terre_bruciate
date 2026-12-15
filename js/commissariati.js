// Comuni commissariati per il catasto incendi non aggiornato. L'assenza dall'elenco non certifica nulla.
export const ETICHETTA = 'Commissariato (decreto 10/03/2026)';
export const FUORI = 'Non nell’elenco del D.A. 107/S.3/2026';

export async function leggiCommissariati() {
  const r = await fetch('data/commissariati.json');
  if (!r.ok) throw new Error(`data/commissariati.json: ${r.status}`);
  const elenco = await r.json();
  return { ...elenco, insieme: new Set(elenco.codici) };
}

/** Cifre d'insieme sulle proprietà dei comuni di un ambito (Sicilia o provincia). */
export function statistiche(voci, commissariati) {
  const somma = (lista) => lista.reduce((t, c) => t + c.ettari, 0);
  const dentro = voci.filter((c) => commissariati.has(c.codice));
  const totale = somma(voci);
  return {
    comuni: voci.length,
    commissariati: dentro.length,
    ettari: totale,
    ettariCommissariati: somma(dentro),
    quota: totale ? (somma(dentro) / totale) * 100 : 0,
    senzaFuoco: voci.filter((c) => !c.certe).length,
    primi: voci.filter((c) => c.certe).sort((a, b) => b.ettari - a.ettari).slice(0, 10),
  };
}

/** Riquadro «stato del comune», da mettere sopra la scheda. */
export function riquadroStato(elenco, codice) {
  const si = elenco.insieme.has(codice);
  // si apre toccando il titolo; la scelta resta salvata
  const riquadro = document.createElement('details');
  riquadro.open = localStorage.getItem('catasto-nota-comune') === 'aperta'; // chiuso di default: lo apre chi lo vuole
  riquadro.ontoggle = () => localStorage.setItem('catasto-nota-comune', riquadro.open ? 'aperta' : 'chiusa');
  riquadro.className = si ? 'stato commissariato' : 'stato';
  const titolo = document.createElement('summary');
  titolo.textContent = si ? ETICHETTA : FUORI;
  const spiega = document.createElement('p');
  spiega.textContent = si
    ? 'La Regione ha nominato un commissario perché il catasto incendi non risultava aggiornato al 2024. Il Comune può aver approvato gli elenchi dopo.'
    : 'Non significa che il catasto incendi sia approvato e aggiornato: chiedilo al Comune. L’elenco riguarda l’anno 2024; per gli anni precedenti ci sono altri decreti, qui non riportati.';
  const fonte = document.createElement('p');
  fonte.className = 'fonti';
  const a = Object.assign(document.createElement('a'), { href: elenco.fonte, textContent: elenco.fonte_nome, target: '_blank', rel: 'noopener' });
  fonte.append('Decreto: ', a, ' (pagina della Regione Siciliana).');
  riquadro.append(titolo, spiega, fonte);
  return riquadro;
}
