"""Ausweichserver der BPMN-Werkbank fuer Rechner ohne Node.js.

Liefert dasselbe gebaute Paket aus dist/ aus wie server.mjs. Nur Standardbibliothek,
kein pip, keine virtuelle Umgebung. Bindet ausschliesslich an 127.0.0.1.
"""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent / "dist"
KOPFZEILEN = {
    "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    "connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
}


class Abruf(SimpleHTTPRequestHandler):
    # .js muss als JavaScript ausgeliefert werden, sonst laedt der Browser das Modul nicht
    # (die Windows-Registrierung meldet dafuer gelegentlich text/plain).
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json"}

    def end_headers(self):
        for name, wert in KOPFZEILEN.items():
            self.send_header(name, wert)
        super().end_headers()

    def do_GET(self):
        # Der Python-Server ist die Rueckfallebene ohne Sprachmodell: immer Betriebsart enterprise.
        if self.path.split("?")[0] == "/api/status":
            inhalt = b'{"modus":"enterprise","server":"python","api":false,"modell":null,"n8n":null,"konfigFehler":[]}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(inhalt)))
            self.end_headers()
            self.wfile.write(inhalt)
            return
        super().do_GET()

    def list_directory(self, path):  # keine Verzeichnislisten
        self.send_error(404, "Nicht gefunden")
        return None

    def log_message(self, *args):  # ruhige Konsole
        pass


def main() -> int:
    port = int(os.environ.get("PORT", "4780"))
    if not (WURZEL / "index.html").is_file():
        print('dist/ fehlt. Das Paket muss einmal mit "npm run build" gebaut worden sein.', file=sys.stderr)
        return 1
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), partial(Abruf, directory=str(WURZEL)))
    except OSError:
        print(f"Port {port} ist belegt. Anderen Port waehlen: PORT=4781", file=sys.stderr)
        return 1
    print(f"BPMN-Werkbank laeuft: http://127.0.0.1:{port}  (Beenden mit Strg+C)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
