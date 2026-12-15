"""Interseca incendi e particelle di un comune e produce i file per il web.

Uso: python3 scripts/elabora_comune.py G273   (un comune; per tutti: elabora_sicilia.py)
Legge dati/grezzi/, scrive i file di lavoro in dati/lavoro/<codice>/ e quelli
pubblicabili in data/comuni/<codice>/.
"""
import collections, datetime, io, json, pathlib, re, shutil, subprocess, sys, zipfile, zoneinfo

import duckdb

RADICE = pathlib.Path(__file__).resolve().parent.parent
GREZZI = RADICE / "dati" / "grezzi"
LAVORO = RADICE / "dati" / "lavoro"
ZIP_COMUNI = LAVORO / "_comuni"
PERIMETRI = LAVORO / "perimetri.gpkg"
FASCIA_M = 5  # un'intersezione più stretta di 2×FASCIA_M è "di bordo": si segnala, ma vincola come le altre
ROMA = zoneinfo.ZoneInfo("Europe/Rome")
VICINE_M = 50  # nelle tile: le particelle bruciate e quelle entro questa distanza


def esegui(*comando):
    subprocess.run([str(c) for c in comando], check=True)


def chiudi_anelli(gml):
    """Chiude gli anelli che la fonte lascia aperti: GDAL altrimenti scarta la particella."""
    chiusi = 0

    def correggi(m):
        nonlocal chiusi
        punti = m[2].split()
        if punti[:2] == punti[-2:]:
            return m[0]
        chiusi += 1
        return f"{m[1]}{' '.join(punti + punti[:2])}{m[3]}"

    return re.sub(r"(<gml:posList[^>]*>)([^<]*)(</gml:posList>)", correggi, gml), chiusi


def estrai_comuni():
    """Estrae gli zip comunali da regione > provincia: una passata, solo quando cambia il catasto."""
    origine = GREZZI / "ade" / "SICILIA.zip"
    marca = f"{origine.stat().st_size}-{origine.stat().st_mtime_ns}"
    elenco = ZIP_COMUNI / "elenco.json"
    if elenco.exists() and (noto := json.loads(elenco.read_text()))["marca"] == marca:
        return noto["comuni"]
    shutil.rmtree(ZIP_COMUNI, ignore_errors=True)
    ZIP_COMUNI.mkdir(parents=True)
    comuni = {}
    regione = zipfile.ZipFile(origine)
    for provincia in regione.namelist():
        zp = zipfile.ZipFile(io.BytesIO(regione.read(provincia)))
        for voce in zp.infolist():
            trovato = re.fullmatch(r"([A-Z]\d{3})_(.+)\.zip", pathlib.PurePosixPath(voce.filename).name)
            if not trovato:
                continue
            codice, nome = trovato.groups()
            (ZIP_COMUNI / f"{codice}.zip").write_bytes(zp.read(voce))
            comuni[codice] = {"nome": nome, "provincia": provincia.removesuffix(".zip"), "crc": voce.CRC}
    elenco.write_text(json.dumps({"marca": marca, "comuni": comuni}))
    return comuni


def estrai_gml(codice, lavoro):
    """Estrae particelle e fogli del comune, con nomi nostri (non quelli nello zip)."""
    zc = zipfile.ZipFile(ZIP_COMUNI / f"{codice}.zip")
    particelle, fogli = (next(n for n in zc.namelist() if n.endswith(fine)) for fine in ("_ple.gml", "_map.gml"))
    testo, chiusi = chiudi_anelli(zc.read(particelle).decode("utf-8"))
    (lavoro / "particelle.gml").write_text(testo, encoding="utf-8")
    if chiusi:
        print(f"{codice}: anelli non chiusi nella fonte, corretti: {chiusi}")
    (lavoro / "fogli.gml").write_text(chiudi_anelli(zc.read(fogli).decode("utf-8"))[0], encoding="utf-8")
    return lavoro / "particelle.gml"


