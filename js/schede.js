// Barra a schede per telefono (CSS: visibile sotto i 720 px). Ogni tasto apre e chiude il suo foglio;
// la logica resta nei controlli che esistono già, qui si inoltrano i clic.
const barra = document.querySelector('#schede-app');
const pannello = document.querySelector('#pannello');
const linguetta = document.querySelector('#apri');
const cerca = document.querySelector('#filtri');
const info = document.querySelector('#info');
const ricerca = document.querySelector('#cerca-mappa');
const zona = document.querySelector('#zona-mappa');
const vistaCerca = document.querySelector('#vista-cerca');
const telefono = matchMedia('(max-width: 720px)');
const bottone = (az) => barra.querySelector(`[data-az="${az}"]`);
const pannelloAperto = () => !pannello.classList.contains('chiuso');
const inCerca = () => document.body.classList.contains('vista-cerca');
const chiudiPannello = () => { if (pannelloAperto()) linguetta.click(); };
const apriPannello = () => { if (!pannelloAperto()) linguetta.click(); };

// Sul telefono la ricerca sta nel foglio, non sulla mappa; sul computer torna al suo posto.
const posiziona = () => {
  (telefono.matches ? vistaCerca : zona).append(ricerca);
  if (!telefono.matches) document.body.classList.remove('vista-cerca');
};
telefono.addEventListener('change', posiziona);
posiziona();

const mostraVista = (cercare) => document.body.classList.toggle('vista-cerca', cercare);

const azioni = {
  mappa: () => { info.open && info.close(); chiudiPannello(); },
  scheda: () => {
    info.open && info.close();
    if (pannelloAperto() && !inCerca()) return chiudiPannello();
    mostraVista(false); apriPannello();
  },
  cerca: () => {
    info.open && info.close();
    if (pannelloAperto() && inCerca()) return chiudiPannello();
    mostraVista(true); apriPannello();
    // nella vista d'insieme si cerca il comune; in quella del comune, la particella
    if (document.body.classList.contains('insieme')) document.querySelector('#luogo').focus();
    else {
      if (cerca.getAttribute('aria-expanded') !== 'true') cerca.click();
      document.querySelector('#foglio').focus();
    }
  },
  legenda: () => document.querySelector('#b-legenda').click(),
  info: () => { if (info.open) info.close(); else document.querySelector('[data-info="p-guida"]').click(); },
};
barra.addEventListener('click', (e) => azioni[e.target.closest('button[data-az]')?.dataset.az]?.());

// il trattino in alto chiude anche con un gesto verso il basso
let partenza = null, nonClic = false;
linguetta.addEventListener('pointerdown', (e) => { partenza = e.clientY; linguetta.setPointerCapture(e.pointerId); });
linguetta.addEventListener('pointerup', (e) => {
  if (partenza !== null && e.clientY - partenza > 40) { nonClic = true; chiudiPannello(); setTimeout(() => { nonClic = false; }, 0); }
  partenza = null;
});
linguetta.addEventListener('click', (e) => { if (nonClic) e.stopImmediatePropagation(); }, true);

function aggiorna() {
  const aperto = pannelloAperto() && telefono.matches;
  const vistaInfo = info.open;
  bottone('mappa').toggleAttribute('aria-current', !aperto && !vistaInfo);
  bottone('scheda').toggleAttribute('aria-current', aperto && !inCerca() && !vistaInfo);
  bottone('cerca').toggleAttribute('aria-current', aperto && inCerca() && !vistaInfo);
  bottone('legenda').setAttribute('aria-pressed', String(!document.body.classList.contains('senza-legenda')));
  bottone('info').toggleAttribute('aria-current', vistaInfo);
}
for (const [el, attributi] of [[pannello, ['class']], [document.body, ['class']], [info, ['open']]]) {
  new MutationObserver(aggiorna).observe(el, { attributes: true, attributeFilter: attributi });
}
telefono.addEventListener('change', aggiorna);
aggiorna();
