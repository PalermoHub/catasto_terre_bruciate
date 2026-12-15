// Fotogalleria della guida: le immagini sparse nel testo ([data-galleria]) si aprono a tutto schermo e si sfogliano insieme.
const finestra = document.querySelector('#galleria');
const foto = finestra.querySelector('img');
const didascalia = finestra.querySelector('figcaption');
const conta = finestra.querySelector('.g-conta');
const voci = [...document.querySelectorAll('a[data-galleria]')];
let corrente = 0;

function mostra(i) {
  corrente = (i + voci.length) % voci.length;
  const a = voci[corrente];
  foto.src = a.href;
  foto.alt = a.querySelector('img').alt;
  didascalia.textContent = a.dataset.didascalia ?? '';
  conta.textContent = `${corrente + 1} di ${voci.length}`;
}
voci.forEach((a, i) => a.addEventListener('click', (e) => {
  e.preventDefault();
  mostra(i);
  finestra.showModal();
}));
finestra.querySelector('.g-prec').addEventListener('click', () => mostra(corrente - 1));
finestra.querySelector('.g-succ').addEventListener('click', () => mostra(corrente + 1));
finestra.querySelector('.g-chiudi').addEventListener('click', () => finestra.close());
finestra.addEventListener('keydown', (e) => {
  const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (passo) { e.preventDefault(); mostra(corrente + passo); }
});
// clic sullo sfondo scuro, non sull'immagine
finestra.addEventListener('click', (e) => e.target === finestra && finestra.close());
// scorrimento col dito
let x0 = null;
finestra.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
finestra.addEventListener('touchend', (e) => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0;
  x0 = null;
  if (Math.abs(dx) > 50) mostra(corrente + (dx < 0 ? 1 : -1));
}, { passive: true });
