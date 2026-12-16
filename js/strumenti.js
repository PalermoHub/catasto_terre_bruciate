import { incorniciata, linkCondivisione } from './link.js';
import { alterna, scuro, sulCambio } from './tema.js';

// Strumenti della mappa: la barra a vetro (navigazione, livelli, strumenti), il logo e i crediti.

// letto subito: MapLibre scrive map=… nell'indirizzo appena la mappa nasce
const VISTA_NEL_LINK = /(^|[#&])map=/.test(location.hash);
export const MARGINI = { top: 20, right: 60, bottom: 90, left: 20 }; // liberi da barra di ricerca (sotto) e strumenti (a destra)
const TELEFONO = '(max-width: 720px)';
const CHIAVE_BARRA = 'catasto-terre-bruciate-barra';

const ICONE = {
  home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
  gps: '<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
  piu: '<path d="M12 5v14M5 12h14"/>',
  meno: '<path d="M5 12h14"/>',
  bussola: '<g class="ago"><path d="M12 2.5l6.5 18-6.5-4.5-6.5 4.5z" fill="currentColor"/></g>',
  livelli: '<path d="M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5"/>',
  ortofoto: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  legenda: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  condividi: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6"/>',
  schermo: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  guida: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  freccia: '<path d="M15 6l-6 6 6 6"/>',
  luna: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  sole: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/>',
};

const avvisa = (testo) => {
  let t = document.querySelector('#avviso-link');
  if (!t) { t = Object.assign(document.createElement('div'), { id: 'avviso-link' }); t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = testo;
  t.classList.add('on');
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.classList.remove('on'), 2500);
};
async function condividiVista() {
  const url = linkCondivisione();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); avvisa('Link copiato'); } catch {
    // in iframe la barra del browser non ha lo stato della mappa: il link va mostrato
    if (incorniciata()) prompt('Copia il link', url); else avvisa('Copia l’indirizzo dalla barra del browser');
  }
}

/**
 * Barra degli strumenti a vetro: una colonna di icone che si espande con le etichette.
 * Sezioni: navigazione e zoom · livelli (interruttori annidati) · strumenti. Lo stato aperto/chiuso resta nel browser.
 * @param {object} o
 * @param {Array} o.riquadro  [[ovest, sud], [est, nord]] della «vista iniziale»
 * @param {object} [o.opzioniVista]  opzioni di fitBounds per la vista iniziale
 * @param {Array<{id,icona,testo,acceso,alterna}>} [o.livelli]  livelli in più oltre alla legenda
 */
