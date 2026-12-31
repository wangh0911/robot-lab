"""Replay the virtual board I/O on a Cortex-M4 and compare every exported register."""

import sys
import json
import struct
import subprocess
from pathlib import Path

from elftools.elf.elffile import ELFFile
from unicorn import UC_ARCH_ARM, UC_MODE_MCLASS, UC_MODE_THUMB, Uc
from unicorn.arm_const import (
    UC_ARM_REG_LR,
    UC_ARM_REG_PC,
    UC_ARM_REG_SP,
    UC_CPU_ARM_CORTEX_M4,
)

root = Path(__file__).resolve().parents[1]
cpu = Uc(UC_ARCH_ARM, UC_MODE_THUMB | UC_MODE_MCLASS)
cpu.ctl_set_cpu_model(UC_CPU_ARM_CORTEX_M4)
cpu.mem_map(0x08000000, 65536)
cpu.mem_map(0x20000000, 32768)
with (root / "firmware" / "arm-sim.elf").open("rb") as f:
    elf = ELFFile(f)
    for sec in elf.iter_sections():
        if sec["sh_flags"] & 2 and sec["sh_type"] != "SHT_NOBITS" and sec.data_size:
            cpu.mem_write(sec["sh_addr"], sec.data())
    sym = {
        s.name: s["st_value"] for s in elf.get_section_by_name(".symtab").iter_symbols()
    }

raw = subprocess.check_output(["node", "tools/mcu-trace.mjs", *sys.argv[1:]], cwd=root)
rows = json.loads(raw.splitlines()[-1])
stop = 0x0800FFF0
cycles = 0
for i, row in enumerate(rows):
    packet = bytes(row["bytes"])
    if len(packet) > 30:
        raise ValueError("Oversize packet")
    if packet:
        cpu.mem_write(sym["serial_input"], packet)
    args = [row["op"], len(packet), *row["args"]]
    cpu.mem_write(sym["inputs"], struct.pack("<8i", *args, *([0] * (8 - len(args)))))
    cpu.reg_write(UC_ARM_REG_SP, 0x20008000 - 8)
    cpu.reg_write(UC_ARM_REG_LR, stop | 1)
    cpu.emu_start(sym["replay"] | 1, stop, count=100000)
    if cpu.reg_read(UC_ARM_REG_PC) != stop:
        raise RuntimeError(f"ARM failed to return at operation {i}")
    actual = struct.unpack("<29i", cpu.mem_read(sym["outputs"], 116))
    if list(actual) != row["expected"]:
        raise AssertionError((i, row, actual))
    cycles += row["op"] == 1
if not cycles:
    raise RuntimeError("Empty trace")
print(
    f"Cortex-M4 / WebAssembly match: {cycles} cycles and {len(rows) - cycles} halt/reset calls, "
    f"{len(rows) * 29} values checked (status + 28 registers per call)."
)
