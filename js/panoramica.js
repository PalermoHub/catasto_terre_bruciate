// Vista d'insieme: i comuni siciliani colorati per ettari di particelle percorse dal fuoco.
import { leggiPanoramica, creaRicerca, comuneDi, apriComune } from './comuni.js';
import { PROVINCE } from './ricerca.js';
import { miniatura } from './miniatura.js';
import { barre } from './grafico.js';
import { ANNI_SCADENZA, quotaBruciata } from './analisi.js';
import { graficoConcentrazione, graficoMesi, leggiConcentrazione, mappaCalore } from './grafici_regione.js';
import { DURATA, graficoRicorrenza, graficoScadenze } from './grafici_vincoli.js';
import { leggiAtlante } from './atlante.js';
import { stile, sfondo, livelloOrtofoto } from './sfondo.js';
import { attribuzioneChiusa, controlloBarra, controlloLogo, MARGINI } from './strumenti.js';
import { ETICHETTA, leggiCommissariati, statistiche } from './commissariati.js';
import { fumettoComune } from './fumetto.js';
import { creaInterruttori } from './interruttori.js';

export const CLASSI = [
  [0, '#eee8dc', 'nessuna particella'],
  [0, '#fbdcb0', 'meno di 100 ha'],
  [100, '#f2a263', '100–500 ha'],
  [500, '#d2602f', '500–2.000 ha'],
  [2000, '#8e2410', 'oltre 2.000 ha'],
];

const $ = (s) => document.querySelector(s);
const nodo = (tag, testo, classe) => {
  const e = document.createElement(tag);
  if (testo !== undefined) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
};
// «nessuna particella» vuol dire zero particelle percorse, non «meno di un ettaro»: come nel riepilogo
const classeDi = (c) => (c.certe ? CLASSI.findLastIndex(([soglia]) => c.ettari >= soglia) : 0);
const numero = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const giorno = (iso) => iso.slice(0, 10).split('-').reverse().join('/');

document.body.classList.add('insieme');

let comuni, stato, elenco, atlante;
try {
  [comuni, stato, elenco, atlante] = await Promise.all([leggiPanoramica(), fetch('data/stato.json').then((r) => r.json()),
    leggiCommissariati(), leggiAtlante()]);
} catch (errore) {
  $('#scheda').replaceChildren(nodo('p', 'I dati non sono stati caricati. Non trarre conclusioni da questa pagina.', 'allarme'));
  throw errore;
}
const richiesta = new URLSearchParams(location.hash.slice(1)).get('pr');
const PROVINCIA = Object.hasOwn(PROVINCE, richiesta ?? '') ? richiesta : '';
await creaRicerca(PROVINCIA);

const periodo = `2010–${stato.perimetri.ultimo_anno}`;
// tutto ciò che segue (cifre, legenda, inquadratura) vale per l'ambito scelto: Sicilia o una provincia
const nellAmbito = (p) => !PROVINCIA || p.provincia === PROVINCIA;
$('#miniatura').replaceChildren(miniatura(comuni.features, (p) => p.provincia === PROVINCIA,
  PROVINCIA ? `Provincia di ${PROVINCE[PROVINCIA]} in Sicilia` : 'Sicilia'));
const voci = comuni.features.map((f) => f.properties).filter(nellAmbito);
const ambito = PROVINCIA ? `Provincia di ${PROVINCE[PROVINCIA]}` : 'Sicilia';
if (PROVINCIA) $('#comune').textContent = ambito;
else $('.sottotitolo').hidden = true;
$('#scheda').replaceChildren(nodo('p', PROVINCIA ? 'Scegli un comune della provincia o toccalo sulla mappa.'
  : 'Cerca una provincia o un comune, oppure tocca la mappa.'));
const cifre = statistiche(voci, elenco.insieme);
const tessera = (valore, testo) => {
  const t = nodo('div');
  t.append(nodo('strong', valore), nodo('span', testo));
  return t;
};
const tessere = nodo('div', undefined, 'tessere');
tessere.append(
  tessera(numero(cifre.commissariati), `comuni commissariati su ${numero(cifre.comuni)}`),
  tessera(`${numero(cifre.quota)}%`, `degli ettari bruciati è in quei comuni (${numero(cifre.ettariCommissariati)} ha)`),
  tessera(numero(cifre.ettari), 'ettari di particelle percorsi dal fuoco'),
  tessera(numero(cifre.senzaFuoco), 'comuni senza particelle percorse'));
