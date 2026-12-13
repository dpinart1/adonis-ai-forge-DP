#!/usr/bin/env bash
# PAVO installieren (macOS, Linux): kopiert dieses Paket in den Benutzerordner und legt einen Starter
# auf den Schreibtisch. Braucht keine Administratorrechte. Die Konfiguration liegt im Benutzerordner
# (~/.pavo) und bleibt bei einer erneuten Installation erhalten.
set -eu
quelle="$(cd "$(dirname "$0")" && pwd)"
ziel="${PAVO_ZIEL:-$HOME/Applications/PAVO}"
if ! command -v node >/dev/null 2>&1 && ! command -v python3 >/dev/null 2>&1; then
  echo "Weder Node.js noch Python 3 gefunden. Bitte eines von beiden installieren und erneut starten."; exit 1
fi
case "$quelle/" in "$ziel"/?*) echo "Dieses Paket liegt im Installationsordner ($ziel). Bitte an einem anderen Ort entpacken und von dort installieren."; exit 1;; esac
case "$ziel/" in "$quelle"/?*) echo "Der Installationsordner liegt in diesem Paket. Bitte das Paket an einen anderen Ort legen."; exit 1;; esac
# Installation aus der Zeit vor der Umbenennung (bis 0.9.4 "BPMN-Werkbank"): liegt neben dem neuen Ziel
altziel="$(dirname "$ziel")/BPMN-Werkbank"
konfig="$HOME/.pavo/pavo.config.json"
if [ "$quelle" != "$ziel" ]; then
  # Eine Konfiguration aus einer frueheren Installation zieht in den Benutzerordner um, bevor der alte Stand ersetzt wird.
  if [ ! -f "$konfig" ]; then
    altbenutzer="$HOME/.bpmn-werkbank/werkbank.config.json"
    if [ -f "$altbenutzer" ]; then
      mkdir -p "$HOME/.pavo" && mv "$altbenutzer" "$konfig" && rmdir "$HOME/.bpmn-werkbank" 2>/dev/null || true
      echo "Konfiguration uebernommen: $konfig"
    else
      for alt in "$ziel/pavo.config.json" "$ziel/werkbank.config.json" "$altziel/werkbank.config.json"; do
        if [ -f "$alt" ]; then mkdir -p "$HOME/.pavo" && cp "$alt" "$konfig"; echo "Konfiguration uebernommen: $konfig"; break; fi
      done
    fi
  fi
  # Erst vollstaendig kopieren, dann tauschen: scheitert das Kopieren, bleibt die alte Installation stehen.
  rm -rf "$ziel.neu"; mkdir -p "$ziel.neu"
  cp -R "$quelle"/. "$ziel.neu"/
  rm -rf "$ziel"; mv "$ziel.neu" "$ziel"
  # Die alte Installation wird entfernt, ausser dieses Paket liegt darin
  case "$quelle/" in "$altziel"/*) ;; *)
    if [ -d "$altziel" ] && [ "$altziel" != "$ziel" ]; then rm -rf "$altziel"; echo "Alte Installation entfernt: $altziel"; fi;;
  esac
fi
chmod +x "$ziel/start.command" "$ziel/home-einrichten.command" "$ziel/flow-einrichten.command" "$ziel/installieren.command"
schreibtisch="${PAVO_SCHREIBTISCH:-$HOME/Desktop}"
if [ -d "$schreibtisch" ]; then
  rm -f "$schreibtisch/BPMN-Werkbank.command"
  printf '#!/usr/bin/env bash\nexec "%s/start.command"\n' "$ziel" > "$schreibtisch/PAVO.command"
  chmod +x "$schreibtisch/PAVO.command"
  echo "Starter angelegt: $schreibtisch/PAVO.command"
fi
echo "Installiert in: $ziel"
echo "Betriebsart: enterprise (keine Verbindung nach aussen)."
echo "Nur auf DP Home: danach $ziel/home-einrichten.command ausfuehren."
