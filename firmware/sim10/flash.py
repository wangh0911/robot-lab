"""Explicit, interactive local flashing only. Never auto-select a serial port."""

from pathlib import Path
import hashlib
import subprocess
import sys

here = Path(__file__).resolve().parent


def verify():
    files = {}
    lines = (here / "dist" / "SHA256SUMS.txt").read_text(encoding="ascii").splitlines()
    for mode in ["INSPECT", "MOTOR"]:
        f = here / "dist" / f"XL10-{mode}-S3-8MB-0x0.bin"
        data = f.read_bytes()
        if hashlib.sha256(data).hexdigest() + "  " + f.name not in lines:
            raise SystemExit("文件校验失败 " + f.name)
        for base in (0, 65536):
            if data[base] != 0xE9 or data[base + 12 : base + 14] != b"\x09\x00":
                raise SystemExit("目标型号不符")
        files[mode] = f
        print("校验通过", f.name, len(data), "bytes")
    return files


def main():
    files = verify()
    if sys.argv[1:] == ["--check"]:
        return
    if len(sys.argv) != 1:
        raise SystemExit("仅接受 --check 或交互模式")
    try:
        from serial.tools import list_ports
    except ImportError:
        raise SystemExit("此环境缺少 pyserial。请按说明配置独立 Python 环境。")
    local = here.parents[1] / ".toolchain/pio/packages/tool-esptoolpy/esptool.py"
    tool = (
        [sys.executable, str(local)]
        if local.exists()
        else [sys.executable, "-m", "esptool"]
    )
    ports = {p.device: p.description for p in list_ports.comports()}
    if not ports:
        raise SystemExit("未发现串口。请检查 USB-to-UART 连接和驱动。未写入任何数据。")
    print("请先物理断开电机、动力与外部供电，关闭浏览器串口连接。")
    for device, name in ports.items():
        print(device, name)
    dev = input("输入目标开发板端口名，留空退出 > ").strip()
    if dev not in ports:
        raise SystemExit("未选择有效端口，已退出。")
    mode = (
        input("默认 INSPECT 自检版。已完成自检才可输入 MOTOR > ").strip() or "INSPECT"
    )
    if mode not in files:
        raise SystemExit("版本无效，已退出。")
    confirm = mode + " " + dev
    print(
        "仅读写专用测试板 ESP32-S3-DevKitC-1-N8R8 v1.1。将覆盖引导、分区表、NVS 和程序。请先备份。"
    )
    if (
        input("确认目标正确、动力已断及允许覆盖，请键入 " + confirm + " > ").strip()
        != confirm
    ):
        raise SystemExit("已取消。")
    command = tool + ["--chip", "esp32s3", "--port", dev, "--baud", "460800"]
    r = subprocess.run(
        command + ["flash_id"], capture_output=True, text=True, errors="replace"
    )
    print(r.stdout, r.stderr)
    if (
        r.returncode
        or "Detected flash size: 8MB" not in r.stdout
        or "ESP32-S3" not in r.stdout
    ):
        raise SystemExit("无法确认 8 MB ESP32-S3。未执行写入。")
    subprocess.run(command + ["write_flash", "0x0", str(files[mode])], check=True)
    subprocess.run(command + ["verify_flash", "0x0", str(files[mode])], check=True)
    print("回读一致。保持动力断开，进入 SIM 10 检查自检信号。")


if __name__ == "__main__":
    main()