def prepara_perimetri():
    """Perimetri riparati in un unico GeoPackage, da fare una volta prima dei comuni."""
    stato = json.loads((RADICE / "data" / "stato.json").read_text())["perimetri"]
    LAVORO.mkdir(parents=True, exist_ok=True)
    PERIMETRI.unlink(missing_ok=True)
    esegui("ogr2ogr", "-f", "GPKG", PERIMETRI, f"/vsigzip/{RADICE / stato['file']}",
           "-makevalid", "-nlt", "PROMOTE_TO_MULTI", "-nln", "incendi")


def data_locale(millisecondi):
    if millisecondi is None:
        return None
    return datetime.datetime.fromtimestamp(millisecondi / 1000, ROMA).date().isoformat()


def scrivi_confine(db, lavoro, destinazione):
    """Confine dall'unione dei fogli catastali: serve a non rispondere «nessun incendio» a chi è fuori."""
    gpkg = lavoro / "fogli.gpkg"
    gpkg.unlink(missing_ok=True)
    esegui("ogr2ogr", "-f", "GPKG", gpkg, lavoro / "fogli.gml", "-t_srs", "EPSG:7792",
           "-makevalid", "-nlt", "PROMOTE_TO_MULTI", "-nln", "fogli")
    forma, = db.execute(f"""
        WITH u AS (SELECT ST_Buffer(ST_Buffer(ST_Union_Agg(msGeometry), 1), -1) AS g FROM ST_Read('{gpkg}'))
        SELECT ST_AsGeoJSON(ST_Transform(ST_SimplifyPreserveTopology(g, 2), 'EPSG:7792', 'EPSG:4326', always_xy := true))
        FROM u""").fetchone()
    destinazione.write_text(forma)


def scrivi_fogli(db, codice, lavoro, destinazione):
    """Confini e numero dei fogli catastali, da disegnare in mappa (usa il GeoPackage di scrivi_confine)."""
    elementi = []
    for rif, forma, lon, lat in db.execute(f"""
            WITH f AS (SELECT NATIONALCADASTRALZONINGREFERENCE AS rif, ST_Union_Agg(msGeometry) AS g
                       FROM ST_Read('{lavoro / "fogli.gpkg"}') GROUP BY 1),
                 w AS (SELECT rif,
                       ST_Transform(ST_SimplifyPreserveTopology(g, 3), 'EPSG:7792', 'EPSG:4326', always_xy := true) AS g,
                       ST_Transform(ST_PointOnSurface(g), 'EPSG:7792', 'EPSG:4326', always_xy := true) AS p FROM f)
            SELECT rif, ST_AsGeoJSON(ST_ReducePrecision(g, 0.00001)), ST_X(p), ST_Y(p) FROM w ORDER BY rif""").fetchall():
        if not (m := re.fullmatch(rf"{codice}([_A-Z])([0-9A-Z]{{6}})", rif)):
            raise Scartato(f"Foglio con riferimento in un formato non previsto: {rif!r}")
        elementi.append({"type": "Feature", "geometry": json.loads(forma), "properties": {
            "foglio": m[1].strip("_") + m[2], "lon": round(lon, 5), "lat": round(lat, 5)}})
    destinazione.write_text(json.dumps({"type": "FeatureCollection", "features": elementi}, separators=(",", ":")))


class Scartato(Exception):
    """Il comune non supera i controlli: resta online l'ultima versione valida."""


def scomponi(codice, rif):
    """(chiave foglio, particella): il quinto carattere è '_' o la lettera della sezione censuaria."""
    if not (m := re.fullmatch(rf"{codice}([_A-Z])([0-9A-Z]{{6}})\.(.+)", rif)):
        raise Scartato(f"Riferimento catastale in un formato non previsto: {rif!r}")
    return m[1].strip("_") + m[2], m[3]


