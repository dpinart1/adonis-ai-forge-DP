#!/usr/bin/env bash
# Firmen-KI ueber einen Power-Automate-Flow fuer diesen Rechner einrichten (macOS, Linux).
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo "Die Anbindung eines Flows braucht Node.js 20 oder neuer."; exit 1; fi
node server/einrichten.mjs flow
