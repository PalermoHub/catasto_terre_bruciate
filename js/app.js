import { linkCondivisione } from './link.js';
import { VINCOLI, scadenza, avvenuto, attivo, stato, nomeFoglio, scomponi, riferimento, cerca, incendiDi, anniBruciati, diBordo } from './regole.js';
import { dentro, distanzaBordo, metriPerPixel } from './geo.js';
import { creaRicerca, leggiPanoramica, comuneDi, apriComune } from './comuni.js';
import { PROVINCE, fogli, particelle } from './ricerca.js';
import { suggeritore } from './suggeritore.js';
import { leggiCommissariati, riquadroStato } from './commissariati.js';
import { analisi, posizione as classifica, riassunto, fineVincoli, volteBruciata } from './analisi.js';
import { DURATA, graficoRicorrenza, graficoScadenze } from './grafici_vincoli.js';
import { miniatura } from './miniatura.js';
import { barre, segnaScelta } from './grafico.js';
import { graficoConcentrazione, leggiConcentrazione } from './grafici_regione.js';
import { leggiAtlante, schedaAtlante } from './atlante.js';
import { attribuzioneChiusa, controlloBarra, controlloLogo, MARGINI } from './strumenti.js';
import { stile, sfondo, livelloOrtofoto } from './sfondo.js';
import { etichetteFogli } from './fogli.js';
import { fumettoIncendi, fumettoParticella } from './fumetto.js';
import { creaInterruttori } from './interruttori.js';

const parametri = new URLSearchParams(location.hash.slice(1));
const CODICE = parametri.get('c') ?? parametri.get('p').slice(0, 4);
const BASE = `data/comuni/${CODICE}`;
// il comune scelto porta con sé la provincia: percorso cliccabile e ricerca che parte da lì
leggiPanoramica().then(({ features }) => {
  const mio = features.find((f) => f.properties.codice === CODICE)?.properties;
  const sigla = mio?.provincia;
  if (mio) {
    document.querySelector('#miniatura').replaceChildren(
      miniatura(features, (p) => p.codice === CODICE, `Posizione di ${mio.nome} in Sicilia`));
  }
  if (sigla) {
    const a = Object.assign(document.createElement('a'), { href: `#pr=${sigla}`, textContent: `Provincia di ${PROVINCE[sigla]}` });
    document.querySelector('#provincia').append(' › ', a);
  }
  creaRicerca(sigla);
});
let particelleSegnalate = false; // le particelle della mappa non sono arrivate (vedi mappa.on('error'))
const COLORI = { edificazione: '#b3261e', destinazione: '#e07a00', scaduto: '#8a8580' };

const $ = (s) => document.querySelector(s);
const leggi = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};
const nodo = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};
const giorno = (iso) => iso.split('-').reverse().join('/');
const numero = (n, cifre = 0) => n.toLocaleString('it-IT', { maximumFractionDigits: cifre, useGrouping: 'always' });
const quota = (pct) => (pct < 0.1 ? 'meno dello 0,1%' : `${numero(pct, 1)}%`);
const oggi = () => new Date().toLocaleDateString('sv-SE');

// ordine del pannello: prima il compito (cercare una particella), poi lo stato del Comune, poi i numeri (aperti)
const numeriComune = Object.assign(document.createElement('details'), { id: 'numeri-comune', open: true });
numeriComune.append(Object.assign(document.createElement('summary'), { textContent: 'Il comune in numeri: statistiche e analisi' }), $('#riepilogo'));
$('#scheda').after($('#adempimento'), numeriComune);

const campoData = $('#data');
let comune, dati, indice, aggiornamento, confine, perimetri, selezionata = null;

try {
  [comune, dati, indice, aggiornamento, confine, perimetri] = await Promise.all(
    [`${BASE}/comune.json`, `${BASE}/schede.json`, `${BASE}/indice.json`, 'data/stato.json', `${BASE}/confine.geojson`,
      `${BASE}/incendi.geojson`].map(leggi));
} catch (errore) {
  $('#scheda').replaceChildren(nodo('p', 'I dati non sono stati caricati. Non trarre conclusioni da questa pagina.', 'allarme'));
  throw errore;
}
// i fogli sono un aiuto per orientarsi: se mancano, il resto della pagina vale lo stesso
const fogliCatasto = await leggi(`${BASE}/fogli.geojson`).catch((errore) => {
  console.warn(errore);
  return { type: 'FeatureCollection', features: [] };
});
// in mappa solo i fogli con almeno una particella percorsa dal fuoco
const fogliInteressati = new Set(Object.keys(dati.particelle).map((r) => scomponi(r)[0]));
fogliCatasto.features = fogliCatasto.features.filter((f) => fogliInteressati.has(f.properties.foglio));
const [primoAnno, ultimoAnno] = [2010, aggiornamento.perimetri.ultimo_anno];
const periodo = `${primoAnno}–${ultimoAnno}`;

campoData.value = /^\d{4}-\d{2}-\d{2}$/.test(parametri.get('d') ?? '') ? parametri.get('d') : oggi();
const rif = () => campoData.value || oggi();
// gli incendi prima del primo anno caricato possono vincolare fino a 15 anni dopo
const avvisoPassato = () => (rif() < `${primoAnno + 15}-01-01`
  ? `Attenzione: a questa data potevano essere attivi vincoli di incendi precedenti al ${primoAnno}, non caricati in questa mappa.`
  : '');

maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile);
const [o, s, e, n] = comune.bbox;
// un comune senza particelle bruciate non ha tile: sorgente vuota, stessi strati
const sorgenteParticelle = comune.tile
  ? { type: 'vector', url: `pmtiles://${new URL(`${BASE}/particelle.pmtiles`, location.href)}` }
  : { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
const strato = comune.tile ? { 'source-layer': 'particelle' } : {};
const mappa = new maplibregl.Map({
  attributionControl: { compact: true }, // crediti dietro il pulsante «i»
  maxPitch: 0, // niente inclinazione
  bearing: 0,
  pitch: 0,
  container: 'mappa',
  hash: 'map', // zoom e centro nel link (map=z/lat/lon), accanto a c, p, d, pr
  bounds: [[o, s], [e, n]],
  fitBoundsOptions: { padding: MARGINI },
  maxZoom: 19,
  locale: { 'GeolocateControl.FindMyLocation': 'Controlla dove mi trovo' },
  style: await stile({
      fogli: { type: 'geojson', data: fogliCatasto },
      particelle: { ...sorgenteParticelle, promoteId: comune.tile ? { particelle: 'r' } : 'r',
        attribution: '© Agenzia delle Entrate · SIF Regione Siciliana' },
      incendi: { type: 'geojson', data: perimetri },
    }, [
      { id: 'vincoli', type: 'fill', source: 'particelle', ...strato, paint: {
        'fill-color': ['match', ['coalesce', ['feature-state', 'stato'], ''], ...Object.entries(COLORI).flat(), 'rgba(0,0,0,0)'],
        'fill-opacity': 0.6 } },
      { id: 'confini', type: 'line', source: 'particelle', ...strato, minzoom: 15,
        paint: { 'line-color': '#4a443d', 'line-width': 0.5 } },
      { id: 'fogli', type: 'line', source: 'fogli', minzoom: 12,
        paint: { 'line-color': '#5b3a8e', 'line-width': 1.6 } },
      { id: 'incendi', type: 'line', source: 'incendi', paint: { 'line-color': '#7a2e12', 'line-width': 1.2, 'line-dasharray': [3, 2] } },
      // perimetri della particella scelta e, sopra, quello dell'incendio indicato
      { id: 'evidenza', type: 'line', source: 'incendi', filter: ['in', ['get', 'oid'], ['literal', []]],
        paint: { 'line-color': '#1456b8', 'line-width': 2.5 } },
      { id: 'attivo-area', type: 'fill', source: 'incendi', filter: ['==', ['get', 'oid'], -1],
        paint: { 'fill-color': '#1456b8', 'fill-opacity': 0.18 } },
      { id: 'attivo', type: 'line', source: 'incendi', filter: ['==', ['get', 'oid'], -1],
        paint: { 'line-color': '#1456b8', 'line-width': 4.5 } },
      // strato invisibile e largo: una linea sottile non si tocca con il dito
      { id: 'tocco', type: 'line', source: 'incendi', paint: { 'line-width': 14, 'line-opacity': 0 } },
      { id: 'scelta', type: 'line', source: 'particelle', ...strato, filter: ['==', ['get', 'r'], ''],
        paint: { 'line-color': '#111', 'line-width': 3 } },
      // evidenza al passaggio del mouse (tooltip attivo): particella e incendio sotto il cursore
      { id: 'sopra-particella', type: 'line', source: 'particelle', ...strato, filter: ['==', ['get', 'r'], ''],
        paint: { 'line-color': '#1456b8', 'line-width': 3 } },
      { id: 'sopra-incendio', type: 'line', source: 'incendi', filter: ['in', ['get', 'oid'], ['literal', []]],
        paint: { 'line-color': '#1456b8', 'line-width': 4 } },
  ]),
});
attribuzioneChiusa(mappa);
// mappa sempre col nord in alto e vista dall'alto: niente rotazione né inclinazione
mappa.dragRotate.disable();
mappa.touchZoomRotate.disableRotation();
mappa.touchPitch.disable();
mappa.keyboard.disableRotation();
mappa.addControl(controlloLogo(), 'bottom-right'); // per primo: resta nell'angolo, sopra l'attribuzione
window.mappa = mappa; // per le prove automatiche
const posizione = new maplibregl.GeolocateControl({
  positionOptions: { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
  fitBoundsOptions: { maxZoom: 17 },
});
window.mappa = mappa; // per le prove automatiche
mappa.addControl(posizione);
// la barra degli strumenti: navigazione, livelli (ortofoto, legenda) e strumenti
let barra; // la barra nasce dopo lo sfondo, che la avvisa già alla prima applicazione
const orto = sfondo(mappa, (si) => barra?.segna('ortofoto', si));
barra = controlloBarra({ riquadro: [[o, s], [e, n]], livelli: [livelloOrtofoto(orto)] });
mappa.addControl(barra, 'top-right');
// le particelle lontane dagli incendi non sono nelle tile: la ricerca le indica con un segnaposto
etichetteFogli(mappa, fogliCatasto);
const segnaposto = new maplibregl.Marker({ color: '#111' });

let filtro = null; // categoria isolata dalla legenda
let stati = new Map(); // riferimento della particella -> categoria alla data scelta
let ripetute = new Set(); // particelle percorse dal fuoco in almeno due anni diversi

// particelle scelte con un clic su una barra dei grafici: si sommano alla legenda (entrambe devono valere)
let sceltaImpostata = false; // lo stato «scelta» sulle particelle va riportato a vero quando la scelta si toglie
let restringi = null; // { chiave, etichetta, scadenza?: id, insieme: Set di riferimenti }

const filtroAttivo = () => Boolean(filtro || restringi);
const nelFiltro = (r) => (!filtro || (filtro === 'ripetute' ? ripetute.has(r) : stati.get(r) === filtro))
  && (!restringi || restringi.insieme.has(r));
const nomeFiltro = () => [filtro && document.querySelector(`#legenda [data-voce="${filtro}"] span`).textContent,
  restringi?.etichetta].filter(Boolean).join(' · ');

// incendi della particella scelta (oids) ed eventuale incendio indicato
function evidenzia(oids = [], attivo = -1) {
  if (!mappa.getLayer('evidenza')) return;
  mappa.setFilter('evidenza', ['in', ['get', 'oid'], ['literal', oids]]);
  mappa.setFilter('attivo', ['==', ['get', 'oid'], attivo]);
  mappa.setFilter('attivo-area', ['==', ['get', 'oid'], attivo]);
  mappa.setPaintProperty('incendi', 'line-opacity', oids.length ? 0.35 : 1);
}

const incendiVisibili = (r) => (dati.particelle[r]?.incendi ?? [])
  .map((v) => v[0]).filter((oid) => avvenuto(dati.incendi[oid], rif()));

function inquadraIncendio(oid) {
  const forma = perimetri.features.find((f) => f.properties.oid === oid)?.geometry;
  if (!forma) return;
  const punti = forma.coordinates.flat(forma.type === 'Polygon' ? 1 : 2);
  const limiti = punti.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(punti[0], punti[0]));
  evidenzia([oid], oid); // da solo: in mezzo agli altri blu non si distingue
  fumetto.remove();
  mappa.fitBounds(limiti, { padding: 30, maxZoom: 16 });
}

const titoloIncendio = (i) => (i.data ? giorno(i.data) : `Anno ${i.anno}`);
const datiIncendio = (i) => [i.ha != null && `${numero(i.ha, 1)} ettari in tutto`, i.id && `n. SIF ${i.id}`]
  .filter(Boolean).join(' · ');

function bottoneIncendio(oid) {
  const b = nodo('button', 'Mappa', 'piccolo');
  b.type = 'button';
  b.title = 'Mostra sulla mappa';
  b.onclick = () => inquadraIncendio(oid);
  return b;
}

const fumetto = new maplibregl.Popup({ maxWidth: '280px', offset: 10 });
const conteParticelle = new Map();
const quanteParticelle = (oid) => {
  if (!conteParticelle.has(oid)) conteParticelle.set(oid, Object.values(dati.particelle).filter((p) => p.incendi.some((v) => v[0] === oid)).length);
  return conteParticelle.get(oid);
};
function descriviIncendi(oids, punto) {
  const lista = oids.map((oid) => ({ oid, i: dati.incendi[oid] })).sort((a, b) => b.i.anno - a.i.anno);
  fumetto.setLngLat(punto).setDOMContent(fumettoIncendi(lista, { rif: rif(), particelle: quanteParticelle, bottone: bottoneIncendio })).addTo(mappa);
}

// il filtro è solo visivo: clic, ricerca e posizione continuano a vedere tutte le particelle
const interruttori = creaInterruttori({ allaChiusuraTooltip: () => chiudiLeggero() });
$('#legenda .note').before(interruttori.elemento);

function applicaFiltro(adatta = false) {
  // «più volte» non è un vincolo: tiene i colori dei vincoli e nasconde le altre particelle
  const tinte = Object.entries(COLORI).filter(([k]) => !filtro || filtro === 'ripetute' || k === filtro).flat();
  const colore = ['match', ['coalesce', ['feature-state', 'stato'], ''], ...tinte, 'rgba(0,0,0,0)'];
  const dellaLegenda = filtro === 'ripetute'
    ? ['case', ['boolean', ['feature-state', 'ripetuta'], false], colore, 'rgba(0,0,0,0)'] : colore;
  mappa.setPaintProperty('vincoli', 'fill-color', restringi
    ? ['case', ['boolean', ['feature-state', 'scelta'], false], dellaLegenda, 'rgba(0,0,0,0)'] : dellaLegenda);
  if (restringi || sceltaImpostata) {
    for (const r of stati.keys()) {
      mappa.setFeatureState({ source: 'particelle', ...(comune.tile && { sourceLayer: 'particelle' }), id: r },
        { scelta: !restringi || restringi.insieme.has(r) });
    }
    sceltaImpostata = Boolean(restringi);
  }
  const anno = ['<=', ['get', 'anno'], Number(rif().slice(0, 4))];
  if (filtroAttivo()) {
    const oid = new Set();
    // i perimetri che spiegano il vincolo scelto; per «più volte» e per le sole barre degli anni, tutti quelli avvenuti
    const vincolo = [filtro, restringi?.scadenza].find((k) => k && k !== 'ripetute');
    for (const r of stati.keys()) {
      if (!nelFiltro(r)) continue;
      const voci = dati.particelle[r].incendi;
      (vincolo
        ? incendiDi(vincolo, voci, dati.incendi, rif())
        : voci.filter((v) => avvenuto(dati.incendi[v[0]], rif())).map((v) => v[0])).forEach((x) => oid.add(x));
    }
    mappa.setFilter('incendi', ['in', ['get', 'oid'], ['literal', [...oid]]]);
    // live zoom: la mappa si stringe sui perimetri rimasti
    if (adatta && interruttori.liveZoom() && oid.size) {
      const punti = perimetri.features.filter((f) => oid.has(f.properties.oid))
        .flatMap((f) => f.geometry.coordinates.flat(f.geometry.type === 'Polygon' ? 1 : 2));
      if (punti.length) mappa.fitBounds(punti.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(punti[0], punti[0])), { padding: 40, maxZoom: 16 });
    }
  } else mappa.setFilter('incendi', anno);
  mappa.setFilter('tocco', mappa.getFilter('incendi'));
  for (const b of document.querySelectorAll('#legenda [data-voce]')) {
    const quante = b.dataset.voce === 'ripetute' ? ripetute.size
      : [...stati.values()].filter((s) => s === b.dataset.voce).length;
    b.querySelector('b').textContent = numero(quante);
    b.querySelector('b').title = quante === 1 ? '1 particella' : `${numero(quante)} particelle`;
    b.setAttribute('aria-pressed', String(filtro === b.dataset.voce));
    b.disabled = !quante && filtro !== b.dataset.voce;
  }
  $('#tutto').hidden = !filtroAttivo();
  riepilogo();
}