// vincoli, ripetute e andamento: somme delle cifre precalcolate da scripts/riassunto_sicilia.mjs
const approfondimenti = [];
if (comuni.riassunto) {
  const { al, primoAnno } = comuni.riassunto;
  const somma = (valore) => voci.reduce((t, c) => t + valore(c), 0);
  const quota = (ha) => `${numero(cifre.ettari ? (ha / cifre.ettari) * 100 : 0)}%`;
  const tabella = nodo('table', undefined, 'cifre');
  const testa = nodo('tr');
  testa.append(nodo('th', 'Vincolo'), nodo('th', 'Ettari'), nodo('th', 'Quota'));
  tabella.append(testa, ...[['edificazione', 'Divieto di edificazione'], ['destinazione', 'Solo destinazione vincolata'],
    ['scaduto', 'Scaduto']].map(([id, nome]) => {
    const ha = somma((c) => c.vincoli[id]);
    const riga = nodo('tr');
    riga.append(nodo('td', nome), nodo('td', numero(ha)), nodo('td', quota(ha)));
    return riga;
  }));
  const ripetuti = somma((c) => c.ettariRipetuti);
  const annoRif = Number(al.slice(0, 4));
  const ha = (n) => `${numero(n)} ha`;
  const scadenze = (id) => graficoScadenze(
    Array.from({ length: ANNI_SCADENZA }, (_, i) => somma((c) => c.scadenze[id][i])), annoRif, ha);
  const ricorrenza = [0, 1, 2, 3].map((i) => ({ ettari: somma((c) => c.ricorrenza.ettari[i]),
    particelle: somma((c) => c.ricorrenza.particelle[i]) }));
  // gli incendi si contano sui perimetri: sommando i comuni, chi attraversa un confine varrebbe due volte
  const perAnno = atlante?.incendi[PROVINCIA];
  const anni = voci[0].anni.map((_, i) => ({ anno: primoAnno + i, ettari: somma((c) => c.anni[i]),
    incendi: perAnno?.[primoAnno + i - atlante.primoAnno] }));
  // righe della mappa di calore: le province per la Sicilia, i comuni più colpiti per una provincia
  const righeCalore = PROVINCIA
    ? [...voci].filter((c) => c.certe).sort((a, b) => b.ettari - a.ettari).slice(0, 12)
      .map((c) => ({ nome: c.nome, href: `#c=${c.codice}`, valori: c.anni }))
    : Object.entries(PROVINCE).map(([sigla, nome]) => ({ nome, href: `#pr=${sigla}`,
      valori: voci[0].anni.map((_, i) => comuni.features.reduce((t, f) => t + (f.properties.provincia === sigla ? f.properties.anni[i] : 0), 0)) }))
      .sort((a, b) => b.valori.reduce((t, v) => t + v, 0) - a.valori.reduce((t, v) => t + v, 0));
  const conc = comuni.concentrazione?.[PROVINCIA];
  approfondimenti.push(
    nodo('h3', `Vincoli potenziali al ${giorno(al)}`), tabella,
    nodo('p', 'Valgono solo se il terreno era bosco o pascolo: vanno confermati con il catasto incendi del Comune.', 'fonti'),
    nodo('h3', 'Quando finiscono i vincoli'),
    nodo('p', 'Ettari che escono dal vincolo in ciascun anno, contando dalla data dell’incendio più recente di ogni particella.', 'fonti'),
    nodo('h4', `Divieto di edificazione (${DURATA.edificazione} anni)`),
    scadenze('edificazione'),
    nodo('h4', `Destinazione d’uso non modificabile (${DURATA.destinazione} anni)`),
    scadenze('destinazione'),
    nodo('p', 'Una particella con più incendi esce dal vincolo alla scadenza dell’ultimo. ' +
      'Valgono solo se il terreno era bosco o pascolo.', 'fonti'),
    nodo('h3', 'Bruciate più volte'),
    nodo('p', `${quota(ripetuti)} degli ettari (${numero(ripetuti)} ha, ${numero(somma((c) => c.ripetute))} particelle) ` +
      'è di particelle toccate dal fuoco in anni diversi, non necessariamente nello stesso punto.'),
    graficoRicorrenza(ricorrenza.map((v) => v.ettari), ha),
    nodo('p', `Anni diversi in cui la particella è stata percorsa dal fuoco: ${numero(ricorrenza[3].particelle)} particelle ` +
      `(${numero(ricorrenza[3].ettari)} ha) sono bruciate in 4 anni o più.`, 'fonti'),
    nodo('h3', PROVINCIA ? 'Anni peggiori nei comuni più colpiti' : 'Anni peggiori per provincia'),
    nodo('p', 'Ettari percorsi in ciascun anno: più scuro, più fuoco. I colori sono confrontabili fra le righe.', 'fonti'),
    mappaCalore(righeCalore, primoAnno, ha),
    nodo('h3', 'Ettari per anno'),
    barre(anni.map((v) => ({ breve: `’${String(v.anno).slice(2)}`, nome: String(v.anno), valore: v.ettari,
      incendi: v.incendi })),
      (n) => `${numero(n)} ha`, ['Anno', 'Ettari']),
    nodo('p', 'Una particella bruciata in più anni conta in ciascuno: la somma degli anni supera il totale. ' +
      'Gli incendi (in tabella) sono i perimetri censiti dal SIF in quell’anno.', 'fonti'),
    ...(conc ? [nodo('h3', 'In quali mesi'), graficoMesi(conc.mesi),
      nodo('p', `Incendi per mese di inizio${conc.senzaData ? `; ${numero(conc.senzaData)} senza data non sono compresi` : ''}.`, 'fonti'),
      nodo('h3', 'Pochi incendi, molti ettari'),
      nodo('p', `Quota degli ettari fatta dagli incendi più estesi, su ${numero(conc.n)} incendi che toccano particelle ` +
        'catastali. Serve a decidere dove mettere le risorse: sui grandi eventi o sulla moltitudine dei piccoli.', 'fonti'),
      graficoConcentrazione(conc), nodo('p', leggiConcentrazione(conc), 'fonti')] : []));
}
// classifica a barre: la riga intera apre il comune; il colore sfuma con la misura
function classifica(lista, misura, scrivi) {
  const elenco = nodo('ol', undefined, 'classifica');
  const massimo = misura(lista[0] ?? {}) || 1;
  for (const [i, c] of lista.entries()) {
    const commissariato = elenco2.has(c.codice);
    const a = Object.assign(nodo('a'), { href: `#c=${c.codice}`,
      title: commissariato ? `${c.nome}: ${ETICHETTA}` : c.nome });
    const barra = nodo('i');
    const pieno = nodo('b');
    const parte = misura(c) / massimo;
    pieno.style.width = `${parte * 100}%`;
    pieno.style.background = `color-mix(in srgb, #8e2410 ${Math.round(parte * 100)}%, #e9b98a)`;
    barra.append(pieno);
    a.append(nodo('em', String(i + 1)), nodo('span', c.nome, commissariato ? 'commissariato' : ''), barra,
      nodo('strong', scrivi(c)));
    const voce = nodo('li');
    voce.append(a);
    elenco.append(voce);
  }
  return elenco;
}
const elenco2 = elenco.insieme;
const primi = classifica(cifre.primi, (c) => c.ettari, (c) => `${numero(c.ettari)} ha`);
// le prime della quota: sotto i 100 ettari di superficie una percentuale alta direbbe poco
const perQuota = voci.filter((c) => c.certe && c.superficie).sort((a, b) => quotaBruciata(b) - quotaBruciata(a)).slice(0, 10);
const percento = (c) => `${numero(quotaBruciata(c))}%`;
$('#riepilogo').replaceChildren(
  nodo('h2', `${ambito}, ${periodo}`), tessere, ...approfondimenti,
  nodo('h3', 'I più percorsi dal fuoco'),
  nodo('p', 'Ettari di particelle percorsi, dal comune più colpito in giù. Il quadratino blu indica i commissariati. ' +
    'Clicca per aprire il comune.'),
  primi,
  nodo('h3', 'Quota di territorio percorsa'),
  nodo('p', 'Ettari percorsi in rapporto alla superficie del comune: mette in evidenza i comuni piccoli ' +
    'che gli ettari assoluti nascondono.'),
  classifica(perQuota, quotaBruciata, percento),
  nodo('p', 'Superficie: territorio coperto dai fogli catastali del comune, comprese strade e acque. ' +
    'Escluse le strade e le acque dagli ettari percorsi; compresi i contatti di bordo.', 'fonti'));
