#!/usr/bin/env python3
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
import urllib.request, urllib.error

STAGE = Path('/tmp/dex145/stage')
LOCALS = [STAGE, Path('/workspace/recovered-lp-lpa')]
UP = 'https://ultredex.ultredex.workers.dev'
TYPE = {
    '.html':'text/html; charset=utf-8',
    '.js':'text/javascript; charset=utf-8',
    '.css':'text/css; charset=utf-8',
    '.png':'image/png',
    '.svg':'image/svg+xml',
    '.json':'application/json',
    '.gz':'application/gzip',
}

class H(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass
    def do_GET(self):
        path = self.path.split('?',1)[0]
        if path == '/': path = '/index.html'
        if '..' in path:
            self.send_error(400); return
        rel = path.lstrip('/')
        for root in LOCALS:
            local = root / rel
            if local.is_file():
                data = local.read_bytes()
                self.send_response(200)
                self.send_header('Content-Type', TYPE.get(local.suffix, 'application/octet-stream'))
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
        url = UP + self.path
        headers = {
            'User-Agent': self.headers.get('User-Agent') or 'dex145-preview',
            'Accept': self.headers.get('Accept') or '*/*',
        }
        if self.headers.get('Range'):
            headers['Range'] = self.headers.get('Range')
        req = urllib.request.Request(url, headers=headers, method='GET')
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read()
                self.send_response(r.status)
                for k,v in r.headers.items():
                    lk=k.lower()
                    if lk in ('transfer-encoding','content-encoding','connection'): continue
                    self.send_header(k, v)
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(body)
        except urllib.error.HTTPError as e:
            body = e.read()
            self.send_response(e.code)
            self.send_header('Content-Type', e.headers.get('Content-Type','text/plain'))
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            msg = str(e).encode()
            self.send_response(502)
            self.send_header('Content-Type','text/plain')
            self.send_header('Content-Length', str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
    def do_HEAD(self):
        self.do_GET()

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8155), H).serve_forever()
