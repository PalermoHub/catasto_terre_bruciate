// Finestra informativa a schede (metodo, legge, guida).
const finestra = document.querySelector('#info');
const linguette = [...finestra.querySelectorAll('[role="tab"]')];

function scegli(linguetta, fuoco = false) {
  for (const l of linguette) {
    const attiva = l === linguetta;
    l.setAttribute('aria-selected', String(attiva));
    l.tabIndex = attiva ? 0 : -1;
    document.getElementById(l.getAttribute('aria-controls')).hidden = !attiva;
  }
  finestra.querySelector('.corpo').scrollTop = 0;
  finestra.querySelector('.in-cima').hidden = true;
  if (fuoco) linguetta.focus();
}

for (const bottone of document.querySelectorAll('[data-info]')) {
  bottone.addEventListener('click', () => {
    scegli(linguette.find((l) => l.getAttribute('aria-controls') === bottone.dataset.info));
    // sul telefono è un foglio senza sfondo bloccante: i tasti della barra restano usabili
    if (matchMedia('(max-width: 720px)').matches) finestra.show(); else finestra.showModal();
    finestra.querySelector('[aria-selected="true"]').focus();
  });
}
linguette.forEach((l, i) => {
  l.addEventListener('click', () => scegli(l));
  l.addEventListener('keydown', (e) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (passo) scegli(linguette[(i + passo + linguette.length) % linguette.length], true);
  });
});
finestra.querySelector('.chiudi').addEventListener('click', () => finestra.close());
// clic sullo sfondo: il bersaglio è la finestra stessa, non il suo contenuto
finestra.addEventListener('click', (e) => e.target === finestra && finestra.close());

// «Torna in cima»: compare dopo un po' di scorrimento del testo
const corpo = finestra.querySelector('.corpo');
const inCima = finestra.querySelector('.in-cima');
corpo.addEventListener('scroll', () => { inCima.hidden = corpo.scrollTop < 300; }, { passive: true });
inCima.addEventListener('click', () => {
  corpo.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  finestra.querySelector('[aria-selected="true"]').focus();
});
