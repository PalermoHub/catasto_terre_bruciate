#!/usr/bin/env bash
# Fase 1: confini comunali ISTAT (versione generalizzata). Aggiornare ANNO alla nuova edizione.
set -euo pipefail
ANNO=2026
cd "$(dirname "$0")/.."
mkdir -p dati/grezzi/istat
cd dati/grezzi/istat
# già scaricato (in locale o dalla cache di Actions): se istat.it non risponde la pubblicazione non si ferma
[ -f "Limiti0101${ANNO}_g.zip" ] && exit 0
curl -sS -f -L --retry 5 -o confini.parziale "https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/$ANNO/Limiti0101${ANNO}_g.zip"
python3 -I -m zipfile -t confini.parziale > /dev/null
mv confini.parziale "Limiti0101${ANNO}_g.zip"
ls -l