const decreto = nodo('p', 'Commissariati: ', 'fonti');
decreto.append(Object.assign(nodo('a', elenco.fonte_nome), { href: elenco.fonte, target: '_blank', rel: 'noopener' }),
  ` (${numero(elenco.codici.length)} comuni).`);
$('#riepilogo').append(decreto);
$('#aggiornamento').replaceChildren(nodo('span', `Ultimo controllo: ${giorno(stato.perimetri.ultimo_controllo)}. ` +
  `Ultima variazione dei dati: ${giorno(stato.perimetri.ultima_variazione)}.`));
if (Date.now() - Date.parse(stato.perimetri.ultimo_controllo) > 7 * 864e5) {
  $('#aggiornamento').append(nodo('span', ' Attenzione: i dati non vengono controllati da oltre 7 giorni.', 'allarme'));
}
const note = $('#legenda .note'); // avvertenza e fonti restano in ogni vista
// ogni classe di ettari è un filtro, come nella vista del comune: un clic isola la classe, un secondo clic la toglie
let classeScelta = null;
let soloComm = false;
const bottoniClasse = CLASSI.map(([, colore, nome], i) => {
  const quanti = voci.filter((c) => classeDi(c) === i).length;
  const b = Object.assign(nodo('button'), { type: 'button' });
  const tinta = nodo('i');
  tinta.style.background = colore;
  b.setAttribute('aria-pressed', 'false');
  b.dataset.classe = i;
  const conto = nodo('b', numero(quanti));
  conto.title = quanti === 1 ? '1 comune' : `${numero(quanti)} comuni`; // il numero accanto alla classe conta comuni
  b.append(tinta, nodo('span', nome), conto);
  b.disabled = !quanti;
  return b;
});
const tutte = Object.assign(nodo('button', 'Mostra tutto'), { type: 'button', id: 'tutto', hidden: true });
$('#legenda').replaceChildren(nodo('strong', `Ettari percorsi dal fuoco · ${ambito}`), ...bottoniClasse);
// filtro e bordo dei commissariati
const commissariati = ['in', ['get', 'codice'], ['literal', elenco.codici]];
const opacita = PROVINCIA ? ['case', ['==', ['get', 'provincia'], PROVINCIA], 0.75, 0.12] : 0.75;
const soloCommissariati = Object.assign(nodo('button'), { type: 'button' });
soloCommissariati.setAttribute('aria-pressed', 'false');
soloCommissariati.title = 'Comuni a cui la Regione ha nominato un commissario perché il catasto incendi non risultava aggiornato al 2024. Il Comune può aver approvato gli elenchi dopo: verifica con la Regione.';
soloCommissariati.append(nodo('i', undefined, 'bordo-commissariato'), nodo('span', ETICHETTA), nodo('b', numero(cifre.commissariati)));
const interruttori = creaInterruttori({ allaChiusuraTooltip: () => { ultimo = null; sopra(''); fumetto.remove(); } });
$('#legenda').append(soloCommissariati, tutte, interruttori.elemento, note);

