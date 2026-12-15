// Due interruttori in fondo alla legenda: «Live zoom» (la mappa si adatta a ciò che resta dopo un filtro)
// e «Tooltip in mappa» (le schede brevi sotto il cursore). Entrambi accesi di default, scelta ricordata.
const CHIAVE = 'catasto-terre-bruciate-';
const leggi = (nome) => { try { return localStorage.getItem(CHIAVE + nome) !== '0'; } catch { return true; } };
const scrivi = (nome, si) => { try { localStorage.setItem(CHIAVE + nome, si ? '1' : '0'); } catch { /* memoria bloccata: vale la sessione */ } };

function interruttore(nome, testo, aiuto, stato, cambia) {
  const l = document.createElement('label');
  l.className = `interr interr-${nome}`;
  l.title = aiuto;
  const t = document.createElement('span');
  t.textContent = testo;
  const i = Object.assign(document.createElement('input'), { type: 'checkbox', checked: stato[nome] });
  i.setAttribute('role', 'switch');
  const sw = document.createElement('i');
  sw.className = 'sw';
  sw.setAttribute('aria-hidden', 'true');
  i.addEventListener('change', () => { stato[nome] = i.checked; scrivi(nome, i.checked); cambia?.(i.checked); });
  l.append(t, i, sw);
  return l;
}

/** @returns {{elemento: HTMLElement, liveZoom: () => boolean, tooltip: () => boolean}} */
export function creaInterruttori({ allaChiusuraTooltip } = {}) {
  const stato = { 'live-zoom': leggi('live-zoom'), tooltip: leggi('tooltip') };
  const elemento = document.createElement('div');
  elemento.className = 'interruttori';
  elemento.append(
    interruttore('live-zoom', 'Live zoom', 'A ogni filtro la mappa si adatta a ciò che è rimasto', stato),
    interruttore('tooltip', 'Tooltip in mappa', 'Mostra o nasconde la scheda breve sotto il cursore', stato,
      (si) => { if (!si) allaChiusuraTooltip?.(); }));
  return { elemento, liveZoom: () => stato['live-zoom'], tooltip: () => stato.tooltip };
}
