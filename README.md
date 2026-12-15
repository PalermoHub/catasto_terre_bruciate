# Catasto delle terre bruciate · Sicilia

Mappa delle particelle catastali percorse dal fuoco e dei vincoli che possono essere attivi (L. 353/2000, art. 10).
**Non è una certificazione:** il vincolo va confermato con il catasto incendi approvato dal Comune.

## Fonti

- Incendi: [SIF, Corpo Forestale della Regione Siciliana](https://sif.regione.sicilia.it/).
- Catasto: © Agenzia delle Entrate, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.it).
- Ortofoto AGEA 2022 servita dal [SITR Regione Siciliana](https://www.sitr.regione.sicilia.it/) (licenza non dichiarata dal servizio). Sfondo stradale © OpenStreetMap.
- Tabella «Il comune in sintesi»: metodo e dati di riferimento di Salvatore Fiandaca (OpenDataSicilia), [sicilia_brucia_2010_2022](https://github.com/pigreco/sicilia_brucia_2010_2022), CC BY 4.0. Si rigenera con `python3 scripts/atlante.py`.

## In locale

```bash
python3 scripts/scarica_perimetri.py
scripts/scarica_catasto.sh
python3 scripts/elabora_sicilia.py
node scripts/riassunto_sicilia.mjs   # dopo ogni elaborazione: cifre della vista regionale
python3 scripts/server.py        # http://127.0.0.1:8765/
node --test tests/*.test.mjs
```

Servono Python 3 con `duckdb`, GDAL (`ogr2ogr`) e [tippecanoe](https://github.com/felt/tippecanoe).
L'aggiornamento giornaliero è in `.github/workflows/aggiorna.yml` (in *Settings › Pages* scegliere «GitHub Actions»).

## Licenza

Il codice è rilasciato con [licenza MIT](LICENSE). La licenza non riguarda i dati: ogni fonte (SIF, Agenzia delle Entrate, AGEA, OpenStreetMap) mantiene la propria, indicata sopra.