// stessa regola dei colori della mappa: 0 = nessuna particella, poi le soglie di CLASSI
const indiceClasse = ['case', ['==', ['get', 'certe'], 0], 0,
  ['step', ['get', 'ettari'], 1, ...CLASSI.slice(2).flatMap(([soglia], k) => [soglia, k + 2])]];
// il pannello a destra non cambia con il filtro: una riga in testa dice che la mappa è filtrata
const notaFiltro = Object.assign(nodo('p', undefined, 'filtro-attivo'), { hidden: true });
notaFiltro.setAttribute('role', 'status');
const togli = Object.assign(nodo('button', 'Togli il filtro'), { type: 'button' });
$('#riepilogo').before(notaFiltro);
function applicaFiltri(adatta = false) {
  bottoniClasse.forEach((b, i) => b.setAttribute('aria-pressed', String(classeScelta === i)));
  soloCommissariati.setAttribute('aria-pressed', String(soloComm));
  tutte.hidden = classeScelta === null && !soloComm;
  const parti = [classeScelta !== null && `comuni «${CLASSI[classeScelta][2]}»`, soloComm && 'solo commissariati'].filter(Boolean);
  notaFiltro.hidden = !parti.length;
  chipFiltro.hidden = !parti.length;
  chipFiltro.textContent = `Filtro: ${parti.join(', ')} ✕`;
  chipFiltro.setAttribute('aria-label', `Filtro attivo: ${parti.join(', ')}. Tocca per toglierlo`);
  if (parti.length) {
    const quanti = voci.filter((c) => (classeScelta === null || classeDi(c) === classeScelta) && (!soloComm || elenco.codici.includes(c.codice))).length;
    notaFiltro.replaceChildren(`Mappa filtrata: ${parti.join(', ')} (${numero(quanti)} comuni). Le cifre qui sotto sono quelle di tutta la ${ambito}. `, togli);
  }
  if (!mappa.getLayer('comuni')) return;
  const condizioni = [classeScelta !== null && ['==', indiceClasse, classeScelta], soloComm && commissariati].filter(Boolean);
  mappa.setPaintProperty('comuni', 'fill-opacity', condizioni.length ? ['case', ['all', ...condizioni], opacita, 0.08] : opacita);
  if (adatta && interruttori.liveZoom() && condizioni.length) {
    // live zoom: la mappa si stringe sui comuni rimasti
    const punti = comuni.features.filter((f) => nellAmbito(f.properties) && (classeScelta === null || classeDi(f.properties) === classeScelta)
      && (!soloComm || elenco.codici.includes(f.properties.codice))).flatMap((f) => [[f.properties.bbox[0], f.properties.bbox[1]], [f.properties.bbox[2], f.properties.bbox[3]]]);
    if (punti.length) mappa.fitBounds(punti.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(punti[0], punti[0])), { padding: MARGINI, maxZoom: 12 });
  }
}
// sul telefono la legenda copre mezza mappa: dopo la scelta si chiude e un'etichetta sulla mappa dice quale filtro è attivo
const sulTelefono = matchMedia('(max-width: 720px)');
const chiudiLegenda = () => { if (sulTelefono.matches && !document.body.classList.contains('senza-legenda')) document.querySelector('button.controllo-legenda')?.click(); };
const chipFiltro = Object.assign(nodo('button'), { type: 'button', id: 'chip-filtro', hidden: true });
document.body.append(chipFiltro);
chipFiltro.addEventListener('click', () => tutte.click());
bottoniClasse.forEach((b, i) => b.addEventListener('click', () => { classeScelta = classeScelta === i ? null : i; applicaFiltri(true); if (classeScelta !== null) chiudiLegenda(); }));
soloCommissariati.addEventListener('click', () => { soloComm = !soloComm; applicaFiltri(true); if (soloComm) chiudiLegenda(); });
tutte.addEventListener('click', () => { classeScelta = null; soloComm = false; applicaFiltri(); });
togli.addEventListener('click', () => tutte.click());

