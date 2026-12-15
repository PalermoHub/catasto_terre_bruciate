// Geometria minima per la geolocalizzazione (coordinate [lon, lat]).
const METRI_GRADO = 111320;

const anelli = (g) => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());

/** true se il punto è dentro il Polygon o MultiPolygon. */
export function dentro(geometria, [x, y]) {
  let interno = false;
  for (const anello of anelli(geometria)) {
    for (let i = 0, j = anello.length - 1; i < anello.length; j = i++) {
      const [xi, yi] = anello[i];
      const [xj, yj] = anello[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) interno = !interno;
    }
  }
  return interno;
}

/** Distanza in metri dal bordo più vicino (approssimazione piana, valida su scala comunale). */
export function distanzaBordo(geometria, [x, y]) {
  const kx = METRI_GRADO * Math.cos((y * Math.PI) / 180);
  let minima = Infinity;
  for (const anello of anelli(geometria)) {
    for (let i = 1; i < anello.length; i++) {
      const ax = (anello[i - 1][0] - x) * kx;
      const ay = (anello[i - 1][1] - y) * METRI_GRADO;
      const dx = (anello[i][0] - x) * kx - ax;
      const dy = (anello[i][1] - y) * METRI_GRADO - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      minima = Math.min(minima, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return minima;
}

/** Metri coperti da un pixel a quella latitudine e zoom (tile da 512 px). */
export const metriPerPixel = (lat, zoom) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