function colora() {
  $('#passato').textContent = avvisoPassato();
  stati = new Map(Object.entries(dati.particelle).map(([r, scheda]) => [r, stato(scheda.incendi, dati.incendi, rif())]));
  ripetute = new Set(Object.entries(dati.particelle)
    .filter(([, scheda]) => anniBruciati(scheda.incendi, dati.incendi, rif()).length > 1).map(([r]) => r));
  for (const [r, s] of stati) {
    mappa.setFeatureState({ source: 'particelle', ...(comune.tile && { sourceLayer: 'particelle' }), id: r },
      { stato: s, ripetuta: ripetute.has(r) });
  }
  applicaFiltro();
}

for (const b of document.querySelectorAll('#legenda [data-voce]')) {
  b.addEventListener('click', () => {
    filtro = filtro === b.dataset.voce ? null : b.dataset.voce;
    applicaFiltro(true);
  });
}
$('#tutto').addEventListener('click', () => { filtro = null; restringi = null; applicaFiltro(); });

/** Clic su una barra dei grafici: isola quelle particelle in mappa; un secondo clic sulla stessa barra toglie la scelta. */
function sceltaDaGrafico(chiave) {
  if (restringi?.chiave === chiave) restringi = null;
  else {
    const [tipo, valore] = chiave.split(':');
    const insieme = new Set();
    let etichetta;
    if (tipo === 'volte') {
      const n = Number(valore);
      for (const [r, scheda] of Object.entries(dati.particelle)) {
        const volte = volteBruciata(scheda.incendi, dati.incendi);
        if (n === 4 ? volte >= 4 : volte === n) insieme.add(r);
      }
      etichetta = n === 4 ? 'Bruciate in 4 anni o più' : `Bruciate in ${n} ${n === 1 ? 'anno' : 'anni'}`;
    } else {
      const oggiIso = oggi();
      for (const [r, scheda] of Object.entries(dati.particelle)) {
        if (fineVincoli(scheda.incendi, dati.incendi, oggiIso)[tipo].startsWith(valore)) insieme.add(r);
      }
      etichetta = `${tipo === 'edificazione' ? 'Divieto di edificazione' : 'Destinazione d’uso'} fino al ${valore}`;
    }
    restringi = { chiave, etichetta, insieme, scadenza: tipo === 'volte' ? undefined : tipo };
  }
  applicaFiltro(true);
}

function scriviHash() {
  const p = new URLSearchParams({ c: CODICE });
  if (selezionata) p.set('p', selezionata);
  if (rif() !== oggi()) p.set('d', rif());
  const vista = new URLSearchParams(location.hash.slice(1)).get('map');
  if (vista) p.set('map', vista);
  // MapLibre rilegge map= senza decodificare: le barre restano barre
  history.replaceState(null, '', `#${p.toString().replaceAll('%2F', '/')}`);
}