// sul telefono la legenda parte chiusa: una striscia di colori dice comunque come leggere la mappa
const mini = Object.assign(nodo('div'), { id: 'mini-scala' });
mini.setAttribute('aria-hidden', 'true');
CLASSI.slice(1).forEach(([, colore]) => { const t = nodo('i'); t.style.background = colore; mini.append(t); });
mini.append(nodo('span', 'ettari: meno → più'));
document.body.append(mini);

const caselle = comuni.features.filter((f) => nellAmbito(f.properties)).flatMap((f) => [[f.properties.bbox[0], f.properties.bbox[1]], [f.properties.bbox[2], f.properties.bbox[3]]]);
const limiti = caselle.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(caselle[0], caselle[0]));
// limiti di scorrimento: il riquadro visibile nella vista indicata dall'utente (Italia centro-meridionale, Tunisia, Grecia occidentale)
const LIMITI_SCORRIMENTO = [[3.4, 32.4], [23.9, 44.4]];
const mappa = new maplibregl.Map({
  attributionControl: { compact: true }, // crediti dietro il pulsante «i»
  maxPitch: 0, // niente inclinazione
  bearing: 0,
  pitch: 0,
  container: 'mappa',
  hash: 'map', // zoom e centro nel link (map=z/lat/lon), accanto a c, p, d, pr
  bounds: limiti,
  fitBoundsOptions: { padding: MARGINI },
  maxBounds: LIMITI_SCORRIMENTO,
  style: await stile({
      comuni: { type: 'geojson', data: comuni, attribution: '© Agenzia delle Entrate · SIF Regione Siciliana' },
    }, [
      { id: 'comuni', type: 'fill', source: 'comuni', paint: {
        'fill-color': ['case', ['==', ['get', 'certe'], 0], CLASSI[0][1],
          ['step', ['get', 'ettari'], CLASSI[1][1], ...CLASSI.slice(2).flatMap(([s, c]) => [s, c])]],
        'fill-opacity': opacita } },
      { id: 'bordi', type: 'line', source: 'comuni', paint: { 'line-color': '#4a443d', 'line-width': 0.5 } },
      { id: 'commissariati', type: 'line', source: 'comuni', filter: commissariati,
        paint: { 'line-color': '#1456b8', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 8, 2] } }, // sottile da lontano: a 391 comuni un filo da 2 px diventa una trama
      // comune sotto il cursore (tooltip attivo)
      { id: 'sopra-comune', type: 'line', source: 'comuni', filter: ['==', ['get', 'codice'], ''],
        paint: { 'line-color': '#111', 'line-width': 3 } },
  ]),
});
attribuzioneChiusa(mappa);
// mappa sempre col nord in alto e vista dall'alto: niente rotazione né inclinazione
mappa.dragRotate.disable();
mappa.touchZoomRotate.disableRotation();
mappa.touchPitch.disable();
mappa.keyboard.disableRotation();
mappa.addControl(controlloLogo(), 'bottom-right'); // per primo: resta nell'angolo, sopra l'attribuzione
let barra; // la barra nasce dopo lo sfondo, che la avvisa già alla prima applicazione
const orto = sfondo(mappa, (si) => barra?.segna('ortofoto', si));
barra = controlloBarra({ riquadro: limiti, livelli: [livelloOrtofoto(orto)] });
mappa.addControl(barra, 'top-right');
window.mappa = mappa; // per le prove automatiche