def controlla_copertura(pmtiles, schede, indice, codice):
    """Una particella bruciata che manca dalla ricerca o dalla mappa darebbe un falso «nessun incendio»."""
    per_zoom = {}
    for z in ("14", "15", "16"):  # il GPS e il clic interrogano la mappa a questi zoom
        uscita = subprocess.run(["tippecanoe-decode", "-Z", z, "-z", z, str(pmtiles)],
                                capture_output=True, text=True, check=True).stdout
        per_zoom[z] = set(re.findall(r'"r": "([^"]+)"', uscita))
    in_tile = per_zoom["16"]
    cercabili = {f"{codice}{'_' if len(foglio) == 6 else ''}{foglio}.{numero}"
                 for foglio, numeri in indice.items() for numero in numeri}
    fuori_indice, fuori_tile = set(schede) - cercabili, set(schede) - in_tile
    if fuori_indice or fuori_tile:
        raise Scartato(f"Copertura incompleta: {len(fuori_indice)} bruciate fuori dall'indice, {len(fuori_tile)} fuori dalle tile.")


# abbreviazioni del catasto che nessuna regola può sciogliere
NOMI = {
    "MILITELLO I V D CATANIA": "Militello in Val di Catania",
    "S CATERINA VILLARMOSA": "Santa Caterina Villarmosa",
    "S MARGHERITA DI BELICE": "Santa Margherita di Belice",
    "S SALVATORE DI FITALIA": "San Salvatore di Fitalia",
    "S STEFANO DI CAMASTRA": "Santo Stefano di Camastra",
}


def nome_leggibile(nome):
    """Il catasto scrive i nomi in maiuscolo e usa l'accento grave isolato (ALI`, D`ORO)."""
    if nome in NOMI:
        return NOMI[nome]
    n = re.sub(r"([aeiou])`(?![a-z])", lambda m: "àèìòù"["aeiou".index(m[1])], nome.lower()).replace("`", "’")
    n = re.sub(r"(^|[\s’'\-.])([a-zàèìòù])", lambda m: m[1] + m[2].upper(), n)
    n = re.sub(r"(?<= )(Di|Del|Della|Dei|Delle|Degli|In|Sul|Li|E)(?= )", lambda m: m[1].lower(), n)
    return n.replace(" D’", " d’")


