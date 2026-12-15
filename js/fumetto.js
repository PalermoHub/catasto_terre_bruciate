// Contenuto dei fumetti sulla mappa: comune (vista d'insieme) e incendio/particella (vista del comune).
// Solo DOM costruito con textContent: nessun HTML da stringhe.
import { scadenza, attivo, avvenuto } from './regole.js';

const nodo = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};
const numero = (n, cifre = 0) => n.toLocaleString('it-IT', { maximumFractionDigits: cifre, useGrouping: 'always' });
const ettari = (n) => numero(n, n < 10 ? 1 : 0);
const giorno = (iso) => iso.slice(0, 10).split('-').reverse().join('/');
const SVG = 'http://www.w3.org/2000/svg';

/** Sagoma del comune (perimetro e area) disegnata in SVG dal suo confine, riempita con la tinta della classe. */
function sagoma(geometria, [o, s, e, n], tinta) {
  const k = Math.cos(((s + n) / 2) * Math.PI / 180); // un grado di longitudine è più corto di uno di latitudine
  const larg = (e - o) * k, alt = n - s;
  const scala = 100 / Math.max(larg, alt);
  const pt = ([x, y]) => `${((x - o) * k * scala).toFixed(1)} ${((n - y) * scala).toFixed(1)}`;
  const anelli = (geometria.type === 'Polygon' ? [geometria.coordinates] : geometria.coordinates).flat();
  const d = anelli.map((a) => `M${a.map(pt).filter((p, i, t) => p !== t[i - 1]).join('L')}Z`).join('');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `-4 -4 ${(larg * scala + 8).toFixed(1)} ${(alt * scala + 8).toFixed(1)}`);
  svg.setAttribute('class', 'fm-sagoma');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', tinta);
  svg.append(path);
  return svg;
}

