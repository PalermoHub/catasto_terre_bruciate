// Comuni e province: ricerca per nome e ricerca del comune in cui cade un punto.
import { dentro } from './geo.js';
import { PROVINCE, MINIMO, normalizza, suggerisci } from './ricerca.js';
import { suggeritore } from './suggeritore.js';

let panoramica;
/** Confini semplificati e sintesi di tutti i comuni (caricati una volta sola). */
export function leggiPanoramica() {
  panoramica ??= fetch('data/comuni.geojson').then((r) => {
    if (!r.ok) throw new Error(`data/comuni.geojson: ${r.status}`);
    return r.json();
  });
  return panoramica;
}

function vai(valori) {
  const p = new URLSearchParams(valori);
  const data = new URLSearchParams(location.hash.slice(1)).get('d');
  if (data) p.set('d', data);
  location.hash = p.toString();
}
export const apriComune = (codice, extra = {}) => vai(codice ? { c: codice, ...extra } : {});
export const apriProvincia = (sigla) => vai({ pr: sigla });

/** Proprietà del comune che contiene il punto [lon, lat], oppure null. */
export async function comuneDi(punto) {
  const { features } = await leggiPanoramica();
  return features.find((f) => dentro(f.geometry, punto))?.properties ?? null;
}

/** Casella «provincia o comune». Con una provincia scelta, a campo vuoto elenca i suoi comuni. */
export async function creaRicerca(provincia = '') {
  const campo = document.querySelector('#luogo');
  const comuni = (await leggiPanoramica()).features.map((f) => f.properties)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  const comune = (c, gruppo) => ({ testo: c.nome, nota: c.provincia, gruppo, scegli: () => apriComune(c.codice) });
  const nellaProvincia = provincia && PROVINCE[provincia];
  const titolo = nellaProvincia ? `Comuni in provincia di ${PROVINCE[provincia]}` : 'Comuni';

  suggeritore(campo, (testo) => {
    if (normalizza(testo).length < MINIMO) {
      return nellaProvincia && !testo ? comuni.filter((c) => c.provincia === provincia).map((c) => comune(c, titolo)) : [];
    }
    const trovati = suggerisci(comuni, testo, provincia);
    return [
      ...trovati.province.map((p) => ({ testo: p.nome, nota: `${p.sigla} · tutta la provincia`, gruppo: 'Province',
        scegli: () => apriProvincia(p.sigla) })),
      ...trovati.comuni.map((c) => comune(c, titolo)),
      ...trovati.altrove.map((c) => comune(c, 'In altre province')),
    ];
  }, (testo) => (normalizza(testo).length < MINIMO ? `Scrivi almeno ${MINIMO} lettere.` : 'Nessuna provincia o comune con questo nome.'));
}
