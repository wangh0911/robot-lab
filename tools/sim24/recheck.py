"""Replay the fixed routes without overwriting their original records.

By default compare only. --record writes a check table on complete byte equality.
A failed run retains its outputs under tmp for inspection. No live devices.
"""
import csv
import hashlib
import subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import sys
import tempfile
import argparse

BASE = Path(__file__).resolve().parents[2]
CANON = BASE / "docs/SIM24"
SCENES = [(0,24,"beam",0),(2,48,"beam",0),(1,12,"beam",0),(3,12,"beam",0),
          (2,1,"yawp8",8),(2,1,"yawm12",-12),(2,1,"yawp21",21)]
def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--record",action="store_true")
    args.add_argument("--jobs",default=4,type=int,choices=range(1,5))
    args.add_argument("--short",action="store_true")
    opt = args.parse_args()
    if opt.record and opt.short:
        args.error("A partial replay cannot replace the full report")
    tmp = BASE / "tmp/sim24"
    tmp.mkdir(parents=True,exist_ok=True)
    run = Path(tempfile.mkdtemp(prefix="verify-motion-",dir=tmp))
    logs = run / "docs/SIM24"
    logs.mkdir(parents=True)
    deps = [BASE/"web"/p for p in ("interlock24.mjs","courier24.mjs","profile24.mjs","sim.mjs")]
    script = Path(__file__).resolve().with_name("soak.mjs")
    deps.append(script)
    signature = [sha(f) for f in deps]
    print(run,flush=True)

    def execute(a):
        mode,count,key,angle = a
        suffix = f"{key}{count}_{mode}"
        cmd = ["node",str(script),str(mode),str(count),key,str(angle)]
        with (run/(suffix+".log")).open("wb") as log:
            subprocess.run(cmd,cwd=run,stdout=log,stderr=subprocess.STDOUT,check=True,
                           creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        info=[]
        for i in ("run","telemetry"):
            name = f"{i}{suffix}.csv"
            here = logs/name
            original = CANON/name
            digest = sha(here)
            lines = len(here.read_bytes().splitlines())-1
            if digest!=sha(original) or (i=="run" and lines!=count):
                raise ValueError("Different result: "+str(here))
            info.append([name,lines,digest,signature[0],"相同"])
        print(suffix,"matches both records",flush=True)
        return info
    with ThreadPoolExecutor(max_workers=opt.jobs) as pool:
        result = list(pool.map(execute, SCENES[4:] if opt.short else SCENES))
    if signature != [sha(f) for f in deps]:
        raise RuntimeError("Simulator changed during replay")
    if opt.record:
        with (CANON/"recheck.csv").open("w",encoding="utf-8-sig",newline="") as f:
            w=csv.writer(f)
            w.writerow(["原文件","记录行数","复算SHA256","联锁源码SHA256","原件逐字节比对"])
            for pair in result:
                w.writerows(pair)
    print("Separate replay passed",len(result)*2,"files",flush=True)


if __name__ == "__main__":
    main()