/** Esito in due righe per la scheda: il vincolo che pesa oggi e fino a quando. «Potenziale»: la mappa non certifica. */
const ESITI = {
  edificazione: { titolo: 'Divieto di edificazione potenziale', anni: 10 },
  destinazione: { titolo: 'Destinazione vincolata potenziale', anni: 15 },
  scaduto: { titolo: 'Vincoli scaduti', anni: 15 },
};
function esitoDi(voci) {
  const esito = stato(voci, dati.incendi, rif());
  const blocco = nodo('div', undefined, 'esito');
  if (!esito || !voci.length) {
    blocco.dataset.stato = 'nessuno';
    blocco.append(nodo('strong', 'Nessun incendio nei dati'),
      nodo('span', 'Non è una certificazione: vuol dire solo che qui non risultano incendi.'));
    return { blocco, decisivo: null };
  }
  const { titolo, anni } = ESITI[esito];
  blocco.dataset.stato = esito;
  // l'incendio che decide la data: quello con la scadenza più lontana tra i vincoli ancora attivi
  // (se sono tutti scaduti, l'ultimo a scadere)
  const decisivo = voci.filter(([oid]) => esito === 'scaduto' || attivo(dati.incendi[oid], anni, rif()))
    .sort((a, b) => scadenza(dati.incendi[a[0]], anni).localeCompare(scadenza(dati.incendi[b[0]], anni))).at(-1);
  const tinta = nodo('i');
  tinta.style.background = COLORI[esito];
  const testa = nodo('strong');
  testa.append(tinta, titolo);
  blocco.append(testa, nodo('span', `${esito === 'scaduto' ? 'scaduti il' : 'fino al'} ${giorno(scadenza(dati.incendi[decisivo[0]], anni))}`),
    nodo('span', `per l’incendio del ${titoloIncendio(dati.incendi[decisivo[0]])} (${quota(decisivo[2])} della particella)` +
      `${diBordo(decisivo) ? ', contatto di bordo' : ''}`, 'origine'));
  // se a decidere è un contatto di bordo, si dice cosa varrebbe senza: la striscia può dipendere dallo scarto fra catasto e perimetro
  if (diBordo(decisivo)) {
    const senza = voci.filter((v) => !diBordo(v) && (esito === 'scaduto' || attivo(dati.incendi[v[0]], anni, rif())))
      .sort((a, b) => scadenza(dati.incendi[a[0]], anni).localeCompare(scadenza(dati.incendi[b[0]], anni))).at(-1);
    blocco.append(nodo('span', senza
      ? `Senza il contatto di bordo: ${esito === 'scaduto' ? 'scaduti il' : 'fino al'} ${giorno(scadenza(dati.incendi[senza[0]], anni))} ` +
        `(incendio del ${titoloIncendio(dati.incendi[senza[0]])}, ${quota(senza[2])} della particella).`
      : 'Senza il contatto di bordo questo vincolo non risulterebbe attivo.', 'origine'));
  }
  if (particelleSegnalate) blocco.append(nodo('span', 'Mappa incompleta: questa scheda viene dai dati, non dalla mappa.', 'origine'));
  return { blocco, decisivo: decisivo[0] };
}

function mostra(r) {
  selezionata = r;
  segnaposto.remove();
  const [codiceFoglio, particella] = scomponi(r);
  const punto = indice[codiceFoglio]?.[particella];
  if (!dati.particelle[r] && punto) segnaposto.setLngLat(punto).addTo(mappa);
  scriviHash();
  mappa.getLayer('scelta') && mappa.setFilter('scelta', ['==', ['get', 'r'], r]);
  evidenzia(incendiVisibili(r));
  fumetto.remove();
  const corpo = [nodo('h2', `Foglio ${nomeFoglio(codiceFoglio)}, particella ${particella}`)];
  const scheda = dati.particelle[r];
  const voci = (scheda?.incendi ?? []).filter((v) => avvenuto(dati.incendi[v[0]], rif()));
  const { blocco: esito, decisivo } = esitoDi(voci);
  corpo.push(esito);
  if (voci.length) corpo.push(nodo('p', 'Vale solo se il terreno era bosco o pascolo. Confermalo con il catasto incendi approvato dal Comune.', 'fonti avvertenza'));

  if (!voci.length) {
    corpo.push(nodo('p', `Nessun incendio nei dati disponibili per gli anni ${periodo}` +
      (scheda ? ` fino al ${giorno(rif())}.` : '.')));
  } else {
    corpo.push(nodo('p', `Superficie ${numero(scheda.mq)} m², percorsa dal fuoco ` +
      `${numero(scheda.bruciati)} m² (${numero(Math.min(100, scheda.bruciati / scheda.mq * 100), 1)}%) nell’intero periodo.`));
    const anni = anniBruciati(scheda.incendi, dati.incendi, rif());
    corpo.splice(3, 0, nodo('p', `Percorsa dal fuoco in ${anni.length === 1 ? '1 anno' : `${anni.length} anni`}: ${anni.join(', ')}.`, 'sintesi'));
    if (voci.every(diBordo)) {
      corpo.push(nodo('p', 'Contatto di bordo: la parte in comune è una striscia stretta, che può dipendere dallo scarto ' +
        'fra mappa catastale e perimetro dell’incendio. I Comuni includono spesso queste particelle: verifica.', 'avviso'));
    }
    const dominante = voci.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    const elenco = nodo('ul');
    for (const voceIncendio of voci.sort((a, b) => dati.incendi[b[0]].anno - dati.incendi[a[0]].anno)) {
      const [oid, mq, pct] = voceIncendio;
      const i = dati.incendi[oid];
      const voce = nodo('li');
      const dettaglio = nodo('details');
      dettaglio.open = oid === decisivo || oid === dominante; // aperti: quello che decide la data e quello più esteso
      const sommario = nodo('summary');
      sommario.append(nodo('strong', titoloIncendio(i)), ` ${i.localita ?? ''}: ${numero(mq)} m² di questa particella (${quota(pct)})`);
      voce.append(dettaglio);
      dettaglio.append(sommario, nodo('div', datiIncendio(i), 'fonti'), bottoneIncendio(oid));
      if (diBordo(voceIncendio)) dettaglio.append(nodo('div', 'Contatto di bordo: striscia stretta lungo il confine, da verificare.', 'fonti'));
      const tabella = nodo('table');
      for (const v of VINCOLI) {
        const fine = scadenza(i, v.anni);
        const riga = nodo('tr', undefined, rif() > fine ? 'passato' : '');
        const cella = nodo('td', `${v.nome} (${v.su})`);
        if (v.eccezione) cella.title = v.eccezione;
        riga.append(cella, nodo('td', `${rif() > fine ? 'scaduto il' : 'fino al'} ${giorno(fine)}`));
        tabella.append(riga);
      }
      dettaglio.append(tabella);
      elenco.append(voce);
    }
    corpo.push(elenco);
    corpo.push(
      nodo('p', 'Vincolo potenziale: i dati non dicono se la porzione bruciata era bosco, pascolo o altro. ' +
        'Sono previste eccezioni: controlla il testo di legge.', 'avviso'),
      nodo('p', 'Fonte: perimetri SIF, cartografia catastale dell’Agenzia delle Entrate.', 'fonti'));
  }
  const copia = nodo('button', 'Copia il link alla particella');
  copia.type = 'button';
  copia.onclick = async () => { await navigator.clipboard.writeText(linkCondivisione().replace(/&map=[^&]*/, '')); copia.textContent = 'Link copiato'; };
  corpo.push(copia);
  $('#scheda').replaceChildren(...corpo);
  inVista();
}

