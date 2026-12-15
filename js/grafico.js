// Barre verticali di una sola serie: valore leggibile al passaggio, al tocco, da tastiera e in tabella.
const nodo = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};

/** voci: [{ breve, nome, valore, incendi? }], con `incendi` la tabella ha una colonna in più; scrivi: valore -> testo con unità. */
export function barre(voci, scrivi, intestazioni) {
  const massimo = Math.max(...voci.map((v) => v.valore));
  const picco = voci.find((v) => v.valore === massimo);
  const figura = nodo('figure', undefined, 'barre');
  const conIncendi = voci[0].incendi !== undefined;
  const quanti = (v) => v.incendi.toLocaleString('it-IT', { useGrouping: 'always' });
  const frase = (v) => `${scrivi(v.valore)}${conIncendi ? `, ${quanti(v)} ${v.incendi === 1 ? 'incendio' : 'incendi'}` : ''}`;
  const lettura = nodo('figcaption', `Massimo: ${picco.nome}, ${frase(picco)}`);
  const riga = nodo('div', undefined, 'colonne');
  for (const v of voci) {
    const b = nodo('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${v.nome}: ${frase(v)}`);
    const barra = nodo('i', undefined, v === picco ? 'picco' : '');
    barra.style.height = `${(v.valore / massimo) * 100}%`;
    if (v.valore) barra.style.minHeight = '2px';
    const area = nodo('span');
    area.append(barra);
    b.append(area, nodo('small', v.breve));
    b.onmouseenter = b.onfocus = b.onclick = () => { lettura.textContent = `${v.nome}: ${frase(v)}`; };
    riga.append(b);
  }
  const tabella = nodo('table');
  const testa = nodo('tr');
  testa.append(...[...intestazioni, ...(conIncendi ? ['Incendi'] : [])].map((t) => nodo('th', t)));
  tabella.append(testa, ...voci.map((v) => {
    const r = nodo('tr');
    r.append(nodo('td', v.nome), nodo('td', scrivi(v.valore)), ...(conIncendi ? [nodo('td', quanti(v))] : []));
    return r;
  }));
  const dettagli = nodo('details');
  dettagli.append(nodo('summary', 'Tabella dei valori'), tabella);
  figura.append(lettura, riga, dettagli);
  return figura;
}
