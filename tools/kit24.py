"""Package only reviewed offline inputs and signed-off software evidence, with a local launch helper."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import csv
import os
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / "sim24"))
from kitfiles import base, book, guide, inputs, manifest, report
from verify import run

def build():
    run()
    dest = base / "output" / "SIM24-XL650.zip"
    files = inputs()
    with (base / manifest).open(encoding="utf-8-sig") as f:
        _, *evidence = csv.reader(f)
    assert files == sorted(row[0] for row in evidence)
    files.append(manifest)
    assert not any(x.endswith((".exe", ".bin", ".pfx", ".key")) for x in files)
    assert all(not (base / x).is_symlink() for x in files)
    # Preserve navigation in the historical interface without packaging a serial control surface.
    stub = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>小砾 · 软件评审</title><link rel="stylesheet" href="lab24.css">
    <main class="wrap"><h1>小砾 SIM 24</h1><p>离线评审包只含仿真。历史单电机串口台架未打包。</p>
    <p><a href="lab24.html">整机耐久验证</a>　<a href="lab24.html#recovery">断电复位演练</a>　<a href="drive11.html">双电机仿真</a></p></main></html>"""
    launch = ('@echo off\r\ncd /d "%~dp0"\r\npython -X utf8 StartDesk.py %*\r\n'
              'if errorlevel 1 pause\r\n')
    start = f"""小砾 XL650   /   SIM 24   /   P3.1 + T9
仅供软件评审。未采购，未烧录，未放行接线或生产。

1　完整解压。Windows 双击 StartDesk.cmd，需要 Python 3.10 或更高版本。
2　显卡或浏览器不支持 WebGL 时请用 StartCPU.cmd。浏览器会自动打开本机页面。
3　点击“P3 整机”“抓取复测”和“T9 就地耗能”。再看“失电防坠”“量测复核”和“断电复位”。单击“视觉配送”进入虚拟房间。
　 “公差配组”可查看建议读数和关联量。“磨损维护”可比较量测误差与换件费用。
　 “国内采购”可查境内进口件和订单门槛。每个型号的交期和小额成交条件待核。
　 “回灌保护”可选三轮试验、器件与故障。“国内采购”可比较换型费用。安全、功能与性能优先，等效时选总成本较低者，不设总价上限。
4　保持控制台运行，结束时按 Ctrl+C。此启动器仅监听 127.0.0.1，不使用云端配置。
5　离线核验原始包可运行 python -X utf8 tools/sim24/verify.py。请在副本中复算与改价。

评审手册　{guide}
图文报告　{report}
预算、称重与选配　{book}
进口件境内渠道　docs/SIM24/imports.csv
渠道规则　docs/SIM24/vendor-orders.csv
独立复演　python -X utf8 tools/sim24/recheck.py --short　需要 Node.js
P3 数字样机　docs/SIM24/BR/damper/tube/XL650-24D-P3.step
历史总装　docs/SIM24/XL650-24C.step
T6 试验目录　docs/SIM24/stable　含背面镜像定位图、试验用料和 310 组记录。替换差额另核。
T7 试验目录　docs/SIM24/triple　含 380 组记录和等效类。四路信号在 docs/SIM24/observer。
独立试验板 T4、T5、T6、T7 使用相同内部项目名。请分别查看，不得覆盖主表或用于制板。
三板项目　docs/SIM24/control、dist、power 中的 .kicad_pro
复查目录　docs/SIM24/manifest.csv
风险条件　docs/SIM24/risks.csv
P3.1 为当前模拟试配。T9 只用于仿真，未集成于实物主板。历史图纸、对照试验与旧版锁舌不能混用。
"""
    other = {"StartDesk.cmd": launch.encode("ascii"),
             "StartCPU.cmd": launch.replace("StartDesk.py", "StartDesk.py --cpu").encode("ascii"),
             "START-HERE.txt": start.encode("utf-8-sig"),
             "web/bench09.html": stub.encode(), "web/bench10.html": stub.encode()}
    temp = dest.with_suffix(".building")
    with ZipFile(temp, "w", ZIP_DEFLATED, compresslevel=6) as kit:
        for n in files:
            kit.write(base / n, n)
        for key,value in other.items():
            kit.writestr(key,value)
    with ZipFile(temp) as kit:
        assert kit.testzip() is None
        assert len(set(kit.namelist())) == len(kit.namelist()) == len(files)+len(other)
        for n, _, expected in evidence:
            assert sha256(kit.read(n)).hexdigest() == expected, n
        assert kit.read(manifest) == (base / manifest).read_bytes()
    os.replace(temp, dest)
    text = sha256(dest.read_bytes()).hexdigest() + "  " + dest.name
    dest.with_suffix(".zip.sha256").write_text(text+"\n", encoding="ascii")
    print(dest, len(files)+len(other), dest.stat().st_size, text)

if __name__ == "__main__":
    build()
