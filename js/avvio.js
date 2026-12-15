// Con un comune nel link si apre la sua mappa, altrimenti la vista d'insieme della Sicilia.
const parametri = new URLSearchParams(location.hash.slice(1));
const codice = parametri.get('c') ?? parametri.get('p')?.slice(0, 4) ?? '';
// cambiare comune = cambiare link: la pagina riparte pulita (replaceState non genera questo evento)
addEventListener('hashchange', () => location.reload());
// azzera: torna alla vista d'insieme della Sicilia, senza comune, particella, data, filtro e ricerche
const azzera = document.querySelector('#reset');
// il campo non deve perdere il fuoco: chiudendo i suggerimenti il pulsante si sposterebbe e il clic andrebbe perso
azzera.addEventListener('pointerdown', (e) => e.preventDefault());
azzera.addEventListener('click', () => {
  history.replaceState(null, '', location.pathname);
  // alcuni browser ripropongono i valori dei campi dopo il ricaricamento
  for (const campo of document.querySelectorAll('#contenuto input, #cerca-mappa input')) campo.value = '';
  location.reload();
});
// stato di caricamento: la barra sulla mappa sparisce quando la mappa ha finito di disegnare (o dopo 20 s, comunque)
const pronto = () => {
  document.body.classList.remove('carica');
  document.querySelector('#avanzamento')?.remove();
  // nella vista del comune la scheda parte vuota: torna l'invito di sempre
  const attesa = document.querySelector('#scheda .attesa');
  if (attesa) {
    attesa.className = 'invito'; // una volta sola: pronto() può arrivare più volte (errore e fine mappa)
    attesa.textContent = 'Cerca una particella o toccala sulla mappa.';
    const cerca = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cerca per foglio e particella' });
    cerca.addEventListener('click', () => document.querySelector('#filtri').click());
    attesa.after(cerca);
  }
};
const limite = setTimeout(pronto, 20000);
addEventListener('caricamento-finito', () => { clearTimeout(limite); pronto(); }); // anche con un errore (app.js)
try {
  await import(/^[A-Z]\d{3}$/.test(codice) ? './app.js' : './panoramica.js');
  if (window.mappa) window.mappa.once('idle', () => { clearTimeout(limite); pronto(); }); else pronto();
} catch (errore) {
  pronto(); // il modulo mostra già il suo messaggio d'errore nel pannello
  throw errore;
}
