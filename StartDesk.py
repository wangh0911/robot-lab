from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
import webbrowser
class Lab(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,".mjs":"text/javascript",".js":"text/javascript",".css":"text/css"}
    def do_GET(self):
        if self.path=="/api/status":
            self.send_response(200)
            self.send_header("Content-Type","application/json")
            self.end_headers()
            self.wfile.write(b"{}")
        else:
            super().do_GET()
with ThreadingHTTPServer(("127.0.0.1",0),partial(Lab,directory=str(Path(__file__).resolve().parent/"web"))) as server:
    url="http://127.0.0.1:%d/drive12.html"%server.server_port
    print(url,flush=True)
    webbrowser.open(url)
    server.serve_forever()
