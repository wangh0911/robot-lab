"""Produce a standalone SIM 10 kit from an explicit list, without private lab files."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import sys, subprocess

here = Path(__file__).resolve().parent
root = here.parents[1]
subprocess.run(
    [sys.executable, "-X", "utf8", str(here / "flash.py"), "--check"], check=True
)
paths = ["firmware/board08.h", "output/pdf/SIM09-M1.pdf", "tests/sim10.test.mjs","docs/SIM10软件对照.csv"]
paths += [
    "web/" + name
    for name in [
        "bench10.html",
        "bench09.css", "speed10.css", "compare10.mjs", "runs10.mjs",
        "bench10.mjs",
        "serial10.mjs",
        "guard10.mjs",
        "mount09.html",
    ]
]
paths += [
    "firmware/sim10/" + name
    for name in [
        "src/guard.h",
        "src/guard.c",
        "src/main.cpp",
        "README.md",
        "Flash.cmd",
        "flash.py",
        "platformio.ini",
        "build_sim.py",
        "pack.py",
        "kit.py",
        "dist/SHA256SUMS.txt",
        "dist/XL10-INSPECT-S3-8MB-0x0.bin",
        "dist/XL10-MOTOR-S3-8MB-0x0.bin",
    ]
]
dest = root / "output" / "SIM10-M1-kit.zip"
with ZipFile(dest, "w", ZIP_DEFLATED) as z:
    for f in paths:
        z.write(root / f, f)
    z.writestr(
        "web/index.html",
        '<meta charset="UTF-8"><meta http-equiv="refresh" content="0;url=bench10.html"><a href="bench10.html">SIM 10</a>',
    )
    z.writestr(
        "StartDesk.cmd",
        '@echo off\r\ncd /d "%~dp0"\r\npython StartDesk.py\r\npause\r\n',
    )
    z.writestr(
        "StartDesk.py",
        """from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
import webbrowser
SimpleHTTPRequestHandler.extensions_map.update({".mjs":"text/javascript",".css":"text/css"})

with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parent/'web'))) as server:
    url='http://127.0.0.1:%d/bench10.html'%server.server_port
    print(url, flush=True)
    webbrowser.open(url)
    server.serve_forever()
""",
    )
    z.writestr(
        "START-HERE.txt",
        """小砾 SIM 10　单电机台架
完整解压后先读 firmware/sim10/README.md 和 output/pdf/SIM09-M1.pdf。
StartDesk.cmd 需要 Python 3。默认软件演练，实板串口需桌面 Chrome 或 Edge。
烧录助手在 firmware/sim10/Flash.cmd。先按说明安装工具，断电隔离负载，备份开发板，首刷 INSPECT。
两份合并镜像任选其一，地址 0x0，不要同时写入。实体板尚未实测。
""".encode("utf-8-sig"),
    )
with ZipFile(dest) as z:
    if z.testzip() is not None:
        raise ValueError("archive CRC failed")
    for f in paths:
        if z.read(f) != (root / f).read_bytes():
            raise ValueError(f)
    print(dest, len(z.namelist()), "files")