export function controlloBarra({ riquadro, opzioniVista = { padding: MARGINI }, livelli = [] }) {
  let mappa;
  let inHome = !VISTA_NEL_LINK; // un link con map=z/lat/lon sceglie la vista da solo
  const vai = (animata) => {
    inHome = true;
    mappa.fitBounds(riquadro, { ...opzioniVista, animate: animata, duration: 600 }, { automatico: true });
  };

  const el = document.createElement('div');
  el.className = 'maplibregl-ctrl barra-mappa';
  el.id = 'barra-mappa';
  el.setAttribute('role', 'toolbar');
  el.setAttribute('aria-orientation', 'vertical');
  el.setAttribute('aria-label', 'Strumenti della mappa');
  // Riflesso di vetro: la posizione del cursore (sulla barra e dentro la voce) arriva al CSS come --bx/--by e --mx/--my.
  el.addEventListener('pointermove', (ev) => {
    const rb = el.getBoundingClientRect();
    el.style.setProperty('--bx', `${ev.clientX - rb.left}px`);
    el.style.setProperty('--by', `${ev.clientY - rb.top}px`);
    const bt = ev.target.closest?.('button');
    if (!bt || !el.contains(bt)) return;
    const r = bt.getBoundingClientRect();
    bt.style.setProperty('--mx', `${ev.clientX - r.left}px`);
    bt.style.setProperty('--my', `${ev.clientY - r.top}px`);
  });

  const b = {};
  // Una voce: icona + etichetta (visibile a barra estesa; a barra chiusa è il suggerimento al passaggio del mouse).
  const voce = (k, testo, azione, { id, classe = '', icona = ICONE[k], premuto } = {}) => {
    const bt = Object.assign(document.createElement('button'), { type: 'button', className: `bm-voce ${classe}` });
    bt.dataset.tip = testo;
    bt.setAttribute('aria-label', testo);
    if (id) bt.id = id;
    if (premuto !== undefined) bt.setAttribute('aria-pressed', String(premuto));
    bt.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icona}</svg><span class="bm-et">${testo}</span>`;
    bt.addEventListener('click', azione);
    b[k] = bt;
    return bt;
  };
  const sezione = (nome, voci, classe = '') => {
    const g = Object.assign(document.createElement('div'), { className: `bm-sez ${classe}` });
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', nome);
    const t = Object.assign(document.createElement('p'), { className: 'bm-sez-t', textContent: nome });
    t.setAttribute('aria-hidden', 'true');
    g.append(t, ...voci);
    return g;
  };

  // Testata: logo (al centro a barra chiusa) e titolo; il pulsante apre e chiude la barra.
  const testa = Object.assign(document.createElement('div'), { className: 'bm-testa' });
  testa.innerHTML = '<span class="bm-logo" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2c.8 3.6 5 5.6 5 10.6A5 5 0 0 1 7 13c0-2.2 1-3.6 2.2-4.6.1 1.6.9 2.6 1.9 2.8C11.2 8 10.3 5.2 12 2z" fill="currentColor" stroke="none"/></svg></span>'
    + '<span class="bm-et bm-tit"><strong>Soprassuoli percorsi dal fuoco</strong></span>';
  const esp = Object.assign(document.createElement('button'), { type: 'button', className: 'bm-lato' });
  esp.setAttribute('aria-controls', 'barra-mappa');
  esp.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONE.freccia}</svg>`;
  const estendi = (on) => {
    el.classList.toggle('esteso', on);
    esp.setAttribute('aria-expanded', String(on));
    esp.setAttribute('aria-label', on ? 'Comprimi la barra degli strumenti' : 'Espandi la barra degli strumenti');
    esp.dataset.tip = on ? 'Comprimi' : 'Espandi';
    try { localStorage.setItem(CHIAVE_BARRA, on ? '1' : '0'); } catch { /* memoria non disponibile */ }
  };
  let aperta = false;
  try { aperta = localStorage.getItem(CHIAVE_BARRA) === '1'; } catch { /* nessuna preferenza */ }
  esp.addEventListener('click', () => estendi(!el.classList.contains('esteso')));
  estendi(aperta);
  testa.append(esp);

  const sulTelefono = () => matchMedia(TELEFONO).matches;
  const nav = sezione('Navigazione', [
    voce('bussola', 'Nord in alto', () => mappa.easeTo({ bearing: 0, pitch: 0 }), { classe: 'bm-bussola' }),
    voce('home', 'Vista iniziale', () => vai(true)),
    voce('gps', 'Controlla dove mi trovo', () => document.querySelector('#posizione').click()),
    voce('piu', 'Ingrandisci', () => mappa.zoomIn(), { classe: 'bm-zoom' }),
    voce('meno', 'Riduci', () => mappa.zoomOut(), { classe: 'bm-zoom' }),
  ], 'bm-nav');

  // Livelli annidati: «Livelli» è la voce madre (freccia + numero dei livelli accesi), i livelli sono figli con interruttore.
  const figlio = (k, testo, azione, opzioni) => {
    const bt = voce(k, testo, azione, { ...opzioni, classe: `bm-figlio ${opzioni.classe ?? ''}` });
    bt.append(Object.assign(document.createElement('i'), { className: 'pt' }));
    return bt;
  };
  const figli = Object.assign(document.createElement('div'), { className: 'bm-figli', id: 'bm-figli', hidden: true });
  for (const l of livelli) {
    figli.append(figlio(l.id, l.testo, () => { l.alterna(); }, { id: `b-${l.id}`, icona: l.icona, premuto: l.acceso() }));
  }
  const legendaVisibile = () => !document.body.classList.contains('senza-legenda');
  const impostaLegenda = (si) => {
    document.body.classList.toggle('senza-legenda', !si);
    b.legenda.setAttribute('aria-pressed', String(si));
  };
  figli.append(figlio('legenda', 'Legenda', () => impostaLegenda(!legendaVisibile()), { id: 'b-legenda', classe: 'controllo-legenda', premuto: false }));
  impostaLegenda(!sulTelefono()); // sul telefono la legenda coprirebbe quasi tutta la mappa: parte chiusa

  const madre = voce('livelli', 'Livelli', () => {
    if (!sulTelefono() && !el.classList.contains('esteso')) { estendi(true); figli.hidden = false; } // a barra chiusa: apre la barra e i livelli
    else figli.hidden = !figli.hidden;
    madre.setAttribute('aria-expanded', String(!figli.hidden));
  }, { id: 'bliv', classe: 'bm-madre' });
  madre.setAttribute('aria-expanded', 'false');
  madre.setAttribute('aria-controls', 'bm-figli');
  madre.insertAdjacentHTML('beforeend', '<em class="bm-n" aria-hidden="true"></em><svg class="bm-fr" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>');
  const contaAttivi = () => {
    const n = figli.querySelectorAll('[aria-pressed=true]').length;
    madre.querySelector('.bm-n').textContent = n || '';
    madre.classList.toggle('conattivi', n > 0);
  };
  new MutationObserver(contaAttivi).observe(figli, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  contaAttivi();
  const livelliSez = sezione('Livelli', [madre, figli], 'bm-liv');

  const strumenti = sezione('Strumenti', [
    voce('condividi', 'Condividi la vista', condividiVista),
    voce('schermo', 'Schermo intero', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()), { classe: 'bm-schermo' }),
    voce('tema', 'Tema scuro', alterna, { id: 'b-tema', icona: ICONE.luna, premuto: scuro() }),
    voce('guida', 'Info', () => document.querySelector('[data-info="p-guida"]').click(), { classe: 'bm-info' }), // prima la guida pratica, il metodo è nella scheda accanto
  ], 'bm-str');
  const segnaTema = (sc) => {   // icona e testo seguono il tema
    b.tema.querySelector('svg').innerHTML = sc ? ICONE.sole : ICONE.luna;
    b.tema.querySelector('.bm-et').textContent = b.tema.dataset.tip = sc ? 'Tema chiaro' : 'Tema scuro';
    b.tema.setAttribute('aria-label', b.tema.dataset.tip);
    b.tema.setAttribute('aria-pressed', String(sc));
  };
  sulCambio(segnaTema);
  segnaTema(scuro());
  el.append(testa, nav, livelliSez, strumenti);

  return {
    /** Collega i livelli alla mappa; chiamato da MapLibre. */
    onAdd(m) {
      mappa = m;
      // un link vecchio con map=… su tutto il mondo o lontano dalla Sicilia non vale: si parte dal riquadro
      const fuori = !maplibregl.LngLatBounds.convert(riquadro).contains(mappa.getCenter()) || mappa.getZoom() < 4;
      if (!inHome && fuori) queueMicrotask(() => vai(false));
      // un movimento dell'utente (trascinamento, rotella, zoom) toglie il centramento automatico
      mappa.on('movestart', (e) => { if (e.originalEvent) inHome = false; });
      // il pannello cambia la dimensione del contenitore: se si è ancora a casa, si ricentra senza animazione
      // se il contenitore non aveva ancora la sua misura alla creazione, la prima vista può essere sbagliata: si ripete a mappa pronta
      mappa.once('load', () => { if (inHome) vai(false); });
      mappa.on('resize', () => { if (inHome) mappa.fitBounds(riquadro, { ...opzioniVista, animate: false }, { automatico: true }); });
      // bussola: compare solo con la mappa ruotata o inclinata, e l'ago segue
      const ago = b.bussola.querySelector('.ago');
      const bussola = () => {
        nav.classList.toggle('ruotata', Math.abs(mappa.getBearing()) > 1 || mappa.getPitch() > 1);
        ago.style.transformOrigin = '12px 12px';
        ago.style.transform = `rotate(${-mappa.getBearing()}deg)`;
      };
      mappa.on('rotate', bussola);
      mappa.on('pitch', bussola);
      bussola();
      // la barra finisce dove comincia il gruppo in basso a destra: logo, scala e crediti restano liberi
      const contenitore = mappa.getContainer();
      const alto = contenitore.querySelector('.maplibregl-ctrl-top-right');
      const basso = contenitore.querySelector('.maplibregl-ctrl-bottom-right');
      const limite = () => { alto.style.bottom = `${contenitore.clientHeight - basso.offsetTop}px`; };
      const osserva = new ResizeObserver(limite);
      for (const e of [contenitore, basso]) osserva.observe(e);
      return el;
    },
    onRemove: () => el.remove(),
    /** Aggiorna lo stato di un livello acceso da altrove. */
    segna: (id, si) => b[id]?.setAttribute('aria-pressed', String(si)),
  };
}

/** Logo di OpenDataSicilia in basso a destra: sta nell'angolo della mappa, quindi segue il pannello quando si apre, si chiude o si ridimensiona. */
export function controlloLogo() {
  const titolo = 'OpenDataSicilia';
  const a = Object.assign(document.createElement('a'), {
    href: 'https://opendatasicilia.it/', target: '_blank', rel: 'noopener', title: titolo, className: 'maplibregl-ctrl controllo-logo',
  });
  a.setAttribute('aria-label', titolo);
  a.append(Object.assign(document.createElement('img'), { src: 'img/opendatasicilia.png', alt: '', width: 40, height: 46 }));
  return { onAdd: () => a, onRemove: () => a.remove() };
}

/** I crediti restano visibili solo come pulsante «i»: MapLibre in modalità compatta li apre all'avvio, qui si richiudono. */
export function attribuzioneChiusa(mappa) {
  mappa.once('load', () => {
    const crediti = mappa.getContainer().querySelector('.maplibregl-ctrl-attrib');
    crediti?.removeAttribute('open');
    crediti?.classList.remove('maplibregl-compact-show');
  });
}
