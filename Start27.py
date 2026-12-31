"""Open only the SIM 27 software lab. No actuation, cloud credentials or extra dependencies."""
import argparse
import webbrowser

import server


class LocalDesk(server.Handler):
    def do_POST(self):
        if self.path not in ("/api/listen", "/api/map"):
            return self.reply({}, 404)
        super().do_POST()


def main():
    parser = argparse.ArgumentParser(description="小砾混合结构实验室 P6")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--cpu", action="store_true", help="软件三维绘制")
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    # Never load a user's cloud configuration in a standalone review.
    server.config = lambda: {}
    try:
        http = server.LabServer(("127.0.0.1", args.port), LocalDesk)
    except OSError:
        http = server.LabServer(("127.0.0.1", 0), LocalDesk)
    with http:
        url = f"http://127.0.0.1:{http.server_port}/lab27.html" + ("?cpu=1" if args.cpu else "")
        print(url, flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
