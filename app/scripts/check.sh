#!/usr/bin/env bash
# Gesamtpruefung PAVO. Aufruf im Ordner app: bash scripts/check.sh
# Rot bei: Typfehler, schemawidrigem BPMN, abweichenden Sprachschluesseln, Farbwert ausserhalb der Tokens, Baufehler, Agentenpaket ausserhalb der Grenzen,
# Auslieferungspaket, das ohne Installation nicht startet, Abnahmefehler (Enterprise auf beiden Servern, Home mit Stellvertreter-Modell).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "1/9 Typpruefung";           npx tsc --noEmit
echo "2/9 Sprachdateien";         node scripts/i18n-check.mjs
echo "3/9 Farbwerte nur in Tokens"
if grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(' src/*.ts src/*.css index.html; then
  echo "Farbwert ausserhalb von design-tokens.json gefunden" >&2; exit 1
fi
# Der Bau kommt vor den Tests: Rechenkern (server/kern.mjs) und dist/ werden von Tests und Installationsprobe gebraucht
echo "4/9 Bau";                   npx vite build --logLevel warn; node scripts/kern-bau.mjs
echo "5/9 Tests Pruefung und Generator"; npx vitest run --reporter=dot 2>&1 | tail -4
echo "6/9 Erzeugtes BPMN gegen das BPMN-2.0-Schema"
if command -v xmllint >/dev/null; then
  for f in tests/ausgabe/erzeugt/*.bpmn; do xmllint --noout --schema tests/xsd/BPMN20.xsd "$f" 2>&1 | tail -3; done
else
  echo "AUSGELASSEN: Schemapruefung (xmllint ist nicht installiert)"
fi
echo "7/9 Agentenpaket";        node scripts/agent-paket.mjs
echo "8/9 Auslieferungspaket";   node scripts/paket.mjs
echo "9/9 Abnahme im Browser"
if node -e "require('playwright')" 2>/dev/null; then
  node tests/e2e.mjs node
  if command -v python3 >/dev/null; then node tests/e2e.mjs python; else echo "AUSGELASSEN: Python-Server (python3 fehlt)"; fi
  node tests/e2e-home.mjs
else
  echo "AUSGELASSEN: Abnahme im Browser (Playwright ist nicht installiert)"
fi
echo "check: gruen"
