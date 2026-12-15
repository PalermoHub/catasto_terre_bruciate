// Larghezza del pannello: si trascina il bordo sinistro, fra 350 e 550 px; la scelta resta nel browser.
const [MINIMA, PREDEFINITA, MASSIMA] = [350, 450, 550];
const CHIAVE = 'catasto-larghezza-pannello';
const maniglia = document.querySelector('#maniglia');
const pannello = document.querySelector('#pannello');

function imposta(px) {
  const larghezza = Math.round(Math.min(MASSIMA, Math.max(MINIMA, px)));
  document.documentElement.style.setProperty('--larghezza', `${larghezza}px`);
  maniglia.setAttribute('aria-valuenow', String(larghezza));
  return larghezza;
}
const ricorda = (px) => localStorage.setItem(CHIAVE, String(imposta(px)));

imposta(Number(localStorage.getItem(CHIAVE)) || PREDEFINITA);
maniglia.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  maniglia.setPointerCapture(e.pointerId);
});
maniglia.addEventListener('pointermove', (e) => {
  if (maniglia.hasPointerCapture(e.pointerId)) ricorda(document.documentElement.clientWidth - e.clientX);
});
maniglia.addEventListener('dblclick', () => ricorda(PREDEFINITA));
maniglia.addEventListener('keydown', (e) => {
  const passo = { ArrowLeft: 10, ArrowRight: -10 }[e.key];
  if (!passo) return;
  e.preventDefault();
  ricorda(pannello.offsetWidth + passo);
});

// linguetta sul bordo della mappa: chiude e riapre il pannello (la mappa si ridimensiona da sola)
const linguetta = document.querySelector('#apri');
linguetta.addEventListener('click', () => {
  const chiuso = pannello.classList.toggle('chiuso');
  maniglia.hidden = chiuso;
  linguetta.setAttribute('aria-expanded', String(!chiuso));
  linguetta.title = chiuso ? 'Apri il pannello' : 'Chiudi il pannello';
  linguetta.setAttribute('aria-label', linguetta.title);
});
