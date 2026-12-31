"""Merge and check both images. No serial access or flash operation."""

from pathlib import Path
import subprocess
import hashlib
import sys
import os
import struct

here = Path(__file__).resolve().parent
home = Path(os.environ.get("PLATFORMIO_CORE_DIR", Path.home() / ".platformio"))
packages = home / "packages"
tool = packages / "tool-esptoolpy" / "esptool.py"
out = here / "dist"
out.mkdir(exist_ok=True)
manifest = []


def esptool(*args):
    return subprocess.check_output(
        [sys.executable, str(tool), "--chip", "esp32s3", *map(str, args)], text=True
    )


for env in ["inspect", "motor"]:
    work = here / ".pio" / "build" / env
    dest = out / ("XL10-" + env.upper() + "-S3-8MB-0x0.bin")
    segments = [
        (0, work / "bootloader.bin"),
        (0x8000, work / "partitions.bin"),
        (
            0xE000,
            packages
            / "framework-arduinoespressif32"
            / "tools"
            / "partitions"
            / "boot_app0.bin",
        ),
        (0x10000, work / "firmware.bin"),
    ]
    for index in [0, 3]:
        f = segments[index][1]
        data = f.read_bytes()
        if (
            data[0] != 0xE9
            or struct.unpack_from("<H", data, 12)[0] != 9
            or data[3] >> 4 != 3
        ):
            raise ValueError(f"Expected an ESP32-S3 8 MB image: {f}")
        if esptool("image_info", f).count("(valid)") < 2:
            raise ValueError(f"Invalid image checksum/digest {f}")
    part = (work / "partitions.bin").read_bytes()
    magic, kind, subtype, start, size = struct.unpack_from("<HBBII", part, 64)
    if (magic, kind, subtype, start) != (0x50AA, 0, 16, 0x10000) or segments[3][
        1
    ].stat().st_size > size:
        raise ValueError("Bad OTA_0 layout")
    print(
        esptool(
            "merge_bin", "-o", dest, *[v for off, f in segments for v in [hex(off), f]]
        ).strip()
    )
    raw = dest.read_bytes()
    for offset, source in segments:
        data = source.read_bytes()
        if raw[offset : offset + len(data)] != data:
            raise ValueError("Segment mismatch: " + str(source))
    manifest.append(hashlib.sha256(raw).hexdigest() + "  " + dest.name)
if manifest[0][:64] == manifest[1][:64]:
    raise ValueError("Expected separate motor and inspection builds")
(out / "SHA256SUMS.txt").write_text("\n".join(manifest) + "\n", encoding="ascii")
print(*manifest, sep="\n")
