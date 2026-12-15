"""Trasforma l'Allegato A del D.A. 107/S.3/2026 (trascritto in decreto_107_2026.csv) in data/commissariati.json.

Uso: python3 scripts/commissariati.py
Si ferma se anche una sola riga non corrisponde a esattamente un comune della provincia indicata.
"""
import csv, json, pathlib, re, sys, unicodedata

DATI = pathlib.Path(__file__).resolve().parent.parent / "data"
DECRETO = ("https://www.regione.sicilia.it/istituzioni/servizi-informativi/decreti-e-direttive/"
           "n-107serv-3-10032026")
# grafia del decreto -> grafia del catasto
ALIAS = {"Barcellona Pozzo di Gotto": "Barcellona Pozzo Gotto", "Castronovo di Sicilia": "Castronuovo di Sicilia",
         "Letojanni": "Letoianni"}


def norma(testo):
    senza = "".join(c for c in unicodedata.normalize("NFD", testo.lower()) if not unicodedata.combining(c))
    return re.sub("[^a-z]+", " ", senza).strip()


def main():
    righe = list(csv.DictReader((pathlib.Path(__file__).parent / "decreto_107_2026.csv").open(encoding="utf-8")))
    nomi = [r["comune"] for r in righe]
    indice = {}
    for codice, voce in json.loads((DATI / "comuni.json").read_text()).items():
        indice.setdefault(norma(voce["nome"]), []).append(codice)
    province = {f["properties"]["codice"]: f["properties"]["provincia"]
                for f in json.loads((DATI / "comuni.geojson").read_text())["features"]}
    trovati = {r["comune"]: [c for c in indice.get(norma(ALIAS.get(r["comune"], r["comune"])), [])
                             if province[c] == r["prov"]] for r in righe}
    errati = [n for n, c in trovati.items() if len(c) != 1]
    codici = sorted({c[0] for c in trovati.values() if len(c) == 1})
    if errati or len(codici) != len(nomi):
        sys.exit(f"Nomi non abbinati: {errati}; {len(nomi)} nomi, {len(codici)} codici")
    (DATI / "commissariati.json").write_text(json.dumps({
        "data": "2026-03-10", "fonte": DECRETO, "fonte_nome": "D.A. 107/S.3/2026 del 10/03/2026", "codici": codici},
        separators=(",", ":")))
    print(f"{len(codici)} comuni commissariati")


if __name__ == "__main__":
    main()
