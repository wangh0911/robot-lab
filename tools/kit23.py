"""SIM 22 offline software lab. No device tools, private maps, cloud settings or speech model."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import re

root = Path(__file__).resolve().parents[1]
files = ["web/"+n for n in """
assembly15.html assembly15.css assembly15.mjs spec15.mjs design15.mjs plates15.mjs
dispatch14.html dispatch14.css desk14.mjs courier14.mjs eye14.mjs
home13.html home-controls.mjs desk13.mjs house13.mjs scene13.mjs example13.mjs home13.css pcm.js
app.mjs bench.css bench09.css board08.mjs controller-wasm.mjs delivery.mjs desk11.mjs
desk12.mjs diagram08.mjs drive11.css drive11.html drive11.mjs drive12.css drive12.html
electronics.css electronics.mjs grid-path.mjs hardware.css hardware.mjs index.html
instruments.mjs lab.css loads.mjs map.mjs mapping.css mcu.mjs model.mjs motion12.mjs
physics.mjs report12.mjs room.mjs stock.mjs sensor.mjs sim.mjs slam.mjs software.mjs stage11.mjs
studio.css task.mjs twin.mjs vision-weights.mjs vision.mjs wiring.css wiring.html wiring.mjs
vendor/three.module.min.js vendor/RoundedBoxGeometry.js vendor/rapier.mjs
vendor/RAPIER-LICENSE.txt vendor/THREE-LICENSE.txt
""".split()]
files += ["tests/courier14.test.mjs","tools/trace14.mjs","docs/sim14-desk.png",
          "docs/SIM14全屋视觉配送指南.md","docs/SIM14配送汇总.csv","docs/SIM14杯子配送逐帧.csv"]
files += ["tests/house13.test.mjs","tools/trace13.mjs","server.py","docs/sim13-desk.png"] + [
    "docs/SIM13"+s for s in ["全屋导航指南.md","跨房间汇总.csv","行人绕行.csv","重新定位.csv","连续导航.csv"]
]
files += ["tests/assembly15.test.mjs","tools/assembly15.mjs","tools/drawing15.mjs","tools/cad15.py","docs/SIM15设计与验证.md",
"docs/SIM15配送汇总.csv","docs/SIM15杯子配送逐帧.csv","docs/sim15-desk.png","docs/sim15-inside.png","docs/sim15-split.png"]
files += ["docs/SIM15/"+n for n in ("XL650.glb","XL650-layout.step","XL650.svg","assembly.json","BOM.csv","loads.csv","envelope.csv")]
files += [f"docs/SIM15/P0{i}.{ext}" for i in range(1,5) for ext in ("step","dxf")]
files += ["web/"+f for f in ("test16.html","test16.css","test16.mjs","power16.mjs","rig16.mjs","scene16.mjs","report16.mjs")]
files += ["docs/SIM16性能与可靠性.md","tools/trace16.mjs","tests/rig16.test.mjs","tests/test16-ui.mjs"]
files += ["docs/SIM16/"+f for f in ("slope.csv","step.csv","brake.csv","turn.csv","grip.csv","cycle.csv","fault.csv","matrix.csv","desk.png","grip.png","step.png","cycle.png")]
files += ["web/"+f for f in ("review17.html","review17.css","review17.mjs","spec17.mjs","model17.mjs","compare17.mjs")]
files += ["docs/SIM17结构评审.md","tools/boundary17.mjs","docs/SIM17/steps.csv","tools/assembly17.mjs","tools/drawing17.mjs","tools/cad17.py","tests/review17-ui.mjs","tests/review17.test.mjs"]
files += ["docs/SIM17/"+n for n in ("XL650-B.glb","XL650-B-layout.step","XL650-B.svg","assembly.json","arm.csv","BOM.csv","bores.csv","checks.csv","hardware.csv","envelope.csv","AB.csv","exploded.png","assembled.png","compare.png","plates.png")]
files += [f"docs/SIM17/B0{i}.{ext}" for i in range(1,7) for ext in ("step","dxf")]
files += ["web/"+f for f in ("lab18.html","lab18.css","lab18.mjs","structure18.mjs","profile18.mjs","sweep18.mjs","data18.mjs")]
files += ["tools/"+f for f in ("trace18.mjs","road18.mjs","assembly18.mjs","scan18.mjs","cad18.py","report18.py")]
files += ["docs/SIM18结构验证.md","tests/lab18.test.mjs","tests/lab18-ui.mjs"]
files += ["docs/SIM18/"+n for n in ("XL650-L.glb","XL650-L-layout.step","assembly.json","arm.csv","BOM.csv","bores.csv","checks.csv","hardware.csv","envelope.csv","板件候选.csv","desk.png","delivery.png","plate.png")]
files += [f"docs/SIM18/{code}.{ext}" for code in ("L01","L02","L03","L04","L05","B06") for ext in ("step","dxf")]
files += ["docs/SIM18/"+rev+n+".csv" for rev in "BL" for n in ("性能","交叠","载荷","导航","配送汇总","杯子配送逐帧","扫掠")]
files += ["web/"+f for f in ("lab19.html","lab19.mjs","engineering19.mjs")]
files += ["web/sim19/"+k+".mjs" for k in ("A01","G01","T06","assembly","results","harness","sweep","audit")]
files += ["docs/SIM19机械设计与验证.md","tests/lab19.test.mjs","tests/lab19-ui.mjs","output/pdf/XL650-19-drawings.pdf"]
files += ["tools/sim19/"+n for n in "design.py solid.py motion.py fea.py audit.py drawings.py calc.mjs requirements.txt".split()]
files += ["docs/SIM19/"+n for n in "XL650-19.step spec.json BOM.csv FEM.csv harness.csv interference.csv sweep-hits.csv sweep.csv drive.csv fits.csv flex.csv thermal.csv mass.csv ligament.csv tension.csv A01.vtu T06.vtu G01.vtu desk.png mass.png arm.png wire.png A01.png T06.png G01.png phone.png".split()]
import json
spec=json.loads((root/"docs/SIM19/spec.json").read_text(encoding="utf8"))
files += ["docs/SIM19/parts/"+k+"."+ext for k,p in spec["parts"].items() if p["make"] for ext in ("step","dxf")]
assert len(set(files))==len(files)
files += ["web/"+n for n in ("lab20.html","lab20.mjs","model20.mjs","profile20.mjs")]
files += ["web/sim20/"+n+".mjs" for n in ("balance","air","data","cad","frame")]
files += ["docs/SIM20设计验证.md","docs/SIM20装配工艺.md","tests/lab20.test.mjs","tests/lab20-ui.mjs"]
files += ["tools/sim20/"+n for n in "design.py pockets.py motion.py audit.py balance.py air.py frame.py release.py road.mjs house.mjs trace.mjs".split()]
files += ["docs/SIM20/"+n for n in "spec.json balance.json XL650-20.step BOM.csv operations.csv mass.csv weights.csv FE.csv sections.csv reactions.csv nodes.csv prototype-hits.csv sweep.csv sweep-hits.csv interference.csv tension.csv ligament.csv harness.csv thermal.csv derating.csv transmission.csv spring.csv road.csv D20杯子配送逐帧.csv D20导航.csv D20配送汇总.csv phases.csv budget.csv wheel.png air.png desk.png courier.png frame.png".split()]
d20=json.loads((root/"docs/SIM20/spec.json").read_text(encoding="utf8"))
files += ["docs/SIM20/parts/"+k+".step" for k,p in d20["parts"].items() if p["make"]]
assert len(files)==len(set(files))
files += ["web/"+n for n in ("lab21.html","lab21.mjs","model21.mjs","profile21.mjs")]
files += ["web/sim21/"+n+".mjs" for n in ("balance","air","data","cad","frame")]
files += ["docs/SIM21设计验证.md","docs/SIM21电路与固件.md","tests/lab21.test.mjs","tests/lab21-ui.mjs","output/pdf/XL650-21-drawings.pdf","tools/kit21.py"]
for folder,patterns in [
    ("tools/sim21",["*.py","*.mjs"]),("firmware/sim21",["*.cpp","platformio.ini","src/*.h","src/*.cpp","dist/*/*.bin"]),
    ("docs/SIM21",["*.json","*.step","*.csv","*.png","parts/*.dxf","parts/*.step"])]:
    for pattern in patterns:
        files.extend(sorted(x.relative_to(root).as_posix() for x in (root/folder).glob(pattern)))
assert len(files)==len(set(files))
assert sum(n.endswith(".dxf") and n.startswith('docs/SIM21/parts/')for n in files)==51
assert sum(n.endswith('.bin') and n.startswith('firmware/sim21/dist/')for n in files)==6
files += ["web/"+n for n in ("lab22.html","lab22.mjs","model22.mjs","profile22.mjs")]
files += ["web/sim22/"+n+".mjs" for n in ("balance","air","data","cad","frame")]
files += ["docs/SIM22验证报告.md","docs/SIM22主板与线束.md","tests/lab22.test.mjs","tests/lab22-ui.mjs","tools/kit22.py"]
for folder,patterns in [
    ("tools/sim22",["*.py","*.mjs","*.c"]),("docs/SIM22",["*.json","*.step","*.csv","*.png","parts/*.dxf","parts/*.step","pcb/*"])]:
    for pattern in patterns:
        files.extend(sorted(x.relative_to(root).as_posix() for x in (root/folder).glob(pattern) if x.is_file()))
assert len(files)==len(set(files))
assert sum(n.endswith(".dxf") and n.startswith('docs/SIM22/parts/')for n in files)==51
files += ["web/"+n for n in ("lab23.html","lab23.mjs","model23.mjs","profile23.mjs")]
files += ["docs/SIM23冻结报告.md","tests/lab23.test.mjs","tests/lab23-ui.mjs","tools/kit23.py"]
for folder,patterns in [("web/sim23",["*.mjs","*.json"]),("tools/sim23",["*.py","*.mjs"]),("docs/SIM23",["**/*"])]:
    for pattern in patterns:
        files.extend(sorted(x.relative_to(root).as_posix() for x in (root/folder).glob(pattern) if x.is_file()))
assert len(files)==len(set(files))
assert sum(n.endswith(".dxf") and n.startswith('docs/SIM23/parts/')for n in files)==53
dest = root/"output/SIM23-XL650.zip"
dest.parent.mkdir(exist_ok=True)
with ZipFile(dest, "w", ZIP_DEFLATED) as z:
    for f in files:
        data=(root/f).read_bytes()
        if f in ["web/index.html","web/drive11.html"]:
            txt=data.decode("utf8")
            txt=re.sub(r'<a href="bench10.html"[^>]*>单电机(?:台架)?</a\s*>','',txt)
            if 'bench10.html' in txt:raise ValueError("Check serial link")
            data=txt.encode("utf8")
        z.writestr(f,data)
    z.writestr("StartDesk.cmd",'@echo off\r\ncd /d "%~dp0"\r\npython StartDesk.py\r\npause\r\n')
    z.writestr("StartDesk.py",'''import webbrowser
import server
server.config=lambda: {}
class Local(server.Handler):
    def do_POST(self):
        if self.path not in ("/api/listen", "/api/map"):
            return self.reply({},404)
        super().do_POST()
try:
    http=server.ThreadingHTTPServer(("127.0.0.1",8783),Local)
except OSError:
    http=server.ThreadingHTTPServer(("127.0.0.1",0),Local)
with http:
    url="http://127.0.0.1:%d/lab23.html"%http.server_port
    print(url,flush=True)
    webbrowser.open(url)
    http.serve_forever()
''')
    z.writestr("START-HERE.txt","解压后双击 StartDesk.cmd，需 Python 3.10+。阅读 docs/SIM23冻结报告.md。机械图、主控和功率板及仿真数据在 docs/SIM23。仅 D23.1 软件冻结。未批准接线、烧录、采购或生产，早期固件仅供历史对照。".encode("utf-8-sig"))
with ZipFile(dest) as z:
    assert z.testzip() is None
    for f in files:
        if f not in ("web/index.html","web/drive11.html"):
            assert z.read(f)==(root/f).read_bytes()
    print(dest, len(z.namelist()), "files")
