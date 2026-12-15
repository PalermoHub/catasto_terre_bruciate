#!/usr/bin/env bash
# Fase 1: catasto AdE della Sicilia (CC BY 4.0, circa 1,3 GB).
# Scarica solo se ETag o data sono cambiati, riprende i download interrotti e
# sostituisce la copia valida solo se lo zip è integro. Stato in data/stato.json.
set -euo pipefail
URL='https://wfs.cartografia.agenziaentrate.gov.it/inspire/wfs/GetDataset.php?dataset=SICILIA.zip'
cd "$(dirname "$0")/.."
mkdir -p dati/grezzi/ade data

# La HEAD è rifiutata (403): si chiede il primo byte e si leggono le intestazioni.
versione=$(curl -sS -f -L --retry 5 --retry-all-errors -r 0-0 -D - -o /dev/null "$URL" | tr -d '\r' |
  awk -F': ' 'tolower($1)=="etag"{e=$2} tolower($1)=="last-modified"{m=$2} END{if (e!="" || m!="") print e " | " m}')
[ -n "$versione" ] || { echo "Il server non indica la versione del file." >&2; exit 1; }

precedente=$(python3 -I -c 'import json,pathlib; p=pathlib.Path("data/stato.json"); print(json.loads(p.read_text()).get("catasto",{}).get("versione","") if p.exists() else "")')

# il file può mancare anche a versione invariata (macchina nuova)
if [ "$versione" != "$precedente" ] || [ ! -f dati/grezzi/ade/SICILIA.zip ]; then
  nuova=$([ "$versione" != "$precedente" ] && echo scaricato || echo invariato)
  parziale=dati/grezzi/ade/SICILIA.zip.parziale
  marca=dati/grezzi/ade/SICILIA.zip.parziale.versione
  # un parziale di una versione diversa non va ripreso
  [ "$(cat "$marca" 2>/dev/null || true)" = "$versione" ] || rm -f "$parziale"
  printf '%s' "$versione" > "$marca"
  curl -sS -f -L --retry 8 --retry-all-errors --retry-delay 10 -C - -o "$parziale" "$URL"
  python3 -I -m zipfile -t "$parziale" > /dev/null
  mv "$parziale" dati/grezzi/ade/SICILIA.zip
  rm -f "$marca"
  esito=$nuova
else
  esito=invariato
fi

python3 -I - "$versione" "$esito" <<'PY'
import datetime, json, pathlib, sys
p = pathlib.Path("data/stato.json")
stato = json.loads(p.read_text()) if p.exists() else {}
adesso = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
voce = stato.setdefault("catasto", {})
voce.update(versione=sys.argv[1], ultimo_controllo=adesso)
if sys.argv[2] == "scaricato":
    voce["ultima_variazione"] = adesso
p.write_text(json.dumps(stato, indent=2) + "\n")
PY
echo "Catasto $esito: $versione"
