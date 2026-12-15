// Casella con elenco di suggerimenti (schema ARIA «combobox»): frecce, Invio, Esc, tocco.

/**
 * `voci(testo)` restituisce [{ testo, nota?, gruppo?, scegli() }]; `vuoto(testo)` il messaggio se non ce ne sono
 * (stringa vuota = nessun elenco).
 */
export function suggeritore(campo, voci, vuoto = () => '') {
  const elenco = document.createElement('ul');
  elenco.id = `${campo.id}-elenco`;
  elenco.className = 'suggerimenti';
  elenco.setAttribute('role', 'listbox');
  elenco.hidden = true;
  (campo.closest('form') ?? campo.parentElement).after(elenco);
  Object.entries({ role: 'combobox', autocomplete: 'off', 'aria-autocomplete': 'list',
    'aria-controls': elenco.id, 'aria-expanded': 'false' }).forEach(([k, v]) => campo.setAttribute(k, v));
  let correnti = [], attiva = -1;

  const chiudi = () => {
    elenco.hidden = true;
    attiva = -1;
    campo.setAttribute('aria-expanded', 'false');
    campo.removeAttribute('aria-activedescendant');
  };
  const scegli = (voce) => { campo.value = voce.valore ?? voce.testo; chiudi(); voce.scegli?.(); };
  const marca = (indice) => {
    attiva = indice;
    elenco.querySelectorAll('[role="option"]').forEach((li, i) => li.setAttribute('aria-selected', String(i === attiva)));
    const li = elenco.querySelector('[aria-selected="true"]');
    if (!li) return;
    campo.setAttribute('aria-activedescendant', li.id);
    li.scrollIntoView({ block: 'nearest' });
  };

  function mostra() {
    correnti = voci(campo.value);
    const righe = [];
    let gruppo;
    correnti.forEach((voce, i) => {
      if (voce.gruppo && voce.gruppo !== gruppo) {
        gruppo = voce.gruppo;
        const titolo = document.createElement('li');
        titolo.className = 'gruppo';
        titolo.setAttribute('role', 'presentation');
        titolo.textContent = gruppo;
        righe.push(titolo);
      }
      const li = document.createElement('li');
      li.id = `${elenco.id}-${i}`;
      li.setAttribute('role', 'option');
      li.textContent = voce.testo;
      if (voce.nota) li.append(Object.assign(document.createElement('small'), { textContent: voce.nota }));
      li.addEventListener('pointerdown', (e) => e.preventDefault()); // il campo non deve perdere il fuoco
      li.addEventListener('click', () => scegli(voce));
      righe.push(li);
    });
    const avviso = correnti.length ? '' : vuoto(campo.value);
    if (avviso) righe.push(Object.assign(document.createElement('li'), { className: 'gruppo', textContent: avviso }));
    elenco.replaceChildren(...righe);
    if (!righe.length) return chiudi();
    elenco.hidden = false;
    elenco.scrollTop = 0;
    campo.setAttribute('aria-expanded', 'true');
    marca(-1);
  }

  campo.addEventListener('input', mostra);
  campo.addEventListener('focus', mostra);
  campo.addEventListener('blur', chiudi);
  campo.addEventListener('keydown', (e) => {
    // senza preventDefault un campo «search» si svuota e l'elenco si riapre
    if (e.key === 'Escape') { e.preventDefault(); return chiudi(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (elenco.hidden) return mostra();
      if (correnti.length) marca((attiva + (e.key === 'ArrowDown' ? 1 : attiva < 0 ? 0 : -1) + correnti.length) % correnti.length);
    } else if (e.key === 'Enter' && !elenco.hidden && attiva >= 0) {
      e.preventDefault();
      scegli(correnti[attiva]);
    }
  });
  return { chiudi };
}
