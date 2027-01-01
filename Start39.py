"""Windows launcher for the local Node 24 simulation service."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import time
from urllib.request import urlopen
import webbrowser


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--cpu", action="store_true")
    args.add_argument("--no-browser", action="store_true")
    opts = args.parse_args()
    os.chdir(Path(__file__).parent)
    port = int(os.environ.get("PORT39", "8802"))
    base = f"http://127.0.0.1:{port}/"
    url = base + "lab39.html" + ("?cpu=1" if opts.cpu else "")

    def running():
        try:
            with urlopen(base + "api37/status", timeout=2) as response:
                return b'"mode":' in response.read(1024)
        except OSError:
            return False

    if running():
        if not opts.no_browser:
            webbrowser.open(url)
        print(url)
        return
    try:
        child = subprocess.Popen(["node", "Start39.mjs"])
    except FileNotFoundError:
        sys.exit("需要先安装 Node.js 24。")
    try:
        for _ in range(80):
            if child.poll() is not None:
                sys.exit(child.returncode)
            if running():
                if not opts.no_browser:
                    webbrowser.open(url)
                break
            time.sleep(0.15)
        sys.exit(child.wait())
    except KeyboardInterrupt:
        try:
            child.wait(timeout=4)
        except subprocess.TimeoutExpired:
            child.terminate()


if __name__ == "__main__":
    main()