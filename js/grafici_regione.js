// Grafici di insieme: mappa di calore anni × territori, concentrazione degli incendi e stagionalità.
import { barre } from './grafico.js';
import { PUNTI, SOGLIE } from './analisi.js';

const nodo = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};
export const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre',
  'ottobre', 'novembre', 'dicembre'];

/**
 * Mappa di calore: una riga per territorio, una colonna per anno, colore per ettari (scala a radice quadrata:
 * un anno terribile non appiattisce tutti gli altri). righe: [{ nome, href, valori: [ettari per anno] }].
 */
export function mappaCalore(righe, primoAnno, scrivi) {
  const anni = righe[0].valori.length;
  const massimo = Math.max(...righe.flatMap((r) => r.valori), 1);
  const figura = nodo('figure', undefined, 'calore');
  const lettura = nodo('figcaption', 'Tocca una cella per leggere il valore.');
  const griglia = nodo('div', undefined, 'griglia');
  griglia.style.setProperty('--colonne', anni);
  griglia.append(nodo('span'));
  for (let i = 0; i < anni; i++) griglia.append(nodo('small', `’${String(primoAnno + i).slice(2)}`));
  for (const r of righe) {
    const etichetta = nodo('a', r.nome);
    etichetta.href = r.href;
    etichetta.title = r.nome;
    griglia.append(etichetta);
    r.valori.forEach((v, i) => {
      const b = nodo('button');
      b.type = 'button';
      const frase = `${r.nome}, ${primoAnno + i}: ${scrivi(v)}`;
      b.setAttribute('aria-label', frase);
      if (v) b.style.background = `color-mix(in srgb, #8e2410 ${Math.round(Math.sqrt(v / massimo) * 100)}%, #f6d9b4)`;
      b.onmouseenter = b.onfocus = b.onclick = () => { lettura.textContent = frase; };
      griglia.append(b);
    });
  }
  const tabella = nodo('table');
  const testa = nodo('tr');
  testa.append(nodo('th'), ...Array.from({ length: anni }, (_, i) => nodo('th', String(primoAnno + i))));
  tabella.append(testa, ...righe.map((r) => {
    const riga = nodo('tr');
    riga.append(nodo('td', r.nome), ...r.valori.map((v) => nodo('td', scrivi(v))));
    return riga;
  }));
  const dettagli = nodo('details');
  dettagli.append(nodo('summary', 'Tabella dei valori'), nodo('div', undefined, 'scorri'));
  dettagli.lastChild.append(tabella);
  figura.append(lettura, griglia, dettagli);
  return figura;
}

const SVG = 'http://www.w3.org/2000/svg';
const el = (tag, attributi = {}) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributi)) e.setAttribute(k, v);
  return e;
};
const pc = (n) => `${n.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`;

/**
 * Curva di concentrazione (Lorenz rovesciata): in ascissa la quota cumulata degli incendi, dal più esteso, in ordinata la
 * quota cumulata degli ettari. La diagonale è il caso in cui tutti gli incendi fossero uguali. { n, curva } da concentrazione().
 */
export function graficoConcentrazione({ n, curva }) {
  const [L, A, M] = [300, 190, { s: 34, d: 8, t: 8, b: 30 }]; // larghezza, altezza, margini
  const x = (p) => M.s + (p / 100) * (L - M.s - M.d);
  const y = (q) => A - M.b - (q / 100) * (A - M.b - M.t);
  const punti = [[0, 0], ...PUNTI.map((p, i) => [p, curva[i]])];
  const frase = (p, q) => {
    const k = Math.max(1, Math.ceil((n * p) / 100));
    return `il ${pc(p)} più esteso (${k.toLocaleString('it-IT')} ${k === 1 ? 'incendio' : 'incendi'}) fa il ${pc(q)} degli ettari`;
  };
  const figura = nodo('figure', undefined, 'curva');
  const lettura = nodo('figcaption', 'Tocca un punto della curva per leggere il valore.');
  const svg = el('svg', { viewBox: `0 0 ${L} ${A}`, role: 'group', 'aria-label': 'Curva di concentrazione degli incendi' });
  for (const t of [0, 25, 50, 75, 100]) {
    svg.append(el('line', { x1: M.s, x2: L - M.d, y1: y(t), y2: y(t), class: 'gr' }),
      Object.assign(el('text', { x: M.s - 4, y: y(t) + 3, class: 'as', 'text-anchor': 'end' }), { textContent: `${t}` }),
      Object.assign(el('text', { x: x(t), y: A - M.b + 12, class: 'as', 'text-anchor': 'middle' }), { textContent: `${t}` }));
  }
  svg.append(Object.assign(el('text', { x: (L + M.s) / 2, y: A - 4, class: 'as', 'text-anchor': 'middle' }),
    { textContent: '% degli incendi, dal più esteso' }),
  el('line', { x1: x(0), y1: y(0), x2: x(100), y2: y(100), class: 'diag' }),
  el('path', { d: `M${x(0)},${y(0)} ${punti.map(([p, q]) => `L${x(p).toFixed(1)},${y(q).toFixed(1)}`).join(' ')} L${x(100)},${y(0)} Z`, class: 'area' }),
  el('path', { d: punti.map(([p, q], i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)},${y(q).toFixed(1)}`).join(' '), class: 'linea' }));
  PUNTI.forEach((p, i) => {
    const c = el('circle', { cx: x(p), cy: y(curva[i]), r: SOGLIE.includes(p) ? 3.5 : 2.5, tabindex: 0, role: 'img',
      class: SOGLIE.includes(p) ? 'pt chiave' : 'pt' });
    const testo = frase(p, curva[i]);
    c.setAttribute('aria-label', testo);
    const dire = () => { lettura.textContent = `${testo[0].toUpperCase()}${testo.slice(1)}`; };
    c.addEventListener('mouseenter', dire); c.addEventListener('focus', dire); c.addEventListener('click', dire);
    svg.append(c);
  });
  const tabella = nodo('table');
  const testa = nodo('tr');
  testa.append(...['Incendi più estesi', 'Incendi', 'Quota degli ettari'].map((t) => nodo('th', t)));
  tabella.append(testa, ...PUNTI.map((p, i) => {
    const riga = nodo('tr');
    riga.append(nodo('td', pc(p)), nodo('td', Math.max(1, Math.ceil((n * p) / 100)).toLocaleString('it-IT')), nodo('td', pc(curva[i])));
    return riga;
  }));
  const dettagli = nodo('details');
  dettagli.append(nodo('summary', 'Tabella dei valori'), tabella);
  figura.append(lettura, svg, dettagli);
  return figura;
}

/** Frase di lettura della curva con i punti che contano di più. */
export function leggiConcentrazione({ n, quote }) {
  const k = (p) => Math.max(1, Math.ceil((n * p) / 100)).toLocaleString('it-IT');
  return `L’1% degli incendi (${k(1)}) fa il ${pc(quote[0])} degli ettari, il 10% (${k(10)}) il ${pc(quote[2])}, ` +
    `il 50% il ${pc(quote[4])}: la metà più piccola ne fa solo il ${pc(Math.round((100 - quote[4]) * 10) / 10)}. ` +
    'Più la curva si stacca dalla diagonale, più gli ettari sono concentrati in pochi eventi.';
}

/** Incendi per mese. */
export function graficoMesi(mesi) {
  return barre(mesi.map((valore, i) => ({ breve: MESI[i][0].toUpperCase(), nome: MESI[i], valore })),
    (v) => `${v.toLocaleString('it-IT', { useGrouping: 'always' })} ${v === 1 ? 'incendio' : 'incendi'}`, ['Mese', 'Incendi']);
}
