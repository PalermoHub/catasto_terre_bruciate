// Numeri di foglio: etichette HTML (il testo MapLibre chiederebbe font da un server esterno).
import { nomeFoglio } from './regole.js';

const ZOOM_MINIMO = 13;

export function etichetteFogli(mappa, { features }) {
  const messe = new Map();
  const aggiorna = () => {
    const vista = mappa.getZoom() >= ZOOM_MINIMO ? mappa.getBounds() : null;
    features.forEach(({ properties: { foglio, lon, lat } }, i) => {
      const serve = vista?.contains([lon, lat]);
      if (serve && !messe.has(i)) {
        const e = Object.assign(document.createElement('div'), { className: 'numero-foglio',
          textContent: nomeFoglio(foglio).replace(' allegato ', ' all. ').replace(' sviluppo ', ' sv. '),
          title: `Foglio ${nomeFoglio(foglio)}` });
        messe.set(i, new maplibregl.Marker({ element: e }).setLngLat([lon, lat]).addTo(mappa));
      } else if (!serve && messe.has(i)) {
        messe.get(i).remove();
        messe.delete(i);
      }
    });
  };
  mappa.on('moveend', aggiorna);
  aggiorna();
}
