#!/usr/bin/env bash
# Betriebsart home fuer diesen Rechner einrichten (macOS, Linux). Nur auf DP Home ausfuehren.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo "Die Betriebsart home braucht Node.js 20 oder neuer."; exit 1; fi
node server/einrichten.mjs