// le statistiche stanno sopra: quando cambia la scheda si porta sotto gli occhi
const inVista = () => $('#scheda').scrollIntoView({ block: 'start' });

// le particelle di montagna sono grandi: si guarda da più lontano per vederne il contorno
function zoomPer(r) {
  const mq = dati.particelle[r]?.mq ?? 0;
  return mq > 5e5 ? 14 : mq > 5e4 ? 15.5 : 17;
}

const messaggio = (...elementi) => {
  selezionata = null;
  segnaposto.remove();
  mappa.getLayer('scelta') && mappa.setFilter('scelta', ['==', ['get', 'r'], '']);
  evidenzia();
  scriviHash();
  $('#scheda').replaceChildren(...elementi);
  inVista();
};

const bottoneParticella = (r) => {
  const [codice, particella] = scomponi(r);
  const b = nodo('button', `Foglio ${nomeFoglio(codice)}, particella ${particella}`);
  b.type = 'button';
  b.onclick = () => mostra(r);
  return b;
};

const particelleIn = (area) => [...new Map(mappa.queryRenderedFeatures(area, { layers: ['vincoli'] })
  .map((f) => [f.properties.r, f.properties])).values()];

// risposta alla posizione rilevata: mai «nessun incendio» senza dire con quale precisione
function rispondiPosizione({ longitude, latitude, accuracy }) {
  const punto = [longitude, latitude];
  const precisione = `Posizione rilevata con un errore di circa ${numero(accuracy)} m.`;
  // prima le particelle, poi il confine: quello ISTAT è semplificato e alcune particelle del Comune ne restano fuori
  const nelComune = dentro(confine, punto);
  const p = mappa.project(punto);
  const raggio = Math.max(8, Math.min(accuracy, 200)) / metriPerPixel(latitude, mappa.getZoom());
  const sotto = accuracy > 200 ? [] : particelleIn([p.x, p.y]);
  const vicine = accuracy > 200 ? []
    : particelleIn([[p.x - raggio, p.y - raggio], [p.x + raggio, p.y + raggio]]).filter((x) => x.b);
  const lontano = !nelComune && distanzaBordo(confine, punto) > Math.max(50, accuracy);
  if (lontano && !sotto.length && !vicine.length) {
    messaggio(nodo('p', precisione), nodo('p', `Sei fuori dal Comune di ${comune.nome}: qui sono caricati solo i suoi ` +
      'dati. Non significa che il terreno non sia stato percorso dal fuoco.', 'allarme'));
    comuneDi(punto).then((c) => {
      if (!c || c.codice === CODICE) return;
      const b = nodo('button', `Apri il Comune di ${c.nome}`);
      b.type = 'button';
      b.onclick = () => apriComune(c.codice, { gps: '1' });
      $('#scheda').append(b);
    });
    return;
  }
  if (accuracy > 200) {
    return messaggio(nodo('p', precisione), nodo('p', 'La posizione è troppo imprecisa per indicare una particella. ' +
      'Riprova all’aperto, con il GPS attivo, o cerca per foglio e particella.', 'allarme'));
  }
  const avvisi = [nodo('p', `${precisione} La particella indicata va verificata con foglio e numero.`, 'avviso')];
  if (distanzaBordo(confine, punto) < Math.max(50, accuracy)) {
    avvisi.push(nodo('p', `Sei vicino al confine del Comune di ${comune.nome}: il terreno potrebbe essere in un altro Comune: controlla anche quello.`, 'allarme'));
  }
  const altre = vicine.filter((x) => !sotto.some((s) => s.r === x.r));
  if (sotto.length === 1) {
    mostra(sotto[0].r);
    $('#scheda').prepend(...avvisi);
  } else if (sotto.length) {
    messaggio(...avvisi, nodo('p', 'Il punto cade su più particelle:'), ...sotto.map((x) => bottoneParticella(x.r)));
  } else if (nelComune) {
    messaggio(...avvisi, nodo('p', `Nel punto rilevato non risultano particelle percorse dal fuoco nei dati ${periodo}.`));
  } else {
    // fuori dal confine e senza particella sotto: non si può rispondere «nessun incendio»
    messaggio(...avvisi, nodo('p', `Non è possibile stabilire se il punto è nel Comune di ${comune.nome}. ` +
      'Non trarne la conclusione che il terreno non sia stato percorso dal fuoco.', 'allarme'));
  }
  if (altre.length) {
    $('#scheda').append(nodo('p', `Entro l’errore di posizione ci sono ${altre.length} particelle percorse dal fuoco:`, 'allarme'),
      ...altre.slice(0, 12).map((x) => bottoneParticella(x.r)));
  }
}

posizione.on('geolocate', (e) => mappa.once('idle', () => {
  if (mappa.getZoom() >= 16 || e.coords.accuracy > 200) return rispondiPosizione(e.coords);
  mappa.once('idle', () => rispondiPosizione(e.coords));
  mappa.jumpTo({ center: [e.coords.longitude, e.coords.latitude], zoom: 16 });
}));
const POSIZIONE_NEGATA = 'L’accesso alla posizione è negato. Puoi abilitarlo nelle impostazioni del browser o cercare per foglio e particella.';
const POSIZIONE_ASSENTE = 'Non è stato possibile rilevare la posizione. Riprova o cerca per foglio e particella.';
posizione.on('error', (e) => messaggio(nodo('p', e.code === 1 ? POSIZIONE_NEGATA : POSIZIONE_ASSENTE, 'allarme')));
$('#posizione').addEventListener('click', async () => {
  // con il permesso già negato il controllo della mappa si disattiva senza emettere errori
  const permesso = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
  if (permesso?.state === 'denied') return messaggio(nodo('p', POSIZIONE_NEGATA, 'allarme'));
  messaggio(nodo('p', 'Cerco la tua posizione…'));
  if (!posizione.trigger()) messaggio(nodo('p', POSIZIONE_ASSENTE, 'allarme'));
});

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre',
  'ottobre', 'novembre', 'dicembre'];

// sotto i 10 ettari serve il decimale, altrimenti un incendio piccolo diventa «0 ha»
const ettariScritti = (v) => (v > 0 && v < 0.1 ? 'meno di 0,1' : numero(v, v < 10 ? 1 : 0));

