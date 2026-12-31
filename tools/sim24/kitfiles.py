"""Explicit, local-only input list for the 24 simulator and its regression suite."""
import csv
import json
import re
from pathlib import Path

base = Path(__file__).resolve().parents[2]
report = "output/pdf/XL650-24-review.pdf"
book = "outputs/01a2b2a3-9a89-7db1-8746-1b41fc095e0c/XL650-24.xlsx"
guide = "docs/SIM24耐久性定型.md"
manifest = "docs/SIM24/manifest.csv"


def inputs():
    names = {guide, report, book, "tools/kit24.py", "StartDesk.py", "server.py",
             "package.json", "package-lock.json", "tools/sim19/solid.py",
             "docs/SIM17/AB.csv", "docs/SIM18/assembly.json", "docs/SIM19/spec.json",
             "docs/SIM23/manifest.csv"}
    # Include every dependency of the original hash-checked historical baseline.
    with (base / "docs/SIM23/manifest.csv").open(encoding="utf-8-sig") as f:
        names.update(row[0] for row in list(csv.reader(f))[1:])
    scripts = json.loads((base / "package.json").read_text("utf-8"))["scripts"]
    names.update(re.findall(r"tests/[A-Za-z0-9.-]+\.mjs", " ".join(scripts.values())))
    names.update(k.relative_to(base).as_posix() for k in (base / "tests").glob("lab24*.mjs"))
    for folder in ("web", "tools/sim24", "firmware/sim24", "docs/SIM24", "docs/SIM22/pcb"):
        for p in (base / folder).rglob("*"):
            if not p.is_file() or set(p.parts) & {".pio", "__pycache__", "node_modules"}:
                continue
            name = p.relative_to(base).as_posix()
            if name in (manifest,"web/sim24/progress31.mjs") or p.suffix.lower() in (".pyc", ".pdb", ".bak", ".tmp", ".log"):
                continue
            if folder == "web" and re.fullmatch(r"web/(?:bench|mount|serial|guard|runs|compare|speed)(?:09|10)\.(?:html|mjs|css)", name) and name != "web/bench09.css":
                continue
            if folder == "firmware/sim24" and p.suffix not in (".h", ".cpp", ".ini"):
                continue
            if folder == "tools/sim24" and p.suffix not in (".c", ".py", ".mjs", ".txt"):
                continue
            names.add(name)
    for name in names:
        f = (base / name).resolve()
        if not f.is_relative_to(base) or ".." in Path(name).parts or Path(name).is_absolute():
            raise ValueError(name)
        if any(token in name.lower() for token in ("cloud.local", "state/", "node_modules", ".pio/", "/serial09", "/serial10")):
            raise ValueError(name)
    return sorted(names)
