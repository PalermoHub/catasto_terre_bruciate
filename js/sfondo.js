import { scuro, sulCambio } from './tema.js';

// Sfondo della mappa: base chiara o scura col tema (OpenFreeMap su dati OpenStreetMap) oppure ortofoto. L'ortofoto parte spenta:
// finché non si sceglie, al SITR non arriva nessuna richiesta.
const CHIAVE = 'catasto-terre-bruciate-sfondo';
const scelta = () => { try { return localStorage.getItem(CHIAVE) === 'orto'; } catch { return false; } };

// La base è lo stile vettoriale «positron» di OpenFreeMap (dati OpenStreetMap), la stessa di «analisi_strade»:
// chiara com'è, scura con i colori riscalati al volo. L'ortofoto sta sopra e la copre.
const STILE_BASE = 'https://tiles.openfreemap.org/styles/positron';
const PROP = ['background-color', 'fill-color', 'fill-outline-color', 'line-color', 'text-color', 'text-halo-color', 'icon-color', 'circle-color'];
const originali = new Map(); // id dello strato di base → colori originali
const ORTO = { type: 'raster', tileSize: 256, maxzoom: 19, bounds: [11.9, 35.45, 15.7, 38.85], // solo la Sicilia
  tiles: ['https://map.sitr.regione.sicilia.it/gis/rest/services/ortofoto/ortofoto_2022_20cm_sicilia/ImageServer/tile/{z}/{y}/{x}'],
  attribution: 'Ortofoto AGEA 2022 · <a href="https://www.sitr.regione.sicilia.it/">SITR Regione Siciliana</a>' };

function inRgba(c) {
  let m;
  if ((m = /^#([0-9a-f]{3,8})$/i.exec(c))) {
    let h = m[1]; if (h.length < 6) h = [...h].map((x) => x + x).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  if ((m = /^rgba?\(([^)]+)\)$/i.exec(c))) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return [v[0], v[1], v[2], v[3] ?? 1]; }
  if ((m = /^hsla?\(([^)]+)\)$/i.exec(c))) {
    const v = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); const h = v[0] / 360, s = v[1] / 100, l = v[2] / 100;
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3), v[3] ?? 1];
  }
  return null;
}
function scura(c, prop) {
  const v = inRgba(c); if (!v) return c;
  const [r, g, b, a] = v.map((x, i) => (i < 3 ? x / 255 : x));
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, sat = 0;
  if (d) {
    sat = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  }
  const L = prop === 'text-color' ? .55 + .4 * (1 - l) : prop === 'text-halo-color' ? .08 + .1 * (1 - l) : .08 + .3 * (1 - l);
  return `hsla(${Math.round(h * 60)},${Math.round(sat * 60)}%,${Math.round(L * 100)}%,${a})`;
}
const riscala = (v, prop) => (typeof v === 'string' ? scura(v, prop) : Array.isArray(v) ? v.map((x) => riscala(x, prop)) : v);

/**
 * Stile della mappa: la base OpenFreeMap, poi l'ortofoto, poi le fonti e gli strati dell'app.
 * Se la base non arriva (rete assente) resta uno sfondo piatto e l'app funziona lo stesso.
 */
export async function stile(sorgenti, strati) {
  let base = { sources: {}, layers: [{ id: 'sfondo-piatto', type: 'background', paint: { 'background-color': '#eceae4' } }] };
  try {
    const r = await fetch(STILE_BASE);
    if (r.ok) base = await r.json();
  } catch { /* offline: sfondo piatto */ }
  originali.clear();
  for (const l of base.layers) {
    const p = l.paint || {};
    originali.set(l.id, Object.fromEntries(PROP.filter((k) => p[k] !== undefined).map((k) => [k, p[k]])));
  }
  return {
    version: 8, glyphs: base.glyphs, sprite: base.sprite,
    sources: { ...base.sources, orto: ORTO, ...sorgenti },
    layers: [...base.layers, { id: 'orto', type: 'raster', source: 'orto', layout: { visibility: scelta() ? 'visible' : 'none' } }, ...strati],
  };
}
const ricolora = (mappa, sc) => {
  for (const [id, pr] of originali) {
    if (!mappa.getLayer(id)) continue;
    for (const [k, v] of Object.entries(pr)) mappa.setPaintProperty(id, k, sc ? riscala(v, k) : v);
  }
};

// sulla foto le linee scure spariscono: si schiariscono
// (anche sulla base scura)
const LINEE = { confini: ['#4a443d', '#ffffff'], bordi: ['#4a443d', '#ffffff'], fogli: ['#5b3a8e', '#ffe14d'] };

/**
 * Accende e spegne l'ortofoto (la scelta resta nel browser). `quandoCambia(orto)` avvisa chi mostra lo stato,
 * per esempio la voce «Ortofoto» della barra degli strumenti.
 */
export function sfondo(mappa, quandoCambia = () => {}) {
  let attiva = scelta();
  const applica = () => {
    quandoCambia(attiva);
    if (!mappa.getLayer('orto')) return;
    mappa.setLayoutProperty('orto', 'visibility', attiva ? 'visible' : 'none');
    ricolora(mappa, scuro());
    for (const [id, colori] of Object.entries(LINEE)) {
      if (mappa.getLayer(id)) mappa.setPaintProperty(id, 'line-color', colori[Number(attiva || scuro())]);
    }
  };
  applica();
  mappa.once('load', applica);
  sulCambio(applica); // cambio di tema: strade e linee si adeguano
  return {
    acceso: () => attiva,
    alterna() {
      attiva = !attiva;
      try { localStorage.setItem(CHIAVE, attiva ? 'orto' : 'strade'); } catch { /* navigazione privata */ }
      applica();
    },
  };
}

/** Descrizione della voce «Ortofoto» della barra degli strumenti. */
export const livelloOrtofoto = (orto) => ({
  id: 'ortofoto', testo: 'Ortofoto', acceso: orto.acceso, alterna: orto.alterna,
  icona: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
});
