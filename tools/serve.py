"""Локальный сервер для проверки сайта (без кэширования).
Запуск:  python tools/serve.py  → http://localhost:8790
"""
import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8790


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


http.server.ThreadingHTTPServer(
    ("", PORT), functools.partial(NoCacheHandler, directory=ROOT)
).serve_forever()