/** Quando finiscono i vincoli e quante volte ha bruciato lo stesso terreno; le scadenze contano da oggi. */
function vincoliGrafici(a) {
  const al = oggi();
  const r = riassunto(dati, al, primoAnno, ultimoAnno);
  const ha = (v) => `${ettariScritti(v)} ha`;
  const scadenze = (id) => (r.scadenze[id].some((v) => v > 0)
    ? graficoScadenze(r.scadenze[id], Number(al.slice(0, 4)), ha, id, sceltaDaGrafico) : nodo('p', 'Nessun vincolo ancora attivo.', 'fonti'));
  return [nodo('h3', 'Quando finiscono i vincoli'),
    nodo('p', `Ettari che escono dal vincolo in ciascun anno, contando da oggi (${giorno(al)}). Una particella con più ` +
      'incendi esce alla scadenza dell’ultimo; valgono solo se il terreno era bosco o pascolo. ' +
      'Tocca una barra per vedere in mappa solo quelle particelle.', 'fonti'),
    nodo('h4', `Divieto di edificazione (${DURATA.edificazione} anni)`), scadenze('edificazione'),
    nodo('h4', `Destinazione d’uso non modificabile (${DURATA.destinazione} anni)`), scadenze('destinazione'),
    ...(a.ripetute ? [nodo('h3', 'Bruciate più volte'),
      nodo('p', 'Ettari per numero di anni diversi in cui la particella è stata percorsa dal fuoco. Tocca una barra per vederle in mappa.', 'fonti'),
      graficoRicorrenza(r.ricorrenza.ettari, ha, sceltaDaGrafico)] : [])];
}

/** Cifre, confronto e grafici del comune sull'intero periodo (non dipendono dalla data di riferimento). */
function statistiche() {
  const a = analisi(dati, primoAnno, ultimoAnno);
  const titolo = nodo('h2', `Statistiche e analisi, ${periodo}`);
  if (!a.particelle) {
    return [titolo, nodo('p', `Nessuna particella percorsa dal fuoco nei dati ${periodo}. Non significa che il terreno ` +
      'sia libero da vincoli.')];
  }
  const tessere = nodo('div', undefined, 'tessere');
  for (const [valore, testo] of [[ettariScritti(a.ettari), 'ettari di particelle percorsi'], [numero(a.incendi), 'incendi'],
    [numero(a.particelle), 'particelle interessate'], [numero(a.ripetute), 'percorse in anni diversi']]) {
    const t = nodo('div');
    t.append(nodo('strong', valore), nodo('span', testo));
    tessere.append(t);
  }
  const elenco = nodo('ul', undefined, 'analisi');
  const peggiore = a.anni.reduce((m, v) => (v.ettari > m.ettari ? v : m));
  const media = (lista) => lista.reduce((t, v) => t + v.ettari, 0) / lista.length;
  const [prima, dopo] = [a.anni.slice(0, -5), a.anni.slice(-5)];
  const conFuoco = a.anni.filter((v) => v.ettari);
  if (conFuoco.length === 1) {
    elenco.append(nodo('li', `Ha preso fuoco in un solo anno su ${a.anni.length}, il ${conFuoco[0].anno}.`));
  } else {
    elenco.append(
      nodo('li', `L’anno peggiore è il ${peggiore.anno}: ${ettariScritti(peggiore.ettari)} ha.`),
      nodo('li', `Negli ultimi 5 anni in media ${ettariScritti(media(dopo))} ha l’anno; ` +
        `dal ${prima[0].anno} al ${prima.at(-1).anno} erano ${ettariScritti(media(prima))}.`),
      nodo('li', `Ha preso fuoco in ${conFuoco.length} anni su ${a.anni.length}.`));
  }
  const maggiori = nodo('ol', undefined, 'maggiori');
  for (const { oid, ettari } of a.maggiori) {
    const i = dati.incendi[oid];
    const voce = nodo('li');
    const testo = nodo('span');
    testo.append(nodo('strong', titoloIncendio(i)), ` ${i.localita ?? ''}: ${ettariScritti(ettari)} ha nel comune`);
    const riga = nodo('div');
    riga.append(testo, bottoneIncendio(oid));
    voce.append(riga);
    maggiori.append(voce);
  }
  return [titolo, tessere, elenco, nodo('div', undefined, 'scheda-atlante'),
    nodo('h3', 'Ettari per anno'),
    barre(a.anni.map((v) => ({ breve: `’${String(v.anno).slice(2)}`, nome: String(v.anno), valore: v.ettari,
      incendi: v.incendi })),
      (v) => `${ettariScritti(v)} ha`, ['Anno', 'Ettari']),
    ...(a.senzaData < a.incendi ? [nodo('h3', 'In quali mesi'),
      barre(a.mesi.map((v, i) => ({ breve: MESI[i][0].toUpperCase(), nome: MESI[i], valore: v })),
        (v) => `${numero(v)} ${v === 1 ? 'incendio' : 'incendi'}`, ['Mese', 'Incendi'])] : []),
    ...(a.senzaData ? [nodo('p', `Incendi senza data, non compresi nei mesi: ${numero(a.senzaData)}.`, 'fonti')] : []),
    ...(a.concentrazione.n >= 10 ? [nodo('h3', 'Pochi incendi, molti ettari'),
      nodo('p', `Quota degli ettari fatta dagli incendi più estesi, su ${numero(a.concentrazione.n)} incendi.`, 'fonti'),
      graficoConcentrazione(a.concentrazione), nodo('p', leggiConcentrazione(a.concentrazione), 'fonti')] : []),
    ...vincoliGrafici(a),
    nodo('h3', 'Gli incendi più estesi'),
    maggiori,
    nodo('p', 'Escluse le strade e le acque; compresi i contatti di bordo. Negli ettari per anno il terreno bruciato più volte ' +
      'conta ogni volta; nel totale in alto conta una volta sola.', 'fonti')];
}

// calcolate una volta sola: il filtro della legenda non le cambia (e i grafici restano aperti)
let blocco;

