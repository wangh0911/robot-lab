from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
import webbrowser
SimpleHTTPRequestHandler.extensions_map.update({".mjs":"text/javascript",".js":"text/javascript",".css":"text/css"})
with ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parent/"web"))) as server:
    url="http://127.0.0.1:%d/drive11.html"%server.server_port
    print(url,flush=True)
    webbrowser.open(url)
    server.serve_forever()
