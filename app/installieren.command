#!/usr/bin/env bash
# BPMN-Werkbank installieren (macOS, Linux): kopiert dieses Paket in den Benutzerordner und legt einen Starter
# auf den Schreibtisch. Braucht keine Administratorrechte. Die Konfiguration liegt im Benutzerordner
# (~/.bpmn-werkbank) und bleibt bei einer erneuten Installation erhalten.
set -eu
quelle="$(cd "$(dirname "$0")" && pwd)"
ziel="${WERKBANK_ZIEL:-$HOME/Applications/BPMN-Werkbank}"
if ! command -v node >/dev/null 2>&1 && ! command -v python3 >/dev/null 2>&1; then
  echo "Weder Node.js noch Python 3 gefunden. Bitte eines von beiden installieren und erneut starten."; exit 1
fi
case "$quelle/" in "$ziel"/?*) echo "Dieses Paket liegt im Installationsordner ($ziel). Bitte an einem anderen Ort entpacken und von dort installieren."; exit 1;; esac
case "$ziel/" in "$quelle"/?*) echo "Der Installationsordner liegt in diesem Paket. Bitte das Paket an einen anderen Ort legen."; exit 1;; esac
if [ "$quelle" != "$ziel" ]; then
  # Eine Konfiguration aus einer frueheren Installation zieht in den Benutzerordner um, bevor der alte Stand ersetzt wird.
  if [ -f "$ziel/werkbank.config.json" ] && [ ! -f "$HOME/.bpmn-werkbank/werkbank.config.json" ]; then
    mkdir -p "$HOME/.bpmn-werkbank" && cp "$ziel/werkbank.config.json" "$HOME/.bpmn-werkbank/werkbank.config.json"
    echo "Vorhandene Konfiguration gesichert: $HOME/.bpmn-werkbank/werkbank.config.json"
  fi
  # Erst vollstaendig kopieren, dann tauschen: scheitert das Kopieren, bleibt die alte Installation stehen.
  rm -rf "$ziel.neu"; mkdir -p "$ziel.neu"
  cp -R "$quelle"/. "$ziel.neu"/
  rm -rf "$ziel"; mv "$ziel.neu" "$ziel"
fi
chmod +x "$ziel/start.command" "$ziel/home-einrichten.command" "$ziel/flow-einrichten.command" "$ziel/installieren.command"
schreibtisch="${WERKBANK_SCHREIBTISCH:-$HOME/Desktop}"
if [ -d "$schreibtisch" ]; then
  printf '#!/usr/bin/env bash\nexec "%s/start.command"\n' "$ziel" > "$schreibtisch/BPMN-Werkbank.command"
  chmod +x "$schreibtisch/BPMN-Werkbank.command"
  echo "Starter angelegt: $schreibtisch/BPMN-Werkbank.command"
fi
echo "Installiert in: $ziel"
echo "Betriebsart: enterprise (keine Verbindung nach aussen)."
echo "Nur auf DP Home: danach $ziel/home-einrichten.command ausfuehren."
