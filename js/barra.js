// Barra di ricerca in basso: il tondo arancione apre la ricerca per foglio e particella.
const filtri = document.querySelector('#filtri');
const riquadro = document.querySelector('#per-particella');
const CHIAVE = 'catasto-ricerca-particella';

function mostra(si) {
  riquadro.hidden = !si;
  filtri.setAttribute('aria-expanded', String(si));
  // scegliere un comune ricarica la pagina: il riquadro resta aperto
  sessionStorage.setItem(CHIAVE, si ? '1' : '');
}
mostra(Boolean(sessionStorage.getItem(CHIAVE)));
filtri.addEventListener('click', () => {
  mostra(riquadro.hidden);
  if (!riquadro.hidden) (document.body.classList.contains('insieme') ? document.querySelector('#luogo')
    : document.querySelector('#foglio')).focus();
});
// il reset riporta alla Sicilia a riquadro chiuso
document.querySelector('#reset').addEventListener('click', () => mostra(false));
