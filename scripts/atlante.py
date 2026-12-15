"""Tabella per comune secondo l'atlante «Sicilia brucia», più il numero di incendi per anno.

Metodo e formule: github.com/pigreco/sicilia_brucia_2010_2022 (S. Fiandaca, OpenDataSicilia, CC BY 4.0).
Si misurano i perimetri SIF ritagliati sui confini ISTAT, non le particelle catastali.

Uso: python3 scripts/atlante.py [--fino ANNO] [--uscita FILE]
Legge i perimetri riparati da elabora_sicilia.py e scrive data/atlante.json.
"""
import argparse, csv, json, pathlib

import duckdb

from commissariati import ALIAS, norma
from elabora_comune import GREZZI, PERIMETRI, RADICE

SCRIPTS = RADICE / "scripts"
SIGLE = {81: "TP", 82: "PA", 83: "ME", 84: "AG", 85: "CL", 86: "EN", 87: "CT", 88: "RG", 89: "SR"}
ANNO = '"DATI_WEB.DBO.DFCNSIINCD_DENORM.ANNO"'


def leggi_csv(nome):
    return list(csv.DictReader((SCRIPTS / nome).open(encoding="utf-8")))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--fino", type=int)
    p.add_argument("--uscita", type=pathlib.Path, default=RADICE / "data" / "atlante.json")
    a = p.parse_args()

    stato = json.loads((RADICE / "data" / "stato.json").read_text())["perimetri"]
    fino = a.fino or stato["ultimo_anno"]
    confini = max((GREZZI / "istat").glob("Limiti*_g.zip"))
    edizione = confini.name.removeprefix("Limiti").removesuffix("_g.zip")[-4:]
    base = f"Com0101{edizione}_g/Com0101{edizione}_g_WGS84"

    db = duckdb.connect()
    db.execute("INSTALL spatial; LOAD spatial")
    db.execute(f"""CREATE TABLE comuni AS SELECT PRO_COM::INTEGER AS pro_com, COD_PROV::INTEGER AS prov, COMUNE AS nome,
        ST_MakeValid(ST_Transform(geom, 'EPSG:32632', 'EPSG:7792', always_xy := true)) AS g
        FROM ST_Read('/vsizip/{confini}/{base}.shp') WHERE COD_REG = 19""")
    db.execute(f"""CREATE TABLE incendi AS SELECT row_number() OVER () AS id, {ANNO}::INTEGER AS anno,
        geom AS g FROM ST_Read('{PERIMETRI}') WHERE {ANNO} BETWEEN 2010 AND {int(fino)}""")
    db.execute("""CREATE TABLE pezzi AS SELECT c.pro_com, c.prov, i.id, i.anno, ST_Intersection(i.g, c.g) AS g
        FROM incendi i JOIN comuni c ON ST_Intersects(i.g, c.g)""")
    db.execute("DELETE FROM pezzi WHERE ST_Area(g) = 0")  # perimetri che toccano soltanto il confine

    # codice ISTAT -> codice catastale, per nome e provincia
    nostri = {}
    province = {f["properties"]["codice"]: f["properties"]["provincia"]
                for f in json.loads((RADICE / "data" / "comuni.geojson").read_text())["features"]}
    for codice, voce in json.loads((RADICE / "data" / "comuni.json").read_text()).items():
        nostri[norma(voce["nome"]), province[codice]] = codice
    # in più rispetto al decreto: le grafie ISTAT di altri tre comuni
    alias = {norma(k): norma(v) for k, v in (ALIAS | {"San Giuseppe Jato": "San Giuseppe Iato", "Raccuja": "Raccuia",
                                                    "Tripi - Abakainon": "Tripi"}).items()}
    anagrafe = db.execute("SELECT pro_com, prov, nome, ST_Area(g) / 1e4 FROM comuni").fetchall()
    codici, errati = {}, []
    for pro_com, prov, nome, _ in anagrafe:
        chiave = (alias.get(norma(nome), norma(nome)), SIGLE[prov])
        if chiave in nostri:
            codici[pro_com] = nostri[chiave]
        else:
            errati.append(f"{nome} ({SIGLE[prov]})")
    if errati or len(set(codici.values())) != len(nostri):
        raise SystemExit(f"Comuni ISTAT non abbinati al catasto: {errati}")

    abitati = {int(r["pro_com"]): float(r["superficie_ha"]) for r in leggi_csv("centri_abitati_2011.csv")}
    commissari = {int(r["pro_com"]) for r in leggi_csv("commissariati_2023.csv")}
    if persi := commissari - set(codici):
        raise SystemExit(f"Codici ISTAT dei commissariati 2023 senza comune: {sorted(persi)}")
    cifre = {r[0]: r[1:] for r in db.execute("""SELECT pro_com, count(*), sum(ST_Area(g)) / 1e4,
        ST_Area(ST_Union_Agg(g)) / 1e4, count(DISTINCT anno) FROM pezzi GROUP BY pro_com""").fetchall()}
    comuni = {}
    for pro_com, _, _, superficie in anagrafe:
        aree, totale, unita, anni = cifre.get(pro_com, (0, 0.0, 0.0, 0))
        comuni[codici[pro_com]] = {
            "commissariato2023": pro_com in commissari, "aree": aree, "ettari": round(totale, 1), "anni": anni,
            "quota": round(unita / (superficie - abitati.get(pro_com, 0)) * 100, 1),  # Misiliscemi (2021) non ha il dato
            "sovrapposte": round(100 - round(unita, 1) / round(totale, 1) * 100, 1) if round(totale, 1) else 0}

    # incendi distinti per anno: Sicilia ("") e province, senza contare due volte chi attraversa un confine
    anni = list(range(2010, fino + 1))
    conta = {(sigla, anno): n for sigla, anno, n in
             [("", *r) for r in db.execute("SELECT anno, count(*) FROM incendi GROUP BY anno").fetchall()]
             + [(SIGLE[r[0]], r[1], r[2]) for r in db.execute(
                 "SELECT prov, anno, count(DISTINCT id) FROM pezzi GROUP BY prov, anno").fetchall()]}
    incendi = {sigla: [conta.get((sigla, anno), 0) for anno in anni] for sigla in ["", *SIGLE.values()]}

    a.uscita.write_text(json.dumps({"primoAnno": anni[0], "ultimoAnno": fino, "incendi": incendi,
                                    "comuni": dict(sorted(comuni.items()))}, separators=(",", ":")))
    print(f"{len(comuni)} comuni, {sum(incendi[''])} incendi {anni[0]}–{fino}")


if __name__ == "__main__":
    main()
