"""SIM 34 reuses the localhost vision bridge and keeps SIM 31 intact."""
import argparse,webbrowser
from Start31 import Desk,server

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--cpu",action="store_true")
    parser.add_argument("--port",type=int,default=8795)
    args=parser.parse_args()
    server.config=lambda:{}
    try:http=server.LabServer(("127.0.0.1",args.port),Desk)
    except OSError:http=server.LabServer(("127.0.0.1",0),Desk)
    with http:
        url=f"http://127.0.0.1:{http.server_port}/lab34.html"+("?cpu=1" if args.cpu else "")
        print(url,flush=True)
        if not args.no_browser:webbrowser.open(url)
        try:http.serve_forever()
        except KeyboardInterrupt:pass
if __name__=="__main__":main()
