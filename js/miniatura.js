// Sagoma della Sicilia con un comune campito, disegnata in SVG dai confini già caricati.
const LARGHEZZA = 1000;
const STRETTA = Math.cos((37.5 * Math.PI) / 180); // un grado di longitudine è più corto di uno di latitudine

/** Proiezione piana che fa stare tutti i comuni in un riquadro largo 1000. */
export function proiezione(features) {
  const caselle = features.map((f) => f.properties.bbox);
  const ovest = Math.min(...caselle.map((b) => b[0]));
  const sud = Math.min(...caselle.map((b) => b[1]));
  const est = Math.max(...caselle.map((b) => b[2]));
  const nord = Math.max(...caselle.map((b) => b[3]));
  const scala = LARGHEZZA / ((est - ovest) * STRETTA);
  const punto = ([x, y]) => [Math.round((x - ovest) * STRETTA * scala), Math.round((nord - y) * scala)];
  const anello = (coordinate) => {
    // alla scala della miniatura molti vertici coincidono: si scartano
    const punti = coordinate.map((c) => punto(c).join(' ')).filter((p, i, tutti) => p !== tutti[i - 1]);
    return `M${punti.join('L')}Z`;
  };
  return {
    larghezza: LARGHEZZA,
    altezza: Math.round((nord - sud) * scala),
    punto,
    tracciato: (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat().map(anello).join(''),
  };
}

const svg = (tag, attributi) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [nome, valore] of Object.entries(attributi)) e.setAttribute(nome, valore);
  return e;
};

/** Sicilia con campiti i comuni scelti (nessuno, uno o quelli di una provincia). */
export function miniatura(features, scelti = () => false, etichetta = 'Sicilia') {
  const p = proiezione(features);
  const margine = 30;
  const disegno = svg('svg', { viewBox: `${-margine} ${-margine} ${p.larghezza + 2 * margine} ${p.altezza + 2 * margine}`,
    role: 'img', 'aria-label': etichetta });
  const tutta = features.map((f) => p.tracciato(f.geometry)).join('');
  // prima il contorno, poi il riempimento sopra: i confini interni spariscono e resta la costa
  disegno.append(svg('path', { d: tutta, class: 'costa' }), svg('path', { d: tutta, class: 'terra' }));
  const campiti = features.filter((f) => scelti(f.properties));
  if (!campiti.length) return disegno;
  disegno.append(svg('path', { d: campiti.map((f) => p.tracciato(f.geometry)).join(''), class: 'qui' }));
  // molti comuni alla scala della miniatura sono un puntino: un cerchio li fa trovare
  if (campiti.length === 1) {
    const [o, s, e, n] = campiti[0].properties.bbox;
    const [x, y] = p.punto([(o + e) / 2, (s + n) / 2]);
    const raggio = Math.max(p.punto([e, s])[0] - p.punto([o, s])[0], p.punto([o, s])[1] - p.punto([o, n])[1]) / 2;
    if (raggio < 60) disegno.append(svg('circle', { cx: x, cy: y, r: 80, class: 'mirino' }));
  }
  return disegno;
}
