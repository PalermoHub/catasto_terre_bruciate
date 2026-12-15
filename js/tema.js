// Tema chiaro/scuro: preferenza di sistema, scelta manuale nel browser. Il tema è `data-theme` sulla radice;
// l'avvio (script in index.html) lo imposta prima del disegno, per non far lampeggiare la pagina.
const CHIAVE = 'catasto-terre-bruciate-tema';
const radice = document.documentElement;
const ascolto = new Set();

export const scuro = () => radice.dataset.theme === 'dark';
/** `f(scuro)` viene chiamata a ogni cambio di tema (anche la mappa si adegua). */
export const sulCambio = (f) => ascolto.add(f);

export function alterna() {
  const nuovo = scuro() ? 'light' : 'dark';
  radice.dataset.theme = nuovo;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nuovo === 'dark' ? '#1b1814' : '#7a2e12');
  try { localStorage.setItem(CHIAVE, nuovo); } catch { /* memoria non disponibile */ }
  for (const f of ascolto) f(nuovo === 'dark');
}
