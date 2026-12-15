"""Fase 3: elabora tutti i comuni siciliani, rigenerando solo quelli cambiati.

Uso: python3 scripts/elabora_sicilia.py [--forza] [--processi N] [codice ...]
Un comune si rigenera se cambiano il suo catasto, gli incendi che toccano il suo
riquadro o il codice di elaborazione. Se fallisce resta la versione precedente.
Esce con 2 se qualche comune è fallito ma tutti hanno dati, con 1 se ne mancano.
"""
import argparse, concurrent.futures, gzip, hashlib, json, pathlib, sys, time

import duckdb

from elabora_comune import LAVORO, PERIMETRI, RADICE, elabora, estrai_comuni, prepara_perimetri

DATI = RADICE / "data"
MANIFESTO = DATI / "comuni.json"
PANORAMICA = DATI / "comuni.geojson"


def impronte_incendi():
    """Per ogni incendio: (riquadro in EPSG:7792, hash di attributi e geometria)."""
    stato = json.loads((DATI / "stato.json").read_text())["perimetri"]
    with gzip.open(RADICE / stato["file"], "rt", encoding="utf-8") as f:
        elementi = json.load(f)["features"]
    voci = []
    for e in elementi:
        x, y = [], []
        pila = [e["geometry"]["coordinates"]] if e["geometry"] else []
        while pila:
            c = pila.pop()
            if c and isinstance(c[0], (int, float)):
                x.append(c[0])
                y.append(c[1])
            else:
                pila += c
        if x:
            testo = json.dumps([e["properties"], e["geometry"]], sort_keys=True)
            voci.append(((min(x), min(y), max(x), max(y)), hashlib.sha256(testo.encode()).hexdigest()))
    return voci


def impronta(crc, riquadro, incendi, codice_sorgente):
    xmin, ymin, xmax, ymax = riquadro
    vicini = sorted(h for (a, b, c, d), h in incendi if a <= xmax and c >= xmin and b <= ymax and d >= ymin)
    return hashlib.sha256(json.dumps([crc, codice_sorgente, vicini]).encode()).hexdigest()


def riquadro_7792(db, bbox):
    """Il riquadro del comune (gradi) nel sistema dei perimetri (metri)."""
    return db.execute(
        "SELECT ST_XMin(g), ST_YMin(g), ST_XMax(g), ST_YMax(g) FROM (SELECT ST_Transform("
        "ST_MakeEnvelope(?, ?, ?, ?), 'EPSG:4326', 'EPSG:7792', always_xy := true) AS g)", bbox).fetchone()


def uno(codice, nome):
    inizio = time.monotonic()
    riepilogo = elabora(codice, nome)
    return riepilogo, time.monotonic() - inizio


def scrivi_panoramica(db, manifesto, comuni):
    """Confini semplificati di tutti i comuni, per la mappa d'insieme, la ricerca e la posizione."""
    elementi = []
    for codice, voce in sorted(manifesto.items()):
        confine = DATI / "comuni" / codice / "confine.geojson"
        forma, = db.execute(
            "SELECT ST_AsGeoJSON(ST_ReducePrecision(ST_SimplifyPreserveTopology(ST_GeomFromGeoJSON(?), 0.0005), "
            "0.00001))", [confine.read_text()]).fetchone()
        elementi.append({"type": "Feature", "geometry": json.loads(forma), "properties": {
            k: voce[k] for k in ("codice", "nome", "bbox", "bruciate", "certe", "ettari", "incendi")}
            | {"provincia": comuni[codice]["provincia"]}})
    PANORAMICA.write_text(json.dumps({"type": "FeatureCollection", "features": elementi}, separators=(",", ":")))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("codici", nargs="*")
    p.add_argument("--forza", action="store_true")
    p.add_argument("--processi", type=int, default=4)
    a = p.parse_args()

    db = duckdb.connect()
    db.execute("INSTALL spatial; LOAD spatial")
    comuni = estrai_comuni()
    prepara_perimetri()
    incendi = impronte_incendi()
    sorgente = hashlib.sha256((pathlib.Path(__file__).parent / "elabora_comune.py").read_bytes()).hexdigest()
    manifesto = json.loads(MANIFESTO.read_text()) if MANIFESTO.exists() else {}
    manifesto = {k: v for k, v in manifesto.items() if k in comuni}

    da_fare = []
    for codice in a.codici or sorted(comuni):
        voce = manifesto.get(codice)
        if (not a.forza and voce and (DATI / "comuni" / codice / "comune.json").exists()
                and voce["impronta"] == impronta(comuni[codice]["crc"], riquadro_7792(db, voce["bbox"]), incendi, sorgente)):
            continue
        da_fare.append(codice)
    print(f"Comuni da elaborare: {len(da_fare)} su {len(comuni)}", flush=True)

    falliti = {}
    with concurrent.futures.ProcessPoolExecutor(a.processi, max_tasks_per_child=1) as gruppo:
        # prima i più pesanti: tengono occupati i processi senza allungare la coda
        da_fare.sort(key=lambda c: -(LAVORO / "_comuni" / f"{c}.zip").stat().st_size)
        lavori = {gruppo.submit(uno, c, comuni[c]["nome"]): c for c in da_fare}
        for n, lavoro in enumerate(concurrent.futures.as_completed(lavori), 1):
            codice = lavori[lavoro]
            try:
                riepilogo, secondi = lavoro.result()
            except Exception as errore:
                falliti[codice] = f"{type(errore).__name__}: {errore}"
                print(f"[{n}/{len(da_fare)}] {codice} FALLITO {falliti[codice]}", flush=True)
                continue
            riepilogo["impronta"] = impronta(comuni[codice]["crc"], riquadro_7792(db, riepilogo["bbox"]), incendi, sorgente)
            manifesto[codice] = riepilogo
            print(f"[{n}/{len(da_fare)}] {codice} {riepilogo['nome']}: {secondi:.0f} s, "
                  f"{riepilogo['bruciate']} bruciate", flush=True)

    MANIFESTO.write_text(json.dumps(dict(sorted(manifesto.items())), separators=(",", ":")))
    scrivi_panoramica(db, manifesto, comuni)
    mancanti = sorted(set(comuni) - set(manifesto))
    if mancanti and not a.codici:
        sys.exit(f"Comuni senza dati, da non pubblicare: {mancanti}")
    if falliti:
        print(f"Falliti: {sorted(falliti)}. Restano le versioni precedenti.", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
