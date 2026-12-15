"""Fase 1: scarica i perimetri degli incendi (incendi_unico) con geometrie.

Scrive una copia datata solo se i dati sono cambiati e aggiorna data/stato.json.
Se il download è vuoto, incompleto o molto più piccolo del precedente esce con
errore e lascia intatta l'ultima versione valida.
Alla fine confronta le annate con il catalogo annuale del SIF ed esce con errore
se il layer unico è rimasto indietro.
"""
import collections, datetime, gzip, hashlib, json, pathlib, re, sys, time, urllib.parse, urllib.request

SERVIZI = "https://sifweb.regione.sicilia.it/arcgis/rest/services"
LAYER = f"{SERVIZI}/incendi_unico/MapServer/0"
RADICE = pathlib.Path(__file__).resolve().parent.parent
DATI = RADICE / "dati"
CARTELLA = DATI / "grezzi" / "perimetri"
STATO = RADICE / "data" / "stato.json"  # data/ va nel repository, dati/ no
BLOCCO = 500
CALO_MASSIMO = 0.05  # oltre questo calo di record si sospetta un errore della fonte


def chiedi(url, **parametri):
    corpo = urllib.parse.urlencode(parametri).encode()
    errore = None
    for tentativo in range(4):
        try:
            with urllib.request.urlopen(url, data=corpo, timeout=180) as risposta:
                dati = json.load(risposta)
            if "error" not in dati:
                return dati
            errore = dati["error"]
        except (OSError, ValueError) as e:
            errore = e
        time.sleep(5 * (tentativo + 1))
    raise RuntimeError(f"richiesta fallita: {url}: {errore}")


def impronta(elementi):
    righe = sorted(
        hashlib.sha256(json.dumps([e["properties"], e["geometry"]], sort_keys=True).encode()).hexdigest()
        for e in elementi
    )
    return hashlib.sha256("".join(righe).encode()).hexdigest()


def confronta_catalogo(per_anno):
    """Restituisce (errori, avvisi) sulle annate dei layer annuali rispetto al layer unico."""
    errori, avvisi = [], []
    for servizio in ("Censimento_Incendi", "Censimento_Incendi_Provv"):
        for layer in chiedi(f"{SERVIZI}/{servizio}/MapServer", f="json")["layers"]:
            trovato = re.search(r"\b20\d\d\b", layer["name"])
            if not trovato or (anno := int(trovato[0])) < min(per_anno):
                continue
            if servizio.endswith("Provv"):  # i provvisori hanno conteggi diversi per natura
                if anno > max(per_anno):
                    avvisi.append(f"dati provvisori {anno} non ancora in incendi_unico")
                continue
            n = chiedi(f"{SERVIZI}/{servizio}/MapServer/{layer['id']}/query",
                       where="1=1", returnCountOnly="true", f="json")["count"]
            if n != per_anno.get(anno, 0):
                errori.append(f"{anno}: {n} nel layer annuale, {per_anno.get(anno, 0)} in incendi_unico")
    return errori, avvisi


def main():
    elenco = chiedi(f"{LAYER}/query", where="1=1", returnIdsOnly="true", f="json")
    campo_oid, ids = elenco["objectIdFieldName"], sorted(elenco["objectIds"] or [])
    if not ids:
        sys.exit("Nessun ID restituito: tengo l'ultima versione valida.")

    elementi = []
    for i in range(0, len(ids), BLOCCO):
        pagina = chiedi(f"{LAYER}/query", objectIds=",".join(map(str, ids[i:i + BLOCCO])),
                        outFields="*", outSR=7792, f="geojson")
        elementi += pagina["features"]

    scaricati = sorted(e["properties"][campo_oid] for e in elementi)
    if scaricati != ids:
        sys.exit(f"Download incompleto: {len(scaricati)} record su {len(ids)}.")
    senza_geometria = [e["properties"][campo_oid] for e in elementi if not e["geometry"]]

    stato = json.loads(STATO.read_text()) if STATO.exists() else {}
    prima = stato.get("perimetri", {})
    if prima and len(ids) < prima["record"] * (1 - CALO_MASSIMO):
        sys.exit(f"Record scesi da {prima['record']} a {len(ids)}: controllare a mano.")

    adesso = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    nuova = impronta(elementi)
    anno = next(k for k in elementi[0]["properties"] if k.endswith(".ANNO"))
    voce = dict(prima, ultimo_controllo=adesso)
    variati = nuova != prima.get("impronta")
    # su una macchina nuova i dati possono essere invariati ma assenti: si riscrivono
    if variati or not (RADICE / prima["file"]).exists():
        CARTELLA.mkdir(parents=True, exist_ok=True)
        file = CARTELLA / f"incendi_unico_{adesso[:10]}.geojson.gz"
        raccolta = {"type": "FeatureCollection",
                    "crs": {"type": "name", "properties": {"name": "EPSG:7792"}},
                    "features": elementi}
        provvisorio = file.with_suffix(".tmp")
        with gzip.open(provvisorio, "wt", encoding="utf-8") as f:
            json.dump(raccolta, f)
        provvisorio.replace(file)
        voce.update(impronta=nuova, record=len(ids), senza_geometria=len(senza_geometria),
                    file=str(file.relative_to(RADICE)), ultimo_anno=max(e["properties"][anno] for e in elementi))
    if variati:
        voce["ultima_variazione"] = adesso
    esito = "variati" if variati else "invariati"

    stato["perimetri"] = voce
    STATO.parent.mkdir(exist_ok=True)
    STATO.write_text(json.dumps(stato, indent=2) + "\n")
    print(f"Perimetri {esito}: {len(ids)} record, senza geometria {len(senza_geometria)}, {voce['file']}")

    errori, avvisi = confronta_catalogo(collections.Counter(e["properties"][anno] for e in elementi))
    for avviso in avvisi:
        print("Avviso:", avviso)
    if errori:
        sys.exit("Annate non allineate: " + "; ".join(errori))


if __name__ == "__main__":
    main()
