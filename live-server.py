#!/usr/bin/env python3
"""Live-reload static server for Cellz.

Serves the project directory on PORT (default 8090) and injects a tiny reload
script into HTML responses. A background thread watches the project's web files
(*.html, *.css, *.js, excluding archive/) and pushes a new token over SSE
(/__livereload); every open page compares the token with the one it was served
and reloads itself. All responses carry no-store headers so the browser never
shows a stale copy after a reload.
"""
import http.server
import os
import queue
import threading
import time
import urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("CELLZ_PORT", "8090"))
WATCH_EXT = (".html", ".htm", ".css", ".js")
SKIP_DIRS = {"archive", "node_modules", ".git", "__pycache__"}

lock = threading.Lock()
clients = []
token = str(int(time.time() * 1000))


def snapshot():
    out = {}
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]
        for fn in filenames:
            if fn.endswith(WATCH_EXT):
                p = os.path.join(dirpath, fn)
                try:
                    st = os.stat(p)
                    out[p] = (st.st_mtime_ns, st.st_size)
                except OSError:
                    pass
    return out


def watcher():
    global token
    prev = snapshot()
    while True:
        time.sleep(0.3)
        cur = snapshot()
        if cur != prev:
            prev = cur
            with lock:
                token = str(int(time.time() * 1000))
                for q in clients:
                    q.put(token)


def inject(html, tok):
    script = (
        "<script>(function(){var me=" + repr(tok) + ";"
        "var es=new EventSource('/__livereload');"
        "es.onmessage=function(e){if(e.data!==me){es.close();location.reload();}};"
        "})();</script>"
    )
    low = html.lower()
    idx = low.rfind("</body>")
    if idx == -1:
        return html + script
    return html[:idx] + script + html[idx:]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/__livereload":
            return self.serve_events()
        if path.endswith("/"):
            path += "index.html"
        fp = os.path.normpath(os.path.join(ROOT, urllib.parse.unquote(path).lstrip("/")))
        if fp.startswith(ROOT + os.sep) and os.path.isfile(fp) and fp.endswith((".html", ".htm")):
            with lock:
                tok = token
            with open(fp, "rb") as f:
                body = inject(f.read().decode("utf-8", "replace"), tok).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        return super().do_GET()

    def serve_events(self):
        q = queue.Queue()
        with lock:
            clients.append(q)
            tok = token
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        try:
            self.wfile.write(("data: " + tok + "\n\n").encode())
            self.wfile.flush()
            while True:
                try:
                    tok = q.get(timeout=15)
                    self.wfile.write(("data: " + tok + "\n\n").encode())
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            with lock:
                if q in clients:
                    clients.remove(q)


def main():
    threading.Thread(target=watcher, daemon=True).start()
    server = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print("cellz live server on http://0.0.0.0:%d (root %s)" % (PORT, ROOT), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
