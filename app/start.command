#!/usr/bin/env bash
# BPMN-Werkbank starten (macOS, Linux). Doppelklick oder: bash start.command
# Nimmt Node.js, sonst Python. Es wird nichts am System veraendert.
set -u
cd "$(dirname "$0")"
PORT="${PORT:-4780}"
export PORT

if [ ! -f dist/index.html ]; then
  if command -v npm >/dev/null 2>&1; then
    echo "Erster Start: Paket wird gebaut ..."
    npm install --no-fund --no-audit && npm run build || { echo "Bau fehlgeschlagen."; exit 1; }
  else
    echo "dist/ fehlt und Node.js ist nicht installiert. Bitte das fertige Paket verwenden oder Node.js installieren."
    exit 1
  fi
fi

oeffne() { sleep 1; (command -v open >/dev/null && open "$1") || (command -v xdg-open >/dev/null && xdg-open "$1") || true; }
oeffne "http://127.0.0.1:$PORT" >/dev/null 2>&1 &

if command -v node >/dev/null 2>&1; then exec node server/server.mjs
elif command -v python3 >/dev/null 2>&1; then exec python3 server/server.py
else echo "Weder Node.js noch Python 3 gefunden."; exit 1
fi
