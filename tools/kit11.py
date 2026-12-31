"""Offline, loopback-only SIM 11 kit. Do not bundle serial tools or credentials."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
files = ["web/" + f for f in """
drive11.html drive11.css bench09.css drive11.mjs desk11.mjs stage11.mjs
spec15.mjs plates15.mjs model.mjs physics.mjs software.mjs sim.mjs mcu.mjs hardware.mjs slam.mjs
grid-path.mjs controller-wasm.mjs vendor/three.module.min.js vendor/RoundedBoxGeometry.js
vendor/rapier.mjs vendor/RAPIER-LICENSE.txt vendor/THREE-LICENSE.txt
""".split()]
files += [
    "docs/SIM11双履带试验.md",
    "docs/SIM11工况汇总.csv",
    "docs/SIM11默认三组轨迹.csv",
    "tests/drive11.test.mjs",
    "tools/trace11.mjs",
]
destination = root / "output/SIM11-Tracks.zip"
destination.parent.mkdir(exist_ok=True)
with ZipFile(destination,"w",ZIP_DEFLATED) as z:
    for key in files:
        if key == "web/drive11.html":
            page=(root/key).read_text(encoding="utf-8")
            head=page.index('<header>')
            tail=page.index('</header>')
            z.writestr(key,page[:head]+"""<header><div class="wrap row"><span class="brand">◈　小砾　/　SIM 11</span>
            <button id="save" disabled>导出三组 CSV ↓</button></div>"""+page[tail:])
        else:
            z.write(root/key,key)
    z.writestr("StartDesk.cmd","@echo off\r\ncd /d \"%~dp0\"\r\npython StartDesk.py\r\npause\r\n")
    z.writestr("StartDesk.py",'''from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
import webbrowser
SimpleHTTPRequestHandler.extensions_map.update({".mjs":"text/javascript",".js":"text/javascript",".css":"text/css"})
with ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parent/"web"))) as server:
    url="http://127.0.0.1:%d/drive11.html"%server.server_port
    print(url,flush=True)
    webbrowser.open(url)
    server.serve_forever()
''')
    z.writestr("START-HERE.txt","小砾 SIM 11 · 双履带直线试验。解压后双击 StartDesk.cmd。需要 Python 3。纯软件运行，无需连接开发板。操作和试验结果见 docs 文件夹。".encode("utf-8-sig"))
with ZipFile(destination) as z:
    assert z.testzip() is None
    for key in files:
        if key!="web/drive11.html":
            assert z.read(key)==(root/key).read_bytes()
    print(destination,len(z.namelist()),"files")