function riepilogo() {
  blocco ??= statistiche();
  $('#riepilogo').replaceChildren(...blocco);
  // il posto in classifica arriva con i confini di tutti i comuni
  leggiPanoramica().then(({ features }) => {
    const p = classifica(features.map((f) => f.properties), CODICE);
    const elenco = $('#riepilogo .analisi');
    if (!p || !elenco || elenco.querySelector('.posto')) return;
    elenco.prepend(nodo('li', `È ${p.sicilia}° su ${p.comuni} comuni in Sicilia per ettari percorsi, ` +
      `${p.provincia}° su ${p.inProvincia} nella sua provincia.`, 'posto'),
    ...(p.quota ? [nodo('li', `Il ${p.quota < 1 ? 'meno dell’1' : numero(p.quota, p.quota < 10 ? 1 : 0)}% del territorio è in particelle percorse dal fuoco: ` +
      `${p.quotaSicilia}° in Sicilia, ${p.quotaProvincia}° nella provincia.`)] : []));
  });
  Promise.all([leggiAtlante(), leggiCommissariati().catch(() => null)]).then(([atlante, elenco2026]) => {
    const posto = $('#riepilogo .scheda-atlante');
    if (atlante && posto && !posto.children.length) posto.append(...schedaAtlante(atlante, CODICE, elenco2026));
  });
  segnaScelta($('#riepilogo'), restringi?.chiave);
  if (filtroAttivo()) {
    const mostrate = [...stati.keys()].filter(nelFiltro).map((r) => dati.particelle[r]);
    const avviso = nodo('p', `In mappa solo «${nomeFiltro()}» al ${giorno(rif())}: ${numero(mostrate.length)} particelle, ` +
      `${numero(mostrate.reduce((t, s) => t + s.bruciati, 0) / 1e4)} ettari percorsi dal fuoco. `, 'avviso');
    avviso.append(Object.assign(nodo('button', 'Mostra tutto', 'piccolo'), { type: 'button',
      onclick: () => { filtro = null; restringi = null; applicaFiltro(); } }));
    $('#riepilogo').prepend(avviso);
  }
}

function statoDati() {
  const { ultimo_controllo: controllo, ultima_variazione: variazione, ultimo_anno: anno } = aggiornamento.perimetri;
  const righe = [`Ultimo controllo: ${giorno(controllo.slice(0, 10))}. Ultima variazione dei dati: ` +
    `${giorno(variazione.slice(0, 10))}. Ultimo anno disponibile: ${anno}.`];
  const elementi = [nodo('span', righe[0])];
  if (Date.now() - Date.parse(controllo) > 7 * 864e5) {
    elementi.push(nodo('span', ' Attenzione: i dati non vengono controllati da oltre 7 giorni.', 'allarme'));
  }
  $('#aggiornamento').replaceChildren(...elementi);
}

$('#comune').textContent = comune.nome;
$('#titolo').textContent = comune.nome;
document.title = `${comune.nome} · Catasto dei soprassuoli percorsi dal fuoco`;
leggiCommissariati().then((elenco) => $('#adempimento').replaceChildren(riquadroStato(elenco, CODICE)))
  .catch(() => $('#adempimento').replaceChildren(nodo('p', 'Elenco dei commissariati non caricato.', 'allarme')));
riepilogo();
statoDati();

// foglio e particella a scalare: solo ciò che esiste nel comune e, se la legenda filtra, solo ciò che è in mappa
const campoFoglio = $('#foglio'), campoParticella = $('#particella');
// l'elenco propone solo fogli e particelle toccati da un incendio (quelli in schede.json), ristretti dalla legenda se filtra
const bruciata = (codice, n) => riferimento(CODICE, codice, n) in dati.particelle;
const ammessa = () => (filtroAttivo() ? (codice, n) => nelFiltro(riferimento(CODICE, codice, n)) : bruciata);
const gruppoFiltro = () => (filtroAttivo() ? `Solo «${nomeFiltro()}»` : undefined);
const MOSTRATI = 40;
const inizioDi = (testo) => testo.trim().toUpperCase().replace(/^0+(?=.)/, '');
// un elenco vuoto per colpa della legenda non deve sembrare «non esiste»
const senzaRisultati = (tutti, testo, nascosto, assente) => (filtroAttivo() && tutti.some((v) => v.startsWith(inizioDi(testo)))
  ? `${nascosto} ${gruppoFiltro().replace('Solo ', '')}: tocca «Mostra tutto» nella legenda.` : assente);
const daElenco = (valori, testo, voce) => {
  if (!testo.trim()) return []; // a campo vuoto nessun elenco: i suggerimenti partono dalla prima cifra
  const inizio = inizioDi(testo);
  const buoni = valori.filter((v) => v.startsWith(inizio));
  const voci = buoni.slice(0, MOSTRATI).map(voce);
  if (buoni.length > MOSTRATI) voci.push({ testo: `altri ${numero(buoni.length - MOSTRATI)}: continua a scrivere`, valore: testo });
  return voci;
};
const elencoFogli = suggeritore(campoFoglio, (testo) => daElenco(fogli(indice, ammessa()), testo,
  (f) => ({ testo: f, gruppo: gruppoFiltro() ?? 'Fogli del comune', scegli: () => campoParticella.focus() })),
(testo) => !testo.trim() ? '' : senzaRisultati(fogli(indice, bruciata), testo, 'Il foglio esiste, ma non ha particelle', 'Nessun foglio colpito da incendi inizia così.'));
const elencoParticelle = suggeritore(campoParticella, (testo) => (campoFoglio.value
  ? daElenco(particelle(indice, campoFoglio.value, ammessa()), testo,
    (n) => ({ testo: n, gruppo: gruppoFiltro() ?? `Particelle del foglio ${campoFoglio.value}`,
      scegli: () => $('#ricerca').requestSubmit() }))
  : []), (testo) => (!testo.trim() ? '' : campoFoglio.value
  ? senzaRisultati(particelle(indice, campoFoglio.value, bruciata), testo, 'La particella esiste, ma non è fra quelle', 'Nessuna particella colpita da incendi inizia così.')
  : 'Scegli prima il foglio.'));
campoFoglio.addEventListener('input', () => { campoParticella.value = ''; });

$('#ricerca').addEventListener('submit', (evento) => {
  evento.preventDefault();
  elencoFogli.chiudi();
  elencoParticelle.chiudi();
  const f = new FormData(evento.target);
  const trovate = cerca(indice, f.get('foglio'), f.get('particella'));
  if (!trovate.length) {
    $('#scheda').replaceChildren(nodo('p', `Il foglio ${f.get('foglio')}, particella ${f.get('particella')} non risulta ` +
      `nella cartografia catastale di ${comune.nome}. Questo non dice nulla sugli incendi.`));
    inVista();
    return;
  }
  const vai = (t) => {
    const r = riferimento(CODICE, t.codice, t.numero);
    mostra(r);
    mappa.flyTo({ center: t.punto, zoom: zoomPer(r) });
  };
  if (trovate.length === 1) return vai(trovate[0]);
  const scelte = trovate.map((t) => {
    const b = nodo('button', `Foglio ${nomeFoglio(t.codice)}`);
    b.type = 'button';
    b.onclick = () => vai(t);
    return b;
  });
  $('#scheda').replaceChildren(nodo('p', 'Ci sono più particelle con questo numero. Quale cerchi?'), ...scelte);
  inVista();
});

campoData.addEventListener('change', () => {
  colora();
  if (selezionata) mostra(selezionata);
  else scriviHash();
});