def elabora(codice, nome_comune):
    """Scrive data/comuni/<codice>/ e restituisce il riepilogo del comune.

    Richiede estrai_comuni() e prepara_perimetri() già eseguiti.
    """
    lavoro = LAVORO / codice
    finale = RADICE / "data" / "comuni" / codice
    web = finale.with_name(codice + ".nuovo")
    shutil.rmtree(web, ignore_errors=True)
    lavoro.mkdir(parents=True, exist_ok=True)
    web.mkdir(parents=True)

    gml = estrai_gml(codice, lavoro)
    particelle_gpkg = lavoro / "particelle.gpkg"
    particelle_gpkg.unlink(missing_ok=True)
    esegui("ogr2ogr", "-f", "GPKG", particelle_gpkg, gml, "-t_srs", "EPSG:7792",
           "-makevalid", "-nlt", "PROMOTE_TO_MULTI", "-nln", "p")
    attese = gml.read_text(encoding="utf-8").count("<CP:CadastralParcel ")

    db = duckdb.connect()
    db.execute("LOAD spatial; SET TimeZone='UTC'; SET threads=2; SET memory_limit='3GB'; SET enable_progress_bar=false")
    lette = db.execute(f"SELECT count(*) FROM ST_Read('{particelle_gpkg}')").fetchone()[0]
    if lette != attese:
        raise Scartato(f"Particelle perse in conversione: {lette} su {attese}.")
    # una particella in più parti è una riga sola; strade e acque restano fuori dai vincoli
    db.execute(f"""
        CREATE TABLE particelle AS
        SELECT NATIONALCADASTRALREFERENCE AS rif, any_value(LABEL) AS numero,
               CASE WHEN any_value(LABEL) LIKE 'STRADA%' THEN 'strada'
                    WHEN any_value(LABEL) LIKE 'ACQUA%' THEN 'acqua'
                    ELSE 'particella' END AS tipo,
               ST_Union_Agg(msGeometry) AS geom
        FROM ST_Read('{particelle_gpkg}') GROUP BY 1""")
    colonne = [r[0] for r in db.execute(f"DESCRIBE SELECT * FROM ST_Read('{PERIMETRI}')").fetchall()]
    c = lambda finale: '"' + next(x for x in colonne if x.endswith("DFCNSIINCD_DENORM." + finale)) + '"'
    geometria = colonne[-1] if colonne[-1] in ("geom", "geometry") else "geom"
    db.execute(f"""
        CREATE TABLE incendi AS
        WITH estensione AS (SELECT ST_Extent_Agg(geom) AS box FROM particelle)
        SELECT {c('OBJECTID')} AS oid, {c('ID')} AS id_sif, {c('ANNO')} AS anno,
               {c('DTAINIZIOFUOCO')} AS inizio, {c('LOCALITA')} AS localita,
               {c('TOTSUP')} AS ha, {c('TOTSUPBOSCATA')} AS ha_boscati, {c('TOTSUPNNBOSCATA')} AS ha_non_boscati,
               {geometria} AS geom
        FROM ST_Read('{PERIMETRI}'), estensione
        WHERE ST_Intersects({geometria}, ST_MakeEnvelope(
              ST_XMin(box), ST_YMin(box), ST_XMax(box), ST_YMax(box)))""")

    db.execute(f"""
        CREATE TABLE intersezioni AS
        SELECT rif, oid, ST_Area(g) AS mq, ST_Area(g) / area_particella * 100 AS pct,
               ST_IsEmpty(ST_Buffer(g, -{FASCIA_M})) AS marginale, g AS geom
        FROM (SELECT p.rif, i.oid, ST_Area(p.geom) AS area_particella,
                     ST_Intersection(p.geom, i.geom) AS g
              FROM particelle p JOIN incendi i ON ST_Intersects(p.geom, i.geom)
              WHERE p.tipo = 'particella')
        WHERE ST_Area(g) >= 1""")
    db.execute("""
        CREATE TABLE bruciate AS
        SELECT i.rif, ST_Area(ST_Union_Agg(i.geom)) AS mq_bruciati, any_value(ST_Area(p.geom)) AS mq
        FROM intersezioni i JOIN particelle p USING (rif) GROUP BY i.rif""")
    for tabella in ("particelle", "incendi", "intersezioni"):
        db.execute(f"COPY {tabella} TO '{lavoro / (tabella + '.parquet')}' (FORMAT parquet)")

    # --- file per il web ---
    wgs = "ST_Transform(geom, 'EPSG:7792', 'EPSG:4326', always_xy := true)"
    schede = {r: {"mq": round(mq), "bruciati": round(b), "incendi": []}
              for r, b, mq in db.execute("SELECT rif, mq_bruciati, mq FROM bruciate ORDER BY rif").fetchall()}
    for r, oid, mq, pct, marginale in db.execute(
            "SELECT rif, oid, mq, pct, marginale FROM intersezioni ORDER BY rif, oid").fetchall():
        schede[r]["incendi"].append([oid, round(mq), round(min(pct, 100), 1), int(marginale)])
    usati = {voce[0] for s in schede.values() for voce in s["incendi"]}
    incendi, forme = {}, []
    for oid, id_sif, anno, inizio, localita, ha, boscati, non_boscati, forma in db.execute(
            f"SELECT oid, id_sif, anno, inizio, localita, ha, ha_boscati, ha_non_boscati, "
            f"ST_AsGeoJSON({wgs.replace('geom', 'ST_SimplifyPreserveTopology(geom, 2)')}) FROM incendi ORDER BY oid").fetchall():
        if oid not in usati:
            continue
        if isinstance(inizio, datetime.datetime):
            inizio = inizio.astimezone(ROMA) if inizio.tzinfo else inizio.replace(tzinfo=datetime.timezone.utc).astimezone(ROMA)
            data = inizio.date().isoformat()
        elif isinstance(inizio, datetime.date):
            data = inizio.isoformat()
        else:
            data = data_locale(inizio)
        incendi[oid] = {"id": id_sif, "anno": anno, "data": data, "localita": localita, "ha": ha,
                        "ha_boscati": boscati, "ha_non_boscati": non_boscati}
        forme.append({"type": "Feature", "properties": {"oid": oid, "anno": anno}, "geometry": json.loads(forma)})

    db.execute(f"""CREATE TABLE zona AS SELECT ST_Buffer(geom, {VICINE_M}) AS g
                   FROM particelle JOIN bruciate USING (rif)""")
    vicine = {r for r, in db.execute(
        "SELECT DISTINCT p.rif FROM particelle p JOIN zona z ON ST_Intersects(p.geom, z.g) "
        "WHERE p.tipo = 'particella'").fetchall()}
    scrivi_confine(db, lavoro, web / "confine.geojson")
    scrivi_fogli(db, codice, lavoro, web / "fogli.geojson")

    indice = collections.defaultdict(dict)
    sorgente = lavoro / "tile.geojsonl"
    bruciate_bbox = None
    with sorgente.open("w") as f:
        for r, numero, tipo, forma, lon, lat in db.execute(
                f"SELECT rif, numero, tipo, ST_AsGeoJSON({wgs}), ST_X(ST_PointOnSurface({wgs})), "
                f"ST_Y(ST_PointOnSurface({wgs})) FROM particelle ORDER BY rif").fetchall():
            if tipo != "particella":
                continue
            foglio, suffisso = scomponi(codice, r)
            indice[foglio][suffisso] = [round(lon, 5), round(lat, 5)]  # circa 1 m
            bruciata = r in schede
            if not bruciata and r not in vicine:
                continue  # resta cercabile nell'indice
            # le particelle bruciate si vedono anche da lontano, le altre solo da vicino
            f.write(json.dumps({"type": "Feature", "tippecanoe": {"minzoom": 10 if bruciata else 14},
                                "properties": {"r": r, "b": int(bruciata)},
                                "geometry": json.loads(forma)}) + "\n")
    bruciate_bbox = db.execute(f"SELECT ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e) FROM "
                               f"(SELECT ST_Extent_Agg({wgs}) AS e FROM particelle)").fetchone()

    tile = sorgente.stat().st_size > 0  # senza particelle bruciate non c'è niente da disegnare
    if tile:
        pmtiles = web / "particelle.pmtiles"
        esegui("tippecanoe", "-o", pmtiles, "--force", "-q", "-l", "particelle", "-Z10", "-z16",
               "--no-feature-limit", "--no-tile-size-limit", "--no-tiny-polygon-reduction", "-P", sorgente)
        controlla_copertura(pmtiles, schede, indice, codice)
    elif schede:
        raise Scartato("Particelle bruciate ma nessuna tile.")

    certe = list(schede.values())  # anche i contatti di bordo: «certe» resta il nome letto dal sito
    riepilogo = {
        "codice": codice, "nome": nome_leggibile(nome_comune), "bbox": [round(v, 5) for v in bruciate_bbox],
        "particelle": db.execute("SELECT count(*) FROM particelle WHERE tipo = 'particella'").fetchone()[0],
        "bruciate": len(schede), "certe": len(certe), "ettari": round(sum(s["bruciati"] for s in certe) / 1e4, 1),
        "incendi": len({v[0] for s in certe for v in s["incendi"]}), "tile": tile,
        "generato": datetime.date.today().isoformat()}
    (web / "schede.json").write_text(json.dumps({"particelle": schede, "incendi": incendi}, separators=(",", ":")))
    (web / "indice.json").write_text(json.dumps(indice, separators=(",", ":")))
    (web / "incendi.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": forme}, separators=(",", ":")))
    (web / "comune.json").write_text(json.dumps(riepilogo, indent=2) + "\n")
    db.close()
    shutil.rmtree(finale, ignore_errors=True)
    web.rename(finale)
    for scarto in ("particelle.gml", "particelle.gpkg", "fogli.gml", "fogli.gpkg", "tile.geojsonl"):
        (lavoro / scarto).unlink(missing_ok=True)
    return riepilogo


def main(codice):
    comuni = estrai_comuni()
    if codice not in comuni:
        sys.exit(f"Comune {codice} non trovato nello zip AdE.")
    prepara_perimetri()
    print(elabora(codice, comuni[codice]["nome"]))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__))
