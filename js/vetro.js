// Luce che segue il cursore sui riquadri a vetro: passa al CSS la posizione del mouse (--bx/--by sul riquadro, --mx/--my sul pulsante sotto).
// Solo dove c'è un mouse: sul telefono non serve e non costa nulla.
function luce(riquadro, selettore) {
  if (!riquadro || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  riquadro.addEventListener('pointermove', (ev) => {
    const r = riquadro.getBoundingClientRect();
    riquadro.style.setProperty('--bx', `${ev.clientX - r.left}px`);
    riquadro.style.setProperty('--by', `${ev.clientY - r.top}px`);
    const bt = selettore && ev.target.closest?.(selettore);
    if (!bt || !riquadro.contains(bt)) return;
    const q = bt.getBoundingClientRect();
    bt.style.setProperty('--mx', `${ev.clientX - q.left}px`);
    bt.style.setProperty('--my', `${ev.clientY - q.top}px`);
  }, { passive: true });
}
luce(document.querySelector('#legenda'), 'button');
luce(document.querySelector('#apri'));
luce(document.querySelector('#info'));