// se le particelle non arrivano la mappa resta mezza vuota: va detto, senza far pensare che il terreno sia libero
mappa.on('error', (e) => {
  if (particelleSegnalate || e.sourceId !== 'particelle') return;
  particelleSegnalate = true;
  const riprova = Object.assign(nodo('button', 'Riprova'), { type: 'button' });
  riprova.addEventListener('click', () => location.reload());
  const avviso = nodo('div', undefined, 'avviso-mappa');
  avviso.setAttribute('role', 'alert');
  avviso.append(nodo('p', 'Le particelle non sono disponibili sulla mappa. La ricerca per foglio e particella usa altri dati e funziona.'), riprova);
  $('#passato').after(avviso);
  dispatchEvent(new Event('caricamento-finito')); // il caricamento è finito, con un errore: via barra e «Carico i dati…»
});

mappa.on('load', () => {
  colora();
  if (parametri.has('gps')) $('#posizione').click();
  const r = parametri.get('p');
  if (r?.startsWith(CODICE)) {
    const [codice, particella] = scomponi(r);
    const punto = indice[codice]?.[particella];
    if (punto) {
      mostra(r);
      // la vista scritta nel link vince sull'inquadratura della particella
      if (!parametri.has('map')) mappa.jumpTo({ center: punto, zoom: zoomPer(r) });
    }
  }
});
// incendi sul punto: i perimetri sotto il cursore (linea larga per il dito) e quelli che lo contengono
function incendiSotto(e) {
  const oids = new Set(mappa.queryRenderedFeatures(e.point, { layers: ['tocco'] }).map((f) => f.properties.oid));
  for (const f of perimetri.features) {
    const oid = f.properties.oid;
    if (!oids.has(oid) && avvenuto(dati.incendi[oid], rif()) && dentro(f.geometry, e.lngLat.toArray())) oids.add(oid);
  }
  return [...oids];
}
const incendiSullaLinea = (e) => [...new Set(mappa.queryRenderedFeatures(e.point, { layers: ['tocco'] }).map((f) => f.properties.oid))];

mappa.on('click', (e) => {
  const linee = incendiSotto(e);
  const [trovata] = particelleIn([e.point.x, e.point.y]);
  if (linee.length) {
    if (trovata) mostra(trovata.r);
    return descriviIncendi(linee, e.lngLat);
  }
  if (trovata) return mostra(trovata.r);
  if (!dentro(confine, e.lngLat.toArray())) {
    return messaggio(nodo('p', `Fuori dal Comune di ${comune.nome}: nessun dato. Non significa che non ci siano stati incendi.`));
  }
  messaggio(nodo('p', mappa.getZoom() < 14
    ? 'Avvicinati per toccare le particelle.'
    : `Qui non risultano particelle percorse dal fuoco nei dati ${periodo}. Per identificare la particella usa la ricerca.`));
});
// un solo controllo per particelle e perimetri: uscendo dall'una non si perde la mano sull'altro
mappa.on('mousemove', (e) => {
  if (!mappa.getLayer('tocco')) return;
  const cliccabile = mappa.queryRenderedFeatures(e.point, { layers: ['tocco', 'vincoli'] }).length;
  mappa.getCanvas().style.cursor = cliccabile ? 'pointer' : '';
  suParticella(e);
});
mappa.on('mouseout', chiudiLeggero);
mappa.on('click', chiudiLeggero);

// sul computer: scheda breve della particella sotto il cursore (il clic apre quella completa)
const leggero = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: '260px', offset: 12, className: 'fumetto-lieve' });
const NOMI_STATO = { edificazione: 'Divieto di edificazione potenziale', destinazione: 'Destinazione vincolata potenziale', scaduto: 'Vincoli scaduti' };
let ultimaParticella = null;
const mouse = matchMedia('(hover: hover) and (pointer: fine)');
// evidenzia sulla mappa ciò che descrive la scheda breve (nulla se i due argomenti mancano)
function sopra(r = '', oids = []) {
  if (!mappa.getLayer('sopra-particella')) return;
  mappa.setFilter('sopra-particella', ['==', ['get', 'r'], r]);
  mappa.setFilter('sopra-incendio', ['in', ['get', 'oid'], ['literal', oids]]);
}
function chiudiLeggero() { ultimaParticella = null; sopra(); leggero.remove(); }
function suParticella(e) {
  if (!mouse.matches || !interruttori.tooltip() || fumetto.isOpen()) return chiudiLeggero();
  // sopra il perimetro di un incendio: scheda breve dell'incendio
  const sulla = incendiSullaLinea(e).filter((oid) => avvenuto(dati.incendi[oid], rif()));
  if (sulla.length) {
    const chiave = `i${sulla.join(',')}`;
    if (chiave !== ultimaParticella) {
      ultimaParticella = chiave;
      const lista = sulla.slice(0, 3).map((oid) => ({ oid, i: dati.incendi[oid] })).sort((a, b) => b.i.anno - a.i.anno);
      leggero.setDOMContent(fumettoIncendi(lista, { rif: rif(), particelle: quanteParticelle, lieve: true }));
    }
    sopra('', sulla.slice(0, 3));
    return leggero.setLngLat(e.lngLat).addTo(mappa);
  }
  const f = mappa.queryRenderedFeatures(e.point, { layers: ['vincoli'] })[0];
  if (!f) return chiudiLeggero();
  const r = f.properties.r;
  sopra(r);
  if (r !== ultimaParticella) {
    ultimaParticella = r;
    const [foglio, numeroP] = scomponi(r);
    const scheda = dati.particelle[r];
    const esito = stati.get(r);
    const voci = (scheda?.incendi ?? []).filter((v) => avvenuto(dati.incendi[v[0]], rif()));
    // data che decide l'esito: la scadenza più lontana tra gli incendi ancora attivi (se tutti scaduti, l'ultima)
    const anniVincolo = { edificazione: 10, destinazione: 15, scaduto: 15 }[esito];
    const fine = esito && voci.map(([oid]) => dati.incendi[oid])
      .filter((i) => esito === 'scaduto' || attivo(i, anniVincolo, rif())).map((i) => scadenza(i, anniVincolo)).sort().at(-1);
    leggero.setDOMContent(fumettoParticella({ titolo: `Foglio ${nomeFoglio(foglio)}, particella ${numeroP}`,
      stato: esito, nomeStato: NOMI_STATO[esito], anni: anniBruciati(voci, dati.incendi, rif()),
      primoAnno, ultimoAnno,
      mq: scheda?.mq, bruciati: scheda?.bruciati, fino: fine && giorno(fine), incendi: voci.length,
      bordo: voci.length > 0 && voci.every(diBordo) }));
  }
  leggero.setLngLat(e.lngLat).addTo(mappa);
}
