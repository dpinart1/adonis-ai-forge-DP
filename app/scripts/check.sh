#!/usr/bin/env bash
# Gesamtpruefung der BPMN-Werkbank. Aufruf im Ordner app: bash scripts/check.sh
# Rot bei: Typfehler, abweichenden Sprachschluesseln, Farbwert ausserhalb der Tokens, Baufehler, Abnahmefehler.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "1/5 Typpruefung";           npx tsc --noEmit
echo "2/5 Sprachdateien";         node scripts/i18n-check.mjs
echo "3/5 Farbwerte nur in Tokens"
if grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(' src/*.ts src/*.css index.html; then
  echo "Farbwert ausserhalb von design-tokens.json gefunden" >&2; exit 1
fi
echo "4/5 Bau";                   npx vite build --logLevel warn
echo "5/5 Abnahme im Browser"
if node -e "require('playwright')" 2>/dev/null; then
  node tests/e2e.mjs node
  if command -v python3 >/dev/null; then node tests/e2e.mjs python; else echo "AUSGELASSEN: Python-Server (python3 fehlt)"; fi
else
  echo "AUSGELASSEN: Abnahme im Browser (Playwright ist nicht installiert)"
fi
echo "check: gruen"
