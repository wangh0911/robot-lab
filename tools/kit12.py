"""SIM 12 software lab. Explicit asset list, no real serial, camera, speech service or cloud configuration."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import re

root = Path(__file__).resolve().parents[1]
files = ["web/"+n for n in """
app.mjs bench.css bench09.css board08.mjs controller-wasm.mjs delivery.mjs desk11.mjs
desk12.mjs diagram08.mjs drive11.css drive11.html drive11.mjs drive12.css drive12.html
electronics.css electronics.mjs grid-path.mjs hardware.css hardware.mjs index.html
instruments.mjs lab.css loads.mjs map.mjs mapping.css mcu.mjs model.mjs motion12.mjs
physics.mjs report12.mjs room.mjs stock.mjs sensor.mjs sim.mjs slam.mjs software.mjs stage11.mjs
studio.css task.mjs twin.mjs vision-weights.mjs vision.mjs wiring.css wiring.html wiring.mjs
vendor/three.module.min.js vendor/RoundedBoxGeometry.js vendor/rapier.mjs
vendor/RAPIER-LICENSE.txt vendor/THREE-LICENSE.txt
""".split()]
files += ["tests/motion12.test.mjs","tools/trace12.mjs"] + [
    "docs/SIM12"+s for s in ["精准运动指南.md","八字轨迹.csv","路线汇总.csv","导航汇总.csv","动态导航.csv"]
]
files += ["web/"+f for f in ("assembly15.html","assembly15.css","assembly15.mjs","design15.mjs","spec15.mjs","plates15.mjs")]
files += ["web/"+f for f in ("test16.html","test16.css","test16.mjs","power16.mjs","rig16.mjs","scene16.mjs","report16.mjs")]
files += ["web/"+f for f in ("review17.html","review17.css","review17.mjs","spec17.mjs","model17.mjs","compare17.mjs")]
files += ["web/"+f for f in ("lab18.html","lab18.css","lab18.mjs","structure18.mjs","profile18.mjs","sweep18.mjs","data18.mjs")]
files += ["web/"+f for f in ("lab19.html","lab19.mjs","engineering19.mjs")]
files += ["web/sim19/"+k+".mjs" for k in ("A01","G01","T06","assembly","results","harness","sweep","audit")]
files += ["web/"+n for n in ("lab20.html","lab20.mjs","model20.mjs","profile20.mjs")]
files += ["web/sim20/"+n+".mjs" for n in ("balance","air","data","cad","frame")]
files += ["web/"+n for n in ("lab21.html","lab21.mjs","model21.mjs","profile21.mjs")]
files += ["web/sim21/"+n+".mjs" for n in ("balance","air","data","cad","frame")]
files += ["web/"+n for n in ("lab22.html","lab22.mjs","model22.mjs","profile22.mjs")]
files += ["web/sim22/"+n+".mjs" for n in ("balance","air","data","cad","frame")]
dest = root/"output/SIM12-Motion.zip"
dest.parent.mkdir(exist_ok=True)
with ZipFile(dest, "w", ZIP_DEFLATED) as z:
    for f in files:
        data=(root/f).read_bytes()
        if f in ["web/index.html","web/drive11.html","web/home13.html"]:
            txt=data.decode("utf8")
            txt=re.sub(r'<a (?:id="dispatchLink" )?href="dispatch14.html">视觉配送</a>', '',txt)
            txt=re.sub(r'<h3>SIM 14 · 全屋视觉配送</h3>\s*<p>[^<]*</p>', '',txt)
            txt=txt.replace("SIM 14","SIM 13")
            txt=re.sub(r'<a id="homeLink"[^>]*>全屋导航</a>', '', txt)
            txt=re.sub(r'<h3>SIM 13 · 全屋导航</h3>\s*<p>[^<]*</p>', '', txt)
            txt=txt.replace("SIM 13", "SIM 12")
            txt=re.sub(r'<a href="bench10.html"[^>]*>单电机(?:台架)?</a\s*>','',txt)
            if 'bench10.html' in txt:raise ValueError("Check serial link")
            data=txt.encode("utf8")
        z.writestr(f,data)
    z.writestr("StartDesk.cmd",'@echo off\r\ncd /d "%~dp0"\r\npython StartDesk.py\r\npause\r\n')
    z.writestr("StartDesk.py",'''from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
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
''')
    z.writestr("START-HERE.txt","完整解压后双击 StartDesk.cmd，需要 Python 3。查看 docs 下的操作说明和仿真数据。点击进入房间导航可测试地图目标、避障与本地文字口令。仅软件试验，独立包未包含云服务、语音模型或实板工具。".encode("utf-8-sig"))
with ZipFile(dest) as z:
    assert z.testzip() is None
    for f in files:
        if f not in ("web/index.html","web/drive11.html","web/home13.html"):
            assert z.read(f)==(root/f).read_bytes()
    print(dest, len(z.namelist()), "files")