const fumetto = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: '260px', offset: 14, className: 'fumetto-lieve' });
const primoAnno = comuni.riassunto?.primoAnno ?? stato.perimetri.ultimo_anno - (voci[0]?.anni?.length ?? 1) + 1;
const geometrie = new Map(comuni.features.map((f) => [f.properties.codice, f.geometry]));
let ultimo = null; // il fumetto si ricostruisce solo cambiando comune
const sopra = (codice) => mappa.getLayer('sopra-comune') && mappa.setFilter('sopra-comune', ['==', ['get', 'codice'], codice]);
mappa.on('mousemove', 'comuni', (e) => {
  if (!interruttori.tooltip()) return;
  const c = e.features[0].properties;
  mappa.getCanvas().style.cursor = 'pointer';
  if (c.codice !== ultimo) {
    ultimo = c.codice;
    sopra(c.codice);
    // MapLibre restituisce vincoli e anni come testo JSON
    const v = { ...c };
    for (const k of ['vincoli', 'anni', 'bbox']) if (typeof v[k] === 'string') v[k] = JSON.parse(v[k]);
    fumetto.setDOMContent(fumettoComune(v, { classe: CLASSI[classeDi(v)], provincia: PROVINCE[v.provincia], primoAnno, geometria: geometrie.get(v.codice),
      commissariato: elenco.insieme.has(v.codice) ? ETICHETTA : null }));
  }
  fumetto.setLngLat(e.lngLat).addTo(mappa);
});
mappa.on('mouseleave', 'comuni', () => { mappa.getCanvas().style.cursor = ''; ultimo = null; sopra(''); fumetto.remove(); });
mappa.on('click', 'comuni', (e) => apriComune(e.features[0].properties.codice));

const messaggio = (testo) => $('#scheda').replaceChildren(nodo('p', testo, 'allarme'));
$('#posizione').addEventListener('click', () => {
  messaggio('Cerco la tua posizione…');
  if (!navigator.geolocation) return messaggio('Non è stato possibile rilevare la posizione. Cerca il comune per nome.');
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    const trovato = await comuneDi([coords.longitude, coords.latitude]);
    if (trovato) return apriComune(trovato.codice, { gps: '1' });
    messaggio('La posizione rilevata non cade in un comune siciliano. Non significa che il terreno non sia stato ' +
      'percorso dal fuoco.');
  }, (errore) => messaggio(errore.code === 1
    ? 'L’accesso alla posizione è negato. Puoi abilitarlo nelle impostazioni del browser o cercare il comune per nome.'
    : 'Non è stato possibile rilevare la posizione. Riprova o cerca il comune per nome.'),
  { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
});
