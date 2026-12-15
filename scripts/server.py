"""Server locale per le prove: come http.server, ma con le richieste Range che PMTiles richiede.

Uso: python3 scripts/server.py [porta]
"""
import functools, http.server, pathlib, re, sys

RADICE = pathlib.Path(__file__).resolve().parent.parent


class ConRange(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        intervallo = re.fullmatch(r"bytes=(\d+)-(\d+)", self.headers.get("Range", ""))
        percorso = pathlib.Path(self.translate_path(self.path))
        if not intervallo or not percorso.is_file():
            return super().do_GET()
        dimensione = percorso.stat().st_size
        inizio, fine = int(intervallo[1]), min(int(intervallo[2]), dimensione - 1)
        with percorso.open("rb") as f:
            f.seek(inizio)
            corpo = f.read(fine - inizio + 1)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(str(percorso)))
        self.send_header("Content-Range", f"bytes {inizio}-{fine}/{dimensione}")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)


porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
http.server.ThreadingHTTPServer(("127.0.0.1", porta), functools.partial(ConRange, directory=str(RADICE))).serve_forever()
