#!/usr/bin/env bash
# BPMN-Werkbank installieren (macOS, Linux): kopiert dieses Paket in den Benutzerordner und legt einen Starter
# auf den Schreibtisch. Braucht keine Administratorrechte. Eine vorhandene Konfiguration bleibt erhalten,
# weil sie nicht im Programmordner liegt.
set -eu
quelle="$(cd "$(dirname "$0")" && pwd)"
ziel="${WERKBANK_ZIEL:-$HOME/Applications/BPMN-Werkbank}"
if ! command -v node >/dev/null 2>&1 && ! command -v python3 >/dev/null 2>&1; then
  echo "Weder Node.js noch Python 3 gefunden. Bitte eines von beiden installieren und erneut starten."; exit 1
fi
if [ "$quelle" != "$ziel" ]; then
  rm -rf "$ziel"; mkdir -p "$ziel"
  cp -R "$quelle"/. "$ziel"/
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
