// Superficie di un poligono GeoJSON in ettari (formula dell'eccesso sferico, raggio autalico: errore sotto lo 0,5%).
const R = 6371007.2;
const rad = Math.PI / 180;

function anello(punti) {
  let somma = 0;
  for (let i = 0; i < punti.length - 1; i++) {
    const [x1, y1] = punti[i], [x2, y2] = punti[i + 1];
    somma += (x2 - x1) * rad * (2 + Math.sin(y1 * rad) + Math.sin(y2 * rad));
  }
  return (somma * R * R) / 2;
}

/** Ettari di un Polygon o MultiPolygon (i buchi si sottraggono). */
export function ettariDi(forma) {
  const poligoni = forma.type === 'Polygon' ? [forma.coordinates] : forma.coordinates;
  let mq = 0;
  for (const [esterno, ...buchi] of poligoni) {
    mq += Math.abs(anello(esterno)) - buchi.reduce((t, b) => t + Math.abs(anello(b)), 0);
  }
  return mq / 1e4;
}
