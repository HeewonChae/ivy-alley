# 고친 빌드가 새로고침에 바로 보이도록, 브라우저가 쓰기 전에 늘 서버에 묻게 한다.
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from sys import argv


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


port = int(argv[1]) if len(argv) > 1 else 4737
ThreadingHTTPServer(("", port), partial(Handler, directory="public")).serve_forever()
