import webbrowser
import server
server.config=lambda: {}
class Local(server.Handler):
    def do_POST(self):
        if self.path not in ("/api/listen", "/api/map"):
            return self.reply({},404)
        super().do_POST()
try:
    http=server.ThreadingHTTPServer(("127.0.0.1",8774),Local)
except OSError:
    http=server.ThreadingHTTPServer(("127.0.0.1",0),Local)
with http:
    url="http://127.0.0.1:%d/dispatch14.html"%http.server_port
    print(url,flush=True)
    webbrowser.open(url)
    http.serve_forever()
