"""Run the just-built zip in an empty directory, isolated from the source checkout."""
import hashlib
import json
import os
import re
import sys
import tempfile
import subprocess
from pathlib import Path
from zipfile import ZipFile
from urllib.request import urlopen
from urllib.parse import urlparse,urljoin
from kitfiles import base, manifest


def check(path, run_browser=True, run_node=True):
    checkfile = path.with_suffix(".zip.sha256")
    assert hashlib.sha256(path.read_bytes()).hexdigest() == checkfile.read_text().split()[0]
    with tempfile.TemporaryDirectory(prefix="XL650-") as tmp:
        local = Path(tmp).resolve()
        with ZipFile(path) as kit:
            for n in kit.namelist():
                assert (local / n).resolve().is_relative_to(local)
            kit.extractall(local)
        exe = [sys.executable, "-X", "utf8"]
        verify = exe + ["tools/sim24/verify.py"]
        subprocess.run(verify,cwd=local,check=True)
        # Tamper with a disposable copy. Must not save a modified file to the user's checkout.
        case = local / "docs/SIM24/cash.csv"
        data = case.read_bytes()
        case.write_bytes(data + b" ")
        fault = subprocess.run(verify,cwd=local,capture_output=True,text=True,encoding="utf-8")
        assert fault.returncode != 0 and "cash.csv" in fault.stderr
        case.write_bytes(data)
        assert (local / manifest).read_bytes() == (base / manifest).read_bytes()
        print("Checksum fault on copied cost table detected",flush=True)
        # Recompute in a disposable extraction with only the Python standard library.
        # The cumulative mission spectrum is an input, not a substitute for a fresh replay.
        names=("bands","W35-gauge","fit-plan","fit-links","C02-pack","C02-exchange")
        original={n:(local/f"docs/SIM24/{n}.csv").read_bytes()for n in names}
        for script in ("metrology","fitplan","exchange"):
            subprocess.run(exe+["-S",f"tools/sim24/{script}.py"],cwd=local,timeout=80,check=True,
                           stdout=subprocess.DEVNULL)
        for n,data in original.items():
            assert data==(local/f"docs/SIM24/{n}.csv").read_bytes(),n
        print("Rebuilt 6 measurement and maintenance tables byte for byte",flush=True)
        if run_node:
            subprocess.run(["node","--test","tests/lab24.test.mjs"],cwd=local,check=True,timeout=120)
        server = subprocess.Popen(exe+["-u","StartDesk.py","--port","0","--no-browser"],
            cwd=local,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,encoding='utf8')
        try:
            url = server.stdout.readline().strip()
            assert re.fullmatch(r"http://127\.0\.0\.1:\d+/lab24\.html",url),url
            data = json.load(urlopen(urljoin(url,"api/status"),timeout=8))
            assert not (data["tts"] or data["chat"] or data["asr"])
            files = list((local/"web").rglob("*"))
            n=0
            for p in files:
                if not p.is_file() or p.suffix not in (".html",".css",".js",".mjs"):continue
                relative = p.relative_to(local/"web").as_posix()
                endpoint = urljoin(url,relative)
                with urlopen(endpoint, timeout=20) as page:
                    buf=page.read()
                assert buf == p.read_bytes(),relative
                n+=1
                if p.suffix==".html":
                    refs=re.findall(r'(?:href|src)="([^"]+)"',buf.decode("utf-8-sig"))
                else:
                    refs=re.findall(r"""(?:from\s*|import\s*\(?\s*)['"](\.{1,2}/[^'"]+)['"]""",buf.decode("utf-8-sig"))
                for ref in refs:
                    dest=urlparse(urljoin(endpoint,ref))
                    if dest.netloc!=urlparse(url).netloc:continue
                    rel=dest.path.lstrip("/") or "index.html"
                    assert (local/"web"/rel).is_file(),(relative,ref)
            print("Isolated local server:",n,"assets and local references checked",flush=True)
            if run_browser:
                env=dict(os.environ,LAB_URL=url)
                env.pop("SIM24_SHOTS",None)
                env.pop("SIM24_CPU",None)
                subprocess.run(["node",str(base/"tests/lab24-ui.mjs")],cwd=local,check=True,timeout=420,env=env)
        finally:
            server.terminate()
            server.wait(timeout=15)
    print("Packaged launch + checks passed",flush=True)


if __name__=="__main__":
    if not __debug__:raise SystemExit("Run without -O")
    check(base/"output/SIM24-XL650.zip","--no-browser" not in sys.argv,"--no-node" not in sys.argv)