/** Andamento per anno: barrette alte quanto gli ettari, l'anno peggiore in rilievo. */
function andamento(anni, primoAnno) {
  const max = Math.max(...anni, 0);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${anni.length * 6} 24`);
  svg.setAttribute('class', 'fm-anni');
  svg.setAttribute('aria-hidden', 'true');
  anni.forEach((v, i) => {
    const h = max ? Math.max(v ? 1.5 : 0, (v / max) * 22) : 0;
    const r = document.createElementNS(SVG, 'rect');
    r.setAttribute('x', i * 6 + 0.5); r.setAttribute('width', 5);
    r.setAttribute('y', 24 - h); r.setAttribute('height', h);
    if (v === max && max) r.setAttribute('class', 'picco');
    svg.append(r);
  });
  const p = nodo('div', undefined, 'fm-andamento');
  const iMax = anni.indexOf(max);
  p.append(svg, nodo('span', max ? `${primoAnno}–${primoAnno + anni.length - 1} · peggiore il ${primoAnno + iMax}: ${ettari(max)} ha`
    : `${primoAnno}–${primoAnno + anni.length - 1}`));
  return p;
}

/** Fumetto del comune al passaggio del mouse (vista d'insieme). */
export function fumettoComune(c, { classe, commissariato, provincia, primoAnno, geometria }) {
  const corpo = nodo('div', undefined, 'fm');
  const testa = nodo('div', undefined, 'fm-testa');
  const tinta = nodo('i');
  tinta.style.background = classe[1];
  const titolo = nodo('div');
  titolo.append(nodo('strong', c.nome), nodo('small', provincia ? `Provincia di ${provincia}` : ''));
  testa.append(tinta, titolo);
  if (geometria) testa.append(sagoma(geometria, c.bbox, classe[1]));
  corpo.append(testa);
  if (!c.certe) {
    corpo.append(nodo('p', 'Nessuna particella percorsa dal fuoco nei dati.', 'fm-vuoto'));
  } else {
    const grande = nodo('div', undefined, 'fm-grande');
    grande.append(nodo('b', numero(c.ettari)), nodo('span', 'ettari di particelle percorse'));
    corpo.append(grande);
    const tot = c.vincoli.edificazione + c.vincoli.destinazione + c.vincoli.scaduto;
    if (tot > 0) {
      const barra = nodo('div', undefined, 'fm-barra');
      const legenda = nodo('ul', undefined, 'fm-vincoli');
      for (const [id, nome] of [['edificazione', 'edificazione'], ['destinazione', 'destinazione'], ['scaduto', 'scaduti']]) {
        const v = c.vincoli[id];
        if (!v) continue;
        const s = nodo('i');
        s.style.flex = String(v);
        s.style.background = `var(--${id})`;
        barra.append(s);
        const li = nodo('li');
        const p = nodo('i');
        p.style.background = `var(--${id})`;
        li.append(p, `${numero(v)} ha ${nome}`);
        legenda.append(li);
      }
      corpo.append(barra, legenda);
    }
    if (c.anni?.length) corpo.append(andamento(c.anni, primoAnno));
    const piccolo = [`${numero(c.bruciate)} ${c.bruciate === 1 ? 'particella' : 'particelle'}`,
      `${numero(c.incendi)} ${c.incendi === 1 ? 'incendio' : 'incendi'}`];
    if (c.ripetute) piccolo.push(`${numero(c.ripetute)} bruciate più volte`);
    corpo.append(nodo('p', piccolo.join(' · '), 'fm-conti'));
  }
  if (commissariato) corpo.append(nodo('p', commissariato, 'fm-badge'));
  corpo.append(nodo('p', 'Clicca per aprire il comune', 'fm-invito'));
  return corpo;
}

const VINCOLI_SCHEDA = [['edificazione', 'Edificazione', 10], ['destinazione', 'Destinazione', 15]];

/** Fumetto di uno o più incendi toccati sulla mappa (vista del comune). */
export function fumettoIncendi(lista, { rif, particelle, bottone, lieve }) {
  const corpo = nodo('div', undefined, lieve ? 'fm fm-lieve' : 'fm');
  for (const { oid, i } of lista) {
    const sc = nodo('section', undefined, 'fm-incendio');
    const testa = nodo('div', undefined, 'fm-testa');
    const titolo = nodo('div');
    titolo.append(nodo('strong', i.data ? giorno(i.data) : `Anno ${i.anno}`), nodo('small', i.localita ?? 'Località non indicata'));
    testa.append(titolo);
    sc.append(testa);
    if (i.ha != null) {
      const grande = nodo('div', undefined, 'fm-grande');
      grande.append(nodo('b', ettari(i.ha)), nodo('span', 'ettari in tutto'));
      sc.append(grande);
      if (i.ha_boscati != null && i.ha_non_boscati != null) {
        sc.append(nodo('p', `di cui ${ettari(i.ha_boscati)} ha boscati · ${ettari(i.ha_non_boscati)} ha non boscati`, 'fm-conti'));
      }
    }
    const quante = particelle?.(oid);
    if (quante != null) sc.append(nodo('p', `${numero(quante)} ${quante === 1 ? 'particella toccata' : 'particelle toccate'} in questo comune`, 'fm-conti'));
    if (avvenuto(i, rif)) {
      const stati = nodo('ul', undefined, 'fm-scadenze');
      for (const [id, nome, anni] of VINCOLI_SCHEDA) {
        const fine = scadenza(i, anni);
        const vivo = attivo(i, anni, rif);
        const li = nodo('li', undefined, vivo ? 'vivo' : 'scaduto');
        const p = nodo('i');
        p.style.background = vivo ? `var(--${id})` : 'var(--scaduto)';
        li.append(p, `${nome}: ${vivo ? 'fino al' : 'scaduto il'} ${giorno(fine)}`);
        stati.append(li);
      }
      sc.append(stati, nodo('p', 'Potenziali: valgono solo su bosco o pascolo.', 'fm-nota'));
    }
    const piede = nodo('div', undefined, 'fm-piede');
    piede.append(nodo('small', i.id ? `n. SIF ${i.id}` : ''));
    if (bottone) piede.append(bottone(oid));
    sc.append(piede);
    corpo.append(sc);
  }
  if (lieve) corpo.append(nodo('p', 'Clicca per i dettagli e per vederlo sulla mappa', 'fm-invito'));
  return corpo;
}

const metri = (mq) => (mq >= 10000 ? `${numero(mq / 10000, 2)} ha` : `${numero(mq)} m²`);

/** Fumetto di una particella al passaggio del mouse (vista del comune). Senza dati sulla particella: solo il nome. */
export function fumettoParticella({ titolo, stato, nomeStato, anni, primoAnno, ultimoAnno, mq, bruciati, fino, bordo, incendi }) {
  const corpo = nodo('div', undefined, 'fm fm-lieve');
  const testa = nodo('div', undefined, 'fm-testa');
  const t = nodo('div');
  t.append(nodo('strong', titolo));
  if (stato) {
    const p = nodo('small', undefined, 'fm-stato');
    const s = nodo('i');
    s.style.background = `var(--${stato})`;
    p.append(s, nomeStato);
    t.append(p);
  } else t.append(nodo('small', 'Nessun incendio nei dati'));
  testa.append(t);
  corpo.append(testa);
  if (fino) corpo.append(nodo('p', `${stato === 'scaduto' ? 'Scaduti il' : 'Fino al'} ${fino}`, 'fm-fino'));
  if (mq) {
    const pct = Math.min(100, (bruciati / mq) * 100);
    const riga = nodo('div', undefined, 'fm-parte');
    const barra = nodo('div', undefined, 'fm-barra');
    const piena = nodo('i');
    piena.style.flex = String(pct);
    piena.style.background = 'var(--accento)';
    const vuota = nodo('i');
    vuota.style.flex = String(100 - pct);
    vuota.style.background = 'var(--linea)';
    barra.append(piena, vuota);
    riga.append(barra, nodo('span', `${metri(bruciati)} percorsi su ${metri(mq)} (${numero(pct, pct < 10 ? 1 : 0)}%)`));
    corpo.append(riga);
  }
  if (anni.length) {
    const n = ultimoAnno - primoAnno + 1;
    const fila = nodo('div', undefined, 'fm-fila');
    for (let a = primoAnno; a <= ultimoAnno; a++) {
      const i = nodo('i', undefined, anni.includes(a) ? 'si' : '');
      i.title = String(a);
      fila.append(i);
    }
    fila.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    const nota = nodo('p', `${anni.length === 1 ? 'Bruciata nel' : `Bruciata in ${anni.length} anni:`} ${anni.join(', ')}` +
      (incendi > anni.length ? ` · ${incendi} incendi` : ''), 'fm-conti');
    corpo.append(fila, nota);
  }
  if (bordo) corpo.append(nodo('p', 'Contatto di bordo: da verificare', 'fm-badge fm-bordo'));
  corpo.append(nodo('p', 'Clicca per la scheda completa', 'fm-invito'));
  return corpo;
}
