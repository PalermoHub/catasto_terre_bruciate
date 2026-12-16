// L'app è pubblicata dentro un iframe di PalermoHub: l'indirizzo da condividere è quello della pagina che la ospita,
// che passa l'hash (comune, provincia, particella, data, vista) all'iframe.
export const PAGINA = 'https://palermohub.opendatasicilia.it/terre_percorse_fuoco.html';
export const incorniciata = () => window.self !== window.top;
export const linkCondivisione = (href = location.href, dentro = incorniciata()) =>
  dentro ? PAGINA + new URL(href).hash : href;
