"""Independent, read-only audit. Standard Python 3.10+, no CAD tools and no network."""
from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile
from durable import durable_d
from kitfiles import base, book, guide, manifest, report

folder = base / "docs/SIM24"


def table(name):
    with (folder / (name + ".csv")).open(encoding="utf-8-sig", newline="") as f:
        header, *rows = csv.reader(f)
    assert all(len(row) == len(header) for row in rows), name
    return rows


def module(name):
    return json.loads((base / "web/sim24" / (name + ".mjs")).read_text("utf8").removeprefix("export default "))


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def check_manifest():
    files = set()
    for name, size, sha in table("manifest"):
        path = (base / name).resolve()
        assert name not in files and path.is_relative_to(base) and name != manifest, name
        assert path.stat().st_size == int(size) and digest(path) == sha, name
        files.add(name)
    assert {report, book, guide, "web/lab24.html", "StartDesk.py", "server.py", "tools/kit24.py",
            "tools/sim24/verify.py", "web/sim24/data.mjs", "docs/SIM24/XL650-24C.step"} <= files
    assert all(name in files for _, name, _ in table("kicad-input"))
    print("Manifest:", len(files), "local files match")


def assemblies(d):
    bom = table("BOM")
    assert len(bom) == len({r[0] for r in bom}) == 150 and sum(int(r[2]) for r in bom) == 407
    step = lambda n: (folder / (n + ".step")).read_bytes().count(b"MANIFOLD_SOLID_BREP(")
    assert step("XL650-24") == 407 and step("XL650-24C") == 431
    assert step("W35-C/W35-C-in") == step("W35-C/W35-C-out") == 14
    ids = {p.stem for p in (folder / "parts").glob("*.dxf")}
    assert len(ids) == 95 and ids == {r[0] for r in bom if r[3] == "自制候选"}
    assert all(step("parts/" + name) >= 1 and (folder / "parts" / (name + ".dxf")).read_bytes().strip().endswith(b"EOF") for name in ids)
    assert len(table("W35-C/install")) == 28
    assert all(not int(r[3]) and int(r[1]) == 14 for r in table("W35-C/assembly"))
    assert all(not int(r[4]) and float(r[7]) >= 0 for r in table("W35-C/sweep"))
    assert not table("rotor-hits") and not table("sweep-hits") and not table("interference")
    assert len(table("sweep")) == 437 and len(table("rotors")) == 144
    assert all(int(r[-1]) == 0 for r in table("sweep"))
    assert min(float(r[2]) for r in table("head-sweep")) > 9
    assert len(table("P05-FE")) == 40 and len(table("T01-FE")) == 144 and len(table("FE")) == 6
    assert max(abs(float(r[4])) for r in table("FE")) < 1e-5
    assert max(float(r[7]) for r in table("P05-FE") if r[5] == "4") < 0.5
    assert max(float(r[7]) for r in table("P05-FE") if r[5] == "3") > 1.8
    assert len(module("fields")) == 5
    for p in folder.glob("*.npz"):
        with ZipFile(p) as z:
            assert z.testzip() is None and len(z.namelist()) >= 2
    m = sum(float(r[2]) for r in table("weights"))
    assert abs(m - d["mass"]["total"][0]) < 1e-9 and m + .15 < 12.5
    assert abs(sum(float(r[1]) for r in table("weigh-in")) / 1000 - m) < .00001
    assert float(table("mass-study")[0][7]) > 12.5
    print(f"CAD: 407 / 431 bodies, 95 pieces with DXF + STEP, nominal {m:.6f} kg")


def safety():
    cases = table("W35-catch")
    assert len(cases) == 432 and len(table("arrest")) == 240
    assert all(int(r[7]) == 8192 for r in cases)
    ok = [r for r in cases if r[17] in ("设计范围内","边界停用")]
    assert sum(r[17]=="边界停用" for r in ok)==18 and all((float(r[5])>=.04)==(r[17]=="边界停用") for r in ok)
    assert len(ok) == 36
    assert all(float(r[1]) <= 150 and float(r[2]) <= 10 and float(r[3]) <= 16.756 and
               int(r[8]) == 0 and 0 < float(r[11]) < 10 and float(r[14]) > 0 and float(r[16]) <= 5 for r in ok)
    assert abs(max(float(r[11]) for r in ok) - 9.110722) < 1e-5
    worn, = [r for r in cases if r[:4] == ["导套磨损", "150", "10", "16.756"]]
    assert int(worn[8]) == 226 and worn[11] == ""
    tol = table("tolerance")
    assert len(tol) == 76 and all(int(r[12]) == 100000 for r in tol)
    assert Counter((r[3], r[13]) for r in tol)[("散装", "超界")] == 36
    paired = [r for r in tol if r[3] == "选配"]
    assert len(paired) == 38 and all(int(r[11]) == 0 and r[13] == "落在窗口" for r in paired)
    assert len(table("interlock")) >= 70 and len(table("power-faults")) >= 39
    assert len(table("precharge")) == 2160 and len(table("spice/test")) == 35 and len(table("E10/drop")) == 62
    assert sum(r[4] != "断路" for r in table("weld")) == 3
    restore = table("recovery")
    assert len(restore) == 10 and sum(float(r[3]) > 12 for r in restore) == 3
    assert all(r[1] == r[2] and r[5] == "拒绝复位" and r[8] == "否" for r in restore)
    assert len(table("risks")) == len({r[0] for r in table("risks")}) == 24
    for r in table("risks"):
        assert table(r[5])
    print("Fall, assembly, wear gates and power: accepted cases and required rejection controls present")


def metrology():
    b=table("bands")
    assert len(b)==114 and [sum(x[3]==str(i) and x[13]=="覆盖原区间" for x in b) for i in range(3)]==[38,23,18]
    fit=table("fit-plan")
    assert len(fit)==len(set(r[0] for r in fit))==38
    for r in fit:
        a,z,lo,hi,u,left,right,small,big = map(Decimal,r[3:12])
        assert lo<=hi and a<=small<=big<=z and r[12]=="条件内"
        lower=max(0,lo-u-left) if r[0]=="W7" else lo-u-left
        assert abs(lower-small)<Decimal("0.00000001") and abs(hi+u+right-big)<Decimal("0.00000001")
    assert sum(r[13]=="拒绝" for r in fit)==8
    links=table("fit-links")
    assert len(links)==7 and sum(int(x[2]) for x in links)==172
    assert all(r[7]=="条件内" and float(r[5])<=float(r[3])<=float(r[4])<=float(r[6]) for r in links)
    g={r[0]:r for r in table("W35-gauge")}
    assert len(g)==13 and {k for k,r in g.items() if r[17]}=={"内收配组","双倍误差","收紧后最差组"}
    q=g["收紧后最差组"]
    assert q[9:18]==["0.022","0.03818182","0.466","1.78","2.35","9.7","0.11966101","0","9.07215695"]
    assert g["偏置到限"][10]=="0.04" and g["偏置到限"][19]=="拒绝"
    assert g["单面集中磨损"][21]=="0.002" and g["单面集中磨损"][19]=="拒绝"
    assert int(g["偏磨失捕"][16])==226
    events=table("fit-events")
    sched=table("fit-service")
    assert len(events)==3827 and len(sched)==6
    for s in sched:
        e=[x for x in events if (x[0],x[1])==(s[0],s[2])]
        assert len(e)==int(s[9]) and int(s[12])==0
        assert Decimal(s[4])-Decimal(s[5])==Decimal(s[6])
        if s[2]=="1":assert s[7:9]==(["264","618"] if s[0]=="W11" else ["24389","56908"])
        prev=0
        for j,x in enumerate(e,1):
            assert int(x[2])==j and prev+int(x[4])==int(x[3])<200000
            assert Decimal(x[6])<Decimal(s[4]) and x[7]=="是"
            prev=int(x[3])
    assert [q[2] for q in table("C02-pack")]==["43","156"]
    xchg=table("C02-exchange")
    assert len(xchg)==len({tuple(q[:4]) for q in xchg})==81
    for q in xchg:
        n=(int(q[3])-1)//(int(q[5])//int(q[2]))
        assert list(map(int,q[7:12]))==[n,43*n,156*n,113*n,113]
    print("Assembly windows, rejection cases and 3,827 replacement events checked")


def replay():
    files=table("recheck")
    names={prefix+key+".csv" for prefix in ("run","telemetry") for key in
           ("beam12_1","beam12_3","beam24_0","beam48_2","yawp81_2","yawm121_2","yawp211_2")}
    assert len(files)==14 and {r[0] for r in files}==names
    controller=digest(base/"web/interlock24.mjs")
    for n,count,sha,code,done in files:
        p=folder/n
        assert done=="相同" and controller==code and sha==digest(p) and len(p.read_bytes().splitlines())-1==int(count),n


def boards():
    marks = table("kicad")
    assert len(marks) == 3 and all(not any(map(int, r[4:10])) for r in marks)
    faults = table("kicad-faults")
    assert len(faults) == 16 and all(r[-1] == "检出" and int(r[4]) for r in faults)
    for _, n, sha in table("kicad-input"):
        assert digest(base / n) == sha, n
    refs = table("kicad-netlist")
    assert len(refs) == 442
    for sub, code in (("control", "XL22"), ("dist", "XP24"), ("power", "XR24")):
        b = json.loads((folder / sub / "board.json").read_bytes())
        pads = {(r["ref"], str(r["pin"])): r["net"] for r in b["pads"] if not r["ref"].startswith("H")}
        assert pads == {(r[1], r[2]): r[4] for r in refs if r[0] == code}
        assert pads == {(r[0], r[1]): r[3] for r in table(sub + "/verified")}
        assert len(pads) == len(table(sub + "/erc-pins"))
        dr = json.loads((folder / sub / "drc.json").read_bytes())
        er = json.loads((folder / sub / "erc.json").read_bytes())
        assert all(not dr[t] for t in ("violations", "unconnected_items", "schematic_parity"))
        assert not any(s["violations"] for s in er["sheets"])
        assert not any(bad in (folder / sub / (code + ".kicad_pro")).read_text("utf8")
                       for bad in ('"drc_exclusions"', '"rule_severities"', '"erc_exclusions"'))
    for name, size, _, _, sha, _ in table("build24"):
        if name.endswith(".bin"):
            continue
        p = base / "firmware/sim24" / name
        assert digest(p) == sha and p.stat().st_size == int(size)
    assert len(table("pins24")) == 44 and len(table("native")) == 64 and all(r[1] == r[2] and r[3] == "1" for r in table("native"))
    print("KiCad: 442 pin assignments match, 16 negative controls; host supervisor: 64 cases")


def trial_cards(d):
    """Compare trial projects, native reports, web tables and evaluated circuits."""
    for k in ("tune/bounds","tune/design","tune/parts","damping/parts","stable/parts",
              "stable/pads","stable/cases","stable/references","targets","target-sources"):
        assert d[k][1:] == table(k), k
    for sub, version, count in (("tune","T4",160),("damping","T5",166),("stable","T6",192),("triple","T7",232)):
        key = sub + "/kicad"
        (mark,) = table(key)
        assert mark[:3] == [version,"8.0.9",str(count)] and not any(map(int,mark[4:8]))
        assert d[key][1:] == [mark] and mark[8] == "1"
        if version != "T4":
            assert mark[9] == "1"
            pins = table(sub + "/verified")
            assert len(pins) == len({(r[1],r[2]) for r in pins}) == count
            for _,ref,pin,func,net,sym,pcb,verdict in pins:
                want = f"unconnected-({ref}-NC-Pad{pin})" if func=="NC" else "/"+net
                assert sym == pcb == want and verdict=="一致",(ref,pin,sym,pcb,want)
                if func=="NC":
                    assert net==f"NC_{ref}_{pin}"
        inputs = table(sub+"/inputs")
        home = folder/sub/version
        assert {str((base/n).resolve()) for n,_ in inputs} == {str(p.resolve()) for p in home.rglob("*") if p.is_file()}
        for n,sha in inputs:
            assert digest(base/n) == sha,n
        dr = json.loads((folder/sub/"drc.json").read_bytes())
        er = json.loads((folder/sub/"erc.json").read_bytes())
        assert all(not dr[t] for t in ("violations","unconnected_items","schematic_parity"))
        assert er["sheets"] and not any(s["violations"] for s in er["sheets"])
        assert not any(x in (home/"XR24.kicad_pro").read_text("utf8")
                       for x in ('"drc_exclusions"','"rule_severities"','"erc_exclusions"'))
    pos = table("stable/pads")
    footprint = {(r[1],r[2]):r[4] for r in table("stable/verified")}
    assert len(pos)==16
    for n,r in enumerate(pos,9):
        side = "AB"[(n-9)//8]
        b = (n-9)//4
        start = ("TRIP_" if b%2 else "G_")+side
        middle = f"M{b}{((n-9)//2)%2}"
        expected = [start,middle] if n%2 else [middle,"SENSE_"+side]
        assert r[0]=="C"+str(n) and Decimal(r[2])+Decimal(r[4])==120
        assert r[5:]==[footprint[r[0],pin] for pin in ("1","2")]==expected, r
    parts=table("stable/parts")
    positions=[p for r in parts for p in r[1].split()]
    assert len(parts)==len({r[4]for r in parts})==len({r[5]for r in parts})==12
    assert len(positions)==len(set(positions))==sum(int(r[2])for r in parts)==26
    assert all((p,"1")in footprint for p in positions)
    assert all(r[7]in ("06","10","12") and r[9].startswith("https://item.szlcsc.com/")
               and r[-2:]==["未核实","未下单"] for r in parts)


def circuits(d):
    grids={}
    for sub,n in (("spice",35),("tune",91),("switches",86),("damping",185),("stable",310)):
        tag=sub+"/test"
        rec=table(tag)
        if sub!="spice":
            assert d[tag][1:]==rec
        grids[sub]=by_id={r[0]:r for r in rec}
        assert len(by_id)==len(rec)==n
        assert set(by_id)=={p.stem for p in (folder/sub).glob("*.cir")}
        for name,q in by_id.items():
            lines=(folder/sub/(name+".cir")).read_text("ascii").splitlines()
            assert lines[0].startswith("XR24 "+name+" ")
            assert max(map(float,q[7:11]))==float(q[11]) and abs(float(q[20]))<.1
            if sub!="stable":
                continue
            # Reconstruct terminals independently. The model retains 10 Gohm leakage
            # across an open footprint and adds a 0.1 ohm path to a shorted one.
            el={p[0]:p[1:] for line in lines if (p:=line.split())}
            for n in range(9,25):
                branch,offset=divmod(n-9,8)
                part,ix=divmod(offset,4)
                leg,end=divmod(ix,2)
                c="ab"[branch]
                wire=["cp"+c if part else "0",f"m{branch}{part}{leg}","sn"+c][end:end+2]
                fault=q[61] if "C"+str(n) in q[60].split() else ""
                assert el["Rcap"+str(n)]==[*wire,"0.1" if fault=="短路" else "10G"],(name,n)
                cap=el.get("C"+str(n))
                if fault=="开路":
                    assert cap is None
                else:
                    pf=(3300,68,1000,float(q[63]))[offset//4+branch*2]
                    assert cap[:2]==wire and cap[2].endswith("p")
                    assert math.isclose(float(cap[2][:-1]),pf*(1+.06*int(q[54 if part else 53]))), (name,n)
            assert q[64]!="仅本工况内" or (q[58]=="仅本工况内" and float(q[11])<14.8 and int(q[46])==0)
    assert len(table("tune/bounds"))==10 and all(r[7]=="1024" for r in table("tune/bounds"))
    designs=table("tune/design")
    assert [r[0] for r in designs]==["T0","T1","T2","T3","T4"] and all(float(r[7])<0 for r in designs[1:4])
    assert float(designs[-1][7])>169 and float(designs[0][11])>14.8>float(designs[-1][11])
    assert grids["tune"]["T4_p4"][21]=="5231"
    z=grids["damping"]
    assert z["bare_82_4"][44]=="1269" and z["both_82_4"][44]=="9"
    assert len([r for k,r in z.items() if k.startswith("drift") and int(r[46])])==4
    z=grids["stable"]
    assert z["T6_both_82_4"][44]=="9"
    groups=Counter(r[59]for r in z.values())
    assert groups=={r[0]:int(r[1]) for r in table("stable/cases")}
    assert [groups[a] for a in ("独立偏差","元件漂移","寄生耦合","单故障","双故障")]==[48,64,32,64,8]
    for k,n,peak,*_ in table("stable/cases"):
        q=[r for r in z.values() if r[59]==k]
        assert max(float(r[11])for r in q)==float(peak)
        if k in ("独立偏差","元件漂移","寄生耦合"):
            assert all(r[64]=="仅本工况内" for r in q)
        if k in ("单故障","双故障"):
            assert all(r[64]=="发现故障须停用"for r in q)
        if k=="单故障":
            assert float(peak)<14.8
            assert {(r[60],r[61],r[1])for r in q}=={(f"C{n}",f,i)for n in range(9,25)for f in ("开路","短路")for i in ("4","11")}
        if k=="双故障":
            assert sum(r[61]=="短路"and float(r[11])>17 for r in q)==4
            assert sum("输入超工作窗"in r[58] for r in q)==2
    print("XR24 through T6: 3 revisions, 707 netlists, 4960 capacitor positions and 12 domestic listings checked")


def receiver(d):
    for name in ("compare","summary","bounds","frames","cases"):
        k="observer/"+name
        assert d[k][1:]==table(k)
    signals=table("observer/cases")
    assert len(signals)==123 and len({r[0]for r in signals})==123
    expected={r[0]:r for r in table("stable/test") if r[59] in ("单故障","双故障")}
    assert {r[0] for r in signals if r[3]}==set(expected) and len(expected)==72
    assert {r[0]for r in signals}=={p.stem for p in (folder/"observer").glob("*.cir")}
    for name,amp,ms,parts,fault,peak,star,pg in signals:
        if parts:
            # All model equations and solver settings must stay unchanged.
            clean=lambda sub:[s for s in (folder/sub/(name+".cir")).read_text("ascii").splitlines() if not s.startswith("wrdata ")]
            assert clean("stable")==clean("observer")
            r=expected[name]
            assert [parts,fault]==r[60:62] and peak==r[11] and star==r[7]
    frames=table("observer/frames")
    counts=Counter()
    assert len(frames)==len({(r[0],r[1],r[3])for r in frames})==2304
    for name,us,threshold,phase,a,b,same,star in frames:
        assert int(same)==int(a==b) and threshold=="1.25" and 0<=int(phase)<16
        assert len(a)==len(b)==int(expected[name][2])*1000//int(us)
        counts[(name,us)]+=int(same)
    detail=table("observer/compare")
    assert len(detail)==len({(r[0],r[5],r[6]) for r in detail})==864
    for q in detail:
        assert int(q[7])==16 and int(q[9])+int(q[10])<=16 and q[15]=="故障工况停用"
        if q[5]=="1.25" and q[6] in ("1000","100"):
            assert counts[(q[0],q[6])]==int(q[9])
    for kind,v,dt,*outcome in table("observer/summary"):
        seq=[r for r in detail if v==r[5] and dt==r[6] and expected[r[0]][59]==kind]
        totals=[len(seq),16*len(seq),sum(int(r[8]) for r in seq),sum(int(r[9]) for r in seq),
                sum(int(r[9])==16 for r in seq),sum(int(r[9])>0 for r in seq),
                sum(int(r[10]) for r in seq),sum(int(r[11]) for r in seq),sum(float(r[14])>=14.8 for r in seq)]
        assert totals==list(map(int,outcome))
    print("Signals: 123 ngspice cases, 864 comparisons and 2304 sampled bit sequences checked")


def square7(d):
    for k in ("test","parts","pads","kicad","references","placement","nominal","summary","pairs"):
        assert d["triple/"+k][1:]==table("triple/"+k)
    pos=table("triple/pads")
    assert len(pos)==36
    pins={(r[1],r[2]):r[4] for r in table("triple/verified")}
    for n,(ref,value,x,y,xx,a,b)in enumerate(pos,9):
        g,j=divmod(n-9,9)
        lane,p=divmod(j,3)
        c="AB"[g//2]
        nodes=[("TRIP_" if g%2 else "G_")+c,f"X{g}{lane}0",f"X{g}{lane}1","SENSE_"+c]
        assert ref==f"C{n}" and Decimal(x)+Decimal(xx)==120
        assert [a,b]==nodes[p:p+2]==[pins[ref,k]for k in ("1","2")]
    parts=table("triple/parts")
    assert len(parts)==12 and len({k for r in parts for k in r[1].split()})==sum(int(r[2])for r in parts)==46
    assert all(r[-2:]==["未核实","未下单"]and r[9].startswith("https://item.szlcsc.com/")for r in parts)
    assert len(table("triple/placement"))==28 and len(table("triple/nominal"))==3
    eq=table("triple/equivalence")
    weights=Counter(r[0]for r in eq)
    assert len(weights)==56 and len(eq)==len({(r[4],r[5])for r in eq})==2592
    for sig,code,refs,bad,pins2,faults,amount in eq:
        assert weights[sig]==int(amount)
        for names,states in [(refs,bad),(pins2,faults)]:
            groups={i:{j:[]for j in range(3)}for i in range(4)}
            for label,s in zip(names.split(),states.split(),strict=True):
                j=int(label[1:])-9
                groups[j//9][(j%9)//3].append({"开路":"O","短路":"S"}[s])
            expected=[]
            for g,lanes in groups.items():
                group=sorted("".join(sorted(v)) for v in lanes.values()if v)
                if group:
                    expected.append(str(g)+":"+",".join(group))
            assert sig=="|".join(expected)
    data=table("triple/test")
    assert len(data)==len({r[0]for r in data})==380
    assert {r[0]for r in data}=={p.stem for p in (folder/"triple").glob("*.cir")}
    for r in data:
        faults=dict(zip(r[60].split(),r[61].split(),strict=True))
        assert max(map(float,r[7:11]))==float(r[11]) and abs(float(r[20]))<.1
        assert not faults or r[64]=="发现故障须停用"
        lines=(folder/"triple"/(r[0]+".cir")).read_text("ascii").splitlines()
        assert lines[0].startswith("XR24 "+r[0]+" ")
        elements={p[0]:p[1:] for l in lines if (p:=l.split())}
        for n in range(9,45):
            g,j=divmod(n-9,9)
            lane,p=divmod(j,3)
            c="ab"[g//2]
            root=f"m{g//2}{g%2}{lane}"
            edge=["cp"+c if g%2 else "0",root+"0",root+"1","sn"+c][p:p+2]
            fail=faults.get("C"+str(n))
            assert elements["Rcap"+str(n)]==[*edge,"0.1" if fail=="短路"else "10G"]
            cap=elements.get("C"+str(n))
            if fail=="开路":
                assert cap is None
            else:
                val=[3300,68,1000,15][g]*(1+.06*int(r[53+g%2]))
                assert cap[:2]==edge and math.isclose(float(cap[2][:-1]),val)
    for gi in (("单故障","双故障"),("叠加偏差故障",)):
        group=[q for q in data if q[59]in gi]
        for amp in ((4,11) if len(gi)==2 else (11,)):
            rows=[q for q in group if int(q[1])==amp]
            assert len(rows)==56 and {q[65]:int(q[63]) for q in rows}==dict(weights)
    for name,*cols in table("triple/summary"):
        z=[r for r in data if r[59]==name]
        assert list(map(float,cols))==[len(z),sum(int(r[63])for r in z),max(float(r[11])for r in z),
            sum(float(r[11])>=14.8 for r in z),sum('输入超'in r[58] for r in z),sum(int(r[46])>0 for r in z),
            sum(r[58]=='仅本工况内'for r in z),sum(r[64]=='仅本工况内' for r in z)]
    pairs=table("triple/pairs")
    assert len(pairs)==8 and sum(float(r[4])>17>14.8>float(r[5])for r in pairs)==4
    assert sum(r[59]=="三级失效反例"and float(r[11])>17 for r in data)==4
    print("T7: 36 backside parts, 232 pins, 2592 combinations, 56 classes and 380 circuits verified")


def costing_trials():
    D=Decimal
    baseline={r[0]:list(map(D,r[1:3])) for r in table("alternates")}
    targets=table("targets")
    dk=D(next(r[6]for r in table("vendor-orders") if r[0]=="得捷中国"))
    laser=D(next(r[8]for r in table("budget")if r[0]=="39"))
    assert len({tuple(r[:3]) for r in targets})==len(targets)==36
    for k,price,diff,*r in targets:
        lo,mid=baseline[k]
        change=D(price)+D(diff)-laser
        a,b=lo+change,mid+change
        kit=D(price)+D(diff)
        assert list(map(D,r[:8]))==[a,b,a+dk,b+dk,change,change+dk,kit,kit+dk]
    assert all(D(r[4])>=D(r[3])>0 and D(r[5])>=D(r[3]) for r in targets)
    assert targets[-2][3:6]==["4997.72","7831.72","5242.64"]
    assert len(table("target-sources"))==5 and all(r[4].startswith("https://") for r in table("target-sources"))
    print("Cost: 36 laser, substitution and order minimum scenarios verified")


def missions(d):
    orders = []
    for row in table("missions"):
        tag, _, limit, n = row[:4]
        assert tag in ("beam12_1", "beam12_3", "beam24_0", "beam48_2")
        jobs = table("run" + tag)
        log = table("telemetry" + tag)
        assert len(jobs) == int(limit) == int(n)
        assert abs(sum(float(x[2]) for x in log) - float(row[6])) < .011
        assert abs(sum(float(x[4]) for x in jobs) - float(row[7])) < .002
        assert len({r[1] for r in log}) == len(jobs)
        assert all(r[10].startswith("配送完成") and int(r[7]) == 0 and 0 <= float(r[8]) <= 20 and float(r[9]) > 0 for r in jobs)
        orders.extend([[tag, *x] for x in jobs])
    assert orders == d["orders"][1:] and len(orders) == len(table("spectrum")) == 96
    assert sum("盒子" in q[2] for q in orders) == 60
    assert len(table("camera")) == 120 and sum(int(r[-1]) for r in table("camera")) == 88
    assert not table("runyawp211_2")[0][8]
    assert len(table("grasp")) == 108
    assert len(table("thermal24")) == 11 and len(table("range")) == 27
    service = table("service")
    assert len(service) == 3600 and sum(int(r[3]) == 200000 for r in service) == 18
    assert all(float(r[6]) < float(r[8]) + 1e-6 for r in service)
    print(f"Replay: {len(orders)} orders, {sum(float(r[5]) for r in orders):.3f} m; wear model evaluated to 200000 orders")


def costs():
    def money(rows, k):
        return sum(Decimal(r[k]) for r in rows)
    b = table("budget")
    source = table("channels")
    ids = {r[0] for r in source}
    assert len(b) == len(table("qualification")) == 50
    assert len(ids) == len(source) == len(table("domestic")) >= 108
    assert all(r[-1] == "未下单" for r in table("qualification"))
    assert all(set(r[5].split()) <= ids and float(r[7]) <= float(r[8]) <= float(r[9]) for r in b)
    links = {r[0]: r for r in table("domestic")}
    imported = table("imports")
    assert len(imported) == len({r[1] for r in imported}) == 20
    assert Counter(q[2] for q in imported) == {"境内型号页":16,"系列待询":2,"仅作备选":2}
    covered = set()
    for q in imported:
        keys = [q[6], *q[7].split()]
        assert not (set(keys) & covered)
        covered.update(keys)
        assert [links[k][-1] for k in keys] == [u for u in q[11:14] if u]
        assert all(links[k][5]==q[0] and links[k][-1].startswith("https://") for k in keys)
        assert q[-2:] == ["未核实","未下单"]
        if q[8]:
            assert q[8] in keys and links[q[8]][6] == q[9] and q[2] == "境内型号页"
    assert covered == {k for k,r in links.items() if r[2]=="进口品牌" and r[4]!="资料与规则"}
    dk, mo = table("vendor-orders")
    assert dk[4:7] == ["最低订购额","244.92","244.92"] and mo[4:7] == ["含税免运费","142.68","0"]
    totals = [money(b, i) for i in (7, 8, 9)]
    assert totals == list(map(Decimal, ("5376.40", "8194.40", "16117")))
    assert all(money(table("stage")[:-1], i+1) == n for i, n in enumerate(totals))
    price = table("quote-split")
    assert money(price, 4) == Decimal("2468.40") and money(price, 6) == Decimal("5726")
    assert price[30][1:5] == ["DRV110Q","2","23.9","47.8"]
    assert all(money([r for r in table("W35-cost") if r[0]==k],6) == Decimal(b[int(k)-1][8]) for k in ("31","36"))
    assert money(price, 7) == totals[1] and not money(price, 5)
    assert all(Decimal(r[7]) == sum(Decimal(x) for x in r[4:7]) for r in price)
    assert Decimal(table("cash")[0][6]) == Decimal("8439.32")
    print("China sourcing: 50 rows, public portion and estimates reconcile to CNY 8194.40")


def loomcheck(d):
    keys = ("compare other L20-pass L20-cut L20-segments market spools baskets replace bearing laser flex spring force winding pulses/summary pulses/groups pulses/test return/pins return/threshold return/window return/screen return/test return/summary return/variation").split()
    def get(k):
        return d["loom/" + k][1:]
    for k in keys:
        with (folder / "loom" / (k + ".csv")).open(encoding="utf-8-sig", newline="") as f:
            assert list(csv.reader(f)) == d["loom/" + k], k
    def num(r, i):
        return float(r[i])
    def eq(a, b, eps=2e-6):
        assert abs(float(a)-float(b)) <= eps, (a, b)
    def col(rr,i):
        return sum(num(r,i) for r in rr)
    def biggest(rr, i):
        return max(num(r,i) for r in rr)

    for name,n in {"L20":20, "C02-L":1, "G1":1, "P7-0026100":2, "P7-ZL5416031":2, "XL650-24L":452}.items():
        assert (folder / "loom" / (name+".step")).read_bytes().count(b"MANIFOLD_SOLID_BREP(") == n
    pair = get("compare")
    assert len(pair)==8 and {z[0] for z in get("other") if num(z,9)<1}=={"J01","J04","J06","J07","J13"}
    for r in pair:
        eq(r[14],min(num(r,10)-1.6,num(r,12)-2.2))
        assert (num(r,15)>=0)==(r[0]=="改线")
        if r[0]=="改线":assert num(r,14)>=1.95 and r[-1]=="限固定段"
    sweep = table("loom/L20-sweep")
    cut = {r[0]:r for r in get("L20-cut")}
    names = {f"J{i:02d}" for i in range(1,21)}
    assert set(cut)==names=={r[0] for r in get("L20-pass")}
    assert len(get("L20-pass"))==len(get("L20-cut"))==20
    assert len(sweep)==8740 and {(int(r[0]),r[6]) for r in sweep}=={(i,k) for i in range(1,438) for k in names}
    assert len(get("L20-segments"))==108
    for r in get("L20-pass"):
        k=r[0]
        block=[q for q in sweep if q[6]==k]
        assert [u[1:6] for u in block]==[u[1:6] for u in sweep if u[6]=="J01"]
        assert len({tuple(q[1:6]) for q in block})==435  # two endpoint repeats
        eq(min(num(q,7) for q in block), r[5])
        eq(min(num(q,9) for q in block), r[7])
        eq(r[9],min(num(r,5)-1.6,num(r,7)-2.2))
        assert num(r,9)>=1 and r[4]=="437"
        segs=[s for s in get("L20-segments") if s[0]==k]
        end=None
        for s in segs:
            a,b=[tuple(map(float,s[j:j+3])) for j in (3,6)]
            if end is not None:eq(0,math.dist(a,end))
            end=b
            chord=math.dist(a,b)
            if s[1]=="弧":
                ctr=tuple(map(float,s[9:12]))
                R=num(s,12)
                eq(math.dist(a,ctr),R)
                eq(math.dist(b,ctr),R)
                eq(chord,2*R*math.sin(num(s,2)/(2*R)))
                eq(r[3],R)
            else:
                assert s[1]=="直"
                eq(chord,s[2])
        w=cut[k]
        eq(col(segs,2),w[8],5e-6)
        assert int(w[9])==math.ceil(num(w,8)*1.15+30) and num(w,15)>=1
        eq(w[10],num(w,9)/1000*num(w,4)*num(w,5)*8.96,2e-5)
        assert num(w,11)>=num(w,10)
        if w[13]:eq(w[14],num(w,13)*(1+.00393*65))
    worst=min(get("L20-pass"),key=lambda z:num(z,9))
    assert worst[0]=="J07" and worst[6]=="E03-1"
    eq(worst[9],1.1)
    print("L20: 452 STEP bodies, 108 connected segments, 8740 route/pose pairs checked")

    market = get("market")
    assert len(set(x[0] for x in market))==len(market)==35
    assert sum(x[2]=="进口可选" for x in market)==8
    assert all(x[7].startswith("https://") and all(x[3:7]) for x in market)
    assert [len(get(k)) for k in ("baskets","replace","spools","bearing","laser","flex","spring","force","winding")]==[4,80,28,3,180,8,243,7,336]
    for r in get("baskets"):
        bill=[x for x in get("replace") if x[0]==r[0]]
        reels=[x for x in get("spools") if x[0]==r[0]]
        assert len(reels)==int(r[1])==7
        assert Counter(x[1] for x in bill)==Counter(names)==Counter(k for x in reels for k in x[3].split())
        assert all(num(x,3)<=num(x,4) and x[4]==cut[x[1]][6] for x in bill)
        for x in reels:
            assert int(x[5])==sum(int(cut[k][9]) for k in x[3].split())
            eq(x[6],num(x,4)*num(x,5)/1000)
            eq(x[7],num(x,4)*math.ceil(num(x,5)/1000))
        eq(r[2],col(reels,6))
        eq(r[3],col(bill,5))
        eq(r[5],135-num(r,3))
        eq(r[6],1.10*num(r,3))
        fee=sum(num(x,8) for x in reels if x[8])
        assert (not r[7]) == (fee==0)
        if fee:
            eq(fee,r[7]);eq(167-fee,r[8])
    assert get("baskets")[0][8]=="-31.0" and not get("baskets")[-1][7]
    for row in get("bearing"):
        eq(row[3],num(row,1)*4)
        eq(row[5],8194.4-36+num(row,3))
    cold=num(cut["J13"],9)*2*.239/1000
    for row in get("laser"):
        T,R,V,I=map(float,row[2:6])
        drop=I*(cold*(1+.00393*(T-20))+R)
        eq(row[7],V-drop);eq(row[9],4.5+drop)
        assert (num(row,7)<4.5)==(row[11]=="低压拒绝")
    for row in get("flex"):
        for rad,idx in ((num(row,4),5),(num(row,7)-1,8)):
            eq(row[idx],(num(row,3)/(.002*rad))**3*num(row,1)/1e6)
        assert num(row,8)<.5
    spring=get("spring")
    for r in spring:
        d0,D,G,free,at,k=map(float,r[:6])
        eq(k,G*d0**4/(136*D**3))
        eq(r[6],(free-at)*k)
        eq(r[8],at-1.12-19*d0)
        eq(r[12],(num(r,11)-num(r,10)-.04)/1.11)
        eq(r[13],(num(r,11)-num(r,10)+.04)/1.09)
        assert r[15]=="0" or r[14]=="1"
    assert (col(spring,14),col(spring,15),sum(r[15:17]==["1","1"] for r in spring))==(72,27,9)
    for r in get("force"):
        F,H,u,t=map(float,r[1:5])
        eq(r[5],(H-F-2*u)/(1.1+2*t))
        eq(r[6],(H-F+2*u)/(1.1-2*t))
        eq(r[9],F-u-(.01+t)*num(r,6)-.43)
        assert (r[11]=="仅力窗内")== (r[0]=="居中簧")
    for r in get("winding"):
        t,met,extra,diam=map(float,r[:4])
        eq(r[5],met*.5657*(1+.00393*(t-20))+extra)
        eq(r[6],10-num(r,5))
        eq(r[4],231.206-diam*1000)
    print("L20: cables and spools, 35 sourcing references, 180 voltage, 243 spring, 336 coil cases checked")

    pulses=get("pulses/test")
    returns=get("return/test")
    variation=get("return/variation")
    for k,qq,n in [("pulses",pulses,169),("return",returns,144),("return/stray",variation,18)]:
        assert len(qq)==len({x[0] for x in qq})==n
        assert {x[0] for x in qq}=={path.stem for path in (folder/"loom"/k).glob("*.cir")}
    assert sum(num(r,11)>=14.8 for r in pulses)==34
    assert len(get("pulses/groups"))==len(get("pulses/summary"))==13
    assert sum(r[61]=="独立对照" for r in pulses)==65
    for row in get("pulses/summary"):
        group=[x for x in pulses if x[59]==row[0]]
        assert len(group)==int(row[2])==13 and {r[60] for r in group}=={row[1]}
        eq(row[3],sum(num(r,11)>=14.8 for r in group))
        eq(row[5],biggest([x for x in group if not x[62]],11))
        eq(row[6],biggest(group,11));eq(row[7],biggest(group,12))
        assert max(group,key=lambda x:num(x,11))[0]==row[9]
        coarse,fine=[num(x,11) for x in group if num(x,36)==82 and num(x,1)==11 and not x[62]]
        eq(row[8],abs(fine-coarse)*1000,.000051)
        if int(row[0])<5:assert num(row,6)<14.8
    pins={(r[1],r[2]):r[4] for r in table("kicad-netlist") if r[0]=="XR24"}
    assert len(get("return/pins"))==16
    for r in get("return/pins"):
        assert pins[r[2],r[3]]==r[4]
    for a,b in (("J1","J3"),("J4","J6")):
        assert pins[a,"2"]==pins[b,"2"]
    assert pins["J1","2"]!=pins["J4","2"]
    assert len(get("return/summary"))==18
    assert col(returns,26)==80 and sum(num(x,6)>=14.8 for x in returns)==32
    byid={r[0]:r for r in returns}
    for r in returns:
        assert int(r[25])==int(r[16])*int(r[24])
        assert int(r[26])==(r[2]!="完整" and r[25]=="1")
        assert abs(num(r,8))<.001
        if r[2]!="完整" and r[1]=="分侧隔离":assert int(r[26])==r[2].endswith("增阻")
    for r in get("return/summary"):
        block=[v for v in returns if v[1:3]==r[:2]]
        assert len(block)==int(r[2])==8
        for i,j in enumerate([10,9,12],3): eq(r[i],max(biggest(block,j),biggest(block,j+8)))
        eq(r[6],biggest(block,6))
        eq(r[7],sum(num(q,6)>=14.8 for q in block))
        eq(r[8],col(block,25));eq(r[9],col(block,26))
    for r in variation:
        ref=byid[r[0].rsplit("_",1)[0]]
        eq(r[5],ref[6])
        eq(r[6],(num(r,4)-num(r,5))*1000,.00011)
        assert r[10]==r[11]==ref[25] and abs(num(r,6))<2.47
    th=get("return/threshold")
    assert len(th)==16
    for v,a,b,dv,t in (map(float,x) for x in th):eq(t,v*b/(a+b)+dv)
    limits=get("return/window")
    assert len(limits)==18
    for p in limits:
        eq(num(cut[p[0]],13)/2,p[3])
        eq(num(cut[p[0]],14)/2,p[4])
        eq(num(p,3)+16-num(p,1)-num(p,2),p[6])
    probes=table("loom/return/probes")
    screen=get("return/screen")
    assert len(screen)==144 and {r[0] for r in screen}==set(byid)
    assert len(probes)==576
    for q in screen:
        x=byid[q[0]]
        assert q[:6]==x[:6] and q[-1]=="无"
        samples=[r for r in probes if r[0]==q[0]]
        assert {(r[1],r[2]) for r in samples}=={(a,b) for a in ("J08","J18") for b in "+-"}
        for sample in samples:
            eq(sample[6],num(cut[sample[1]],13)/2+11)
            for j in [4,5]:assert int(sample[j+3])==bool(sample[j] and num(sample,j)<=num(sample,6))
        for j in [7,8]:assert int(q[j+1])==all(int(p[j]) for p in samples)
        if q[2]!="完整":assert q[8:10]==["0","0"]
    assert sum(a[2]=="完整" for a in screen)==24 and col(screen,8)==18
    print("L20: 331 supplementary circuit cases and 576 per-pole checks. No motion permission.")



def design_d(d):
    """Independent audit of the additional 24D package and its negative cases."""
    def q(key):return table('BR/damper/'+key)
    def near(x,y,t=1e-6):assert abs(float(x)-float(y))<=t,(x,y)
    def total(seq,j):return sum(float(t[j])for t in seq)
    def closes(v,j):return max(float(t[j])for t in v)
    def floor(v,j):return min(float(t[j])for t in v)
    for name in sorted(x for x in d if x.startswith('BR/')):
        assert table(name)==d[name][1:],name
    for path,count in [('XL650-24R',502),('rest/XL650-24RS',510),('damper/XL650-24D',544),
                       ('damper/D-Face-HL3',12),('damper/HL3',1),('damper/D-Face',12),('damper/D-Drive',44)]:
        data=(folder/'BR'/(path+'.step')).read_bytes()
        assert data.count(b'MANIFOLD_SOLID_BREP')==count and data.count(b'CLOSED_SHELL')==count
        assert data.startswith(b'ISO-10303-21;') and data.rstrip().endswith(b'END-ISO-10303-21;')
    k=q('footprint')
    assert len(k)==len({t[0]for t in k})==544
    assert Counter(r[1]for r in k)=={'arm':120,'base':346,'hand':46,'head':12,'line':20}
    for t in k:
        x,y,z,X,Y,Z=map(float,t[2:8])
        if t[1]=='hand':
            assert x*X>0 and min(abs(x),abs(X))>123 and max(abs(x),abs(X))<313 and z>258 and Z<385
        else:assert x> -258 and X<258 and z> -231 and Z<319
    e=q('envelope')[0]
    assert e[:2]==['24D','544']
    for j in range(3):
        near(e[j+2],floor(k,j+2));near(e[j+5],closes(k,j+5))
        near(e[j+8],closes(k,j+5)-floor(k,j+2))
    near(e[8],624);near(e[9],650)
    inst=module('cadD')
    assert len(inst['instances'])==len({u['tag']for u in inst['instances']})==500
    assert len(q('visual'))==154
    for ref,id,geom,n,*b in q('visual'):
        part=inst['parts'][geom]
        assert len(part['idx'])==3*int(n)and 0<=min(part['idx'])<=max(part['idx'])<len(part['pos'])//3
        assert any(u.get('geo')==geom and u['tag']==ref for u in inst['instances'])
    a=q('contact')
    assert len(a)==437 and total(a,6)==3666 and all(t[7]=='0' for t in a)
    assert len({tuple(t[1:6])for t in a})==435
    assert len(q('routes'))==20 and floor(q('routes'),4)>=1.099
    c=q('counter')
    assert any(r[0]=='原孔'and float(r[3])>10 for r in c)
    assert len(c)==24 and all(float(r[3])<1e-6 and float(r[4])>1.399 for r in c if r[0]=='移孔')
    mass=module('balanceD')
    stock=q('inventory')
    assert len(stock)==len({t[0]for t in stock})==530
    for label,selected in [('total',stock),('arm',[r for r in stock if r[6]=='1']),('fixed',[r for r in stock if r[6]=='0'])]:
        kg=total(selected,2)/1000
        near(kg,mass[label][0])
        for j in range(3):near(sum(float(t[2])*float(t[j+3])for t in selected)/(kg*1000),mass[label][1+j])
    kg=mass['total'][0]
    near(mass['fixed'][0]+2*mass['arm'][0],kg)
    near(kg,12.292700293);near(total(q('weigh'),1)/1000,kg);near(total(q('weigh'),2),12345)
    near(total(q('families'),2)/1000,kg)
    near(kg,total(table('BR/rest/inventory'),2)/1000+total(q('loads'),5)/1000)
    near(q('mass')[0][2],kg);near(q('mass')[2][2],kg+.15)
    assert int(q('mass')[0][8])==5896 and float(q('mass')[0][7])>12.5
    for x in q('loads'):near(float(x[4])-float(x[3]),x[5])
    for x in q('weigh'):near(float(x[2])-float(x[1]),x[3]);assert float(x[3])>0
    assert len(q('cg'))==120 and all(float(t[k])>0 for t in q('cg')for k in (8,9,10))
    assert all(float(r[7])<=float(r[8])for r in q('moments'))
    assert len(q('panels'))==48 and len(q('ribs'))==420
    assert len(q('diaphragms'))==8
    for d1 in q('diaphragms'):
        assert float(d1[3])<1e-6
        near(d1[4],.1)
    additive=2.5+total(q('diaphragms'),5)
    near(additive,33.780256)
    opt=min([r for r in q('ribs')if list(map(float,r[3:6]))==[104.4,2.,1330.]and float(r[8])<=.36],key=lambda v:float(v[11]))
    assert opt[:2]==['8','18'];near(opt[11],additive)
    assert kg+.150+additive/1000<12.5 and total(q('weigh'),2)+150+additive>12500
    # Check selected stacked dimensions by enumerating every supplied endpoint pair.
    from itertools import product
    f=table('BR/fit');params=table('BR/fit-input')
    assert total(f,5)==1056 and total(f,12)==3600000 and len(f)==36
    for t in f:
        code=t[0]
        limits=[tuple(map(float,v[3:5])) for v in params if v[0]==code and v[1]==t[2]]
        def outcome(x):
            if code in ('R1a','R2a','R3a'):return x[0]-(x[1]+x[2])/2-x[5]
            if code in ('R1b','R2b','R3b'):return x[0]+(x[1]+x[2])/2-sum(x[3:])
            if code=='R4':return (x[0]-x[1]-x[2])/2-x[3]
            if code=='R6':return ((x[0]+x[1])/5.995+x[2]/19.495+x[3]/3.995/60)*24+x[4]
            if code=='R13':return x[0]-x[1]+x[2]
            if code=='R14':return x[0]-x[1]/2-x[2]
            if code=='R15':return x[0]-(x[1]+x[2])/2-x[3]
            return sum(x)
        samples=list(map(outcome,product(*limits)))
        assert len(samples)==int(t[5])
        near(min(samples),t[6]);near(max(samples),t[7])
        ok=min(samples)>=float(t[3])-1e-10 and max(samples)<=float(t[4])+1e-10
        assert ok==(t[2]=='选配')==(t[-1]=='条件内')
    op=table('BR/gear')
    assert len(op)==9 and sum(t[8]=='试配窗' for t in op)==3
    for t in op:
        assert int(t[6])==241
        if t[8]=='试配窗':assert int(t[7])==0 and float(t[3])>1.2
    assert float(op[0][2])<0 and int(op[0][7])==241
    seat=[v for v in table('BR/rest/seat')if v[1]=='1.2']
    assert len(seat)==6 and 7200<floor(seat,9)<7400 and closes(seat,12)<129
    w=[v for v in table('BR/windows')if v[3]=='0.85']
    assert len(w)==5 and float(w[0][7])>390 and float(w[1][7])<130
    m=[r for r in table('BR/twist')if r[1]=='键中']
    assert len(m)==3 and float(m[0][5])>1.4 and float(m[2][5])<1.4
    for i in m:near(float(i[4])*3.22185,i[5],1e-5)
    for name,n,bad,count in [('pad',486,'读数目标',34),('set',243,'重选',111),('fatigue',576,'复核疲劳',128)]:
        rows=table('BR/'+name)
        assert len(rows)==n and sum(x[-1]==bad for x in rows)==count
    jobs=q('cases')
    assert len(jobs)==27 and [r[0]for r in jobs if r[12]=='条件内']==['零位托座','收腕转肩','静重力']
    assert float(jobs[3][1])>21 and jobs[-1][1]==''
    cr=q('corners')
    assert Counter(t[0]for t in cr)=={'零位托座':5184,'收腕转肩':1728}
    for j in jobs[:2]:
        selected=[s for s in cr if s[0]==j[0]]
        assert closes(selected,1)<=float(j[1])+1.e-6 and closes(selected,1)<10
    assert len(q('quadrature'))==6 and all(-1e-6<float(t[4])<.001 for t in q('quadrature'))
    dyn=q('dynamic')
    assert len(dyn)==12480
    for t in q('dynamic-summary'):
        subset=[v for v in dyn if float(v[37])==float(t[0])]
        assert len(subset)==int(t[1])
        assert sum(v[1]!='瞬态条件内' for v in subset)==int(t[2])==(0 if int(t[0]) else 767)
        for src,col in [(3,3),(5,4),(7,6),(8,7),(9,8),(10,9),(11,10),(19,11),(24,15),(27,18)]:near(closes(subset,src),t[col])
        if int(t[0]):
            assert closes(subset,3)<=.75 and closes(subset,10)<=5 and closes(subset,27)<=13.4
    assert len(q('explore'))==6144 and all(u[1]=='瞬态条件内' for u in q('explore'))
    assert len(q('bias-all'))==4992 and all(u[5]=='瞬态条件内'for u in q('bias-all'))
    assert sum(int(u[4])for u in q('bias'))==0 and len(q('bias-grid'))==117
    assert all(float(u[2])<=25 and u[3]=='瞬态条件内' for u in q('bias-grid'))
    assert len(q('native'))==76 and all(t[1]==t[2] and t[3]=='1' for t in q('native'))
    for key in ('J08','J18'):
        window=next(v for v in table('loom/return/window')if v[:3]==[key,'1.0','4.0'])
        assert int(Decimal(window[-1])*1000)==(12064 if key=='J08' else 12421)
    # Full lot charges use one pack price, never the per-robot prorated sum twice.
    market=q('market');bill=q('budget');cost=q('cost')
    assert len(market)==29 and len(bill)==61 and len(cost)==6
    assert len(set(x[0]for x in market))==29
    D=Decimal
    for t in market:
        assert t[11].startswith('https://') and t[12]
        if not t[7]:
            assert not any(t[8:11])
        else:
            assert abs(D(t[7])*D(t[3])/D(t[8])-D(t[9]))<=D('.005')
            assert D(t[10])==D(t[7])*math.ceil(D(t[3])/D(t[8]))
    for col,val in [(5,'5589.24'),(6,'8826.24'),(7,'17737.84')]:
        assert sum(D(t[col])for t in bill)==D(val)==D(cost[0][col-4])
    assert D(cost[1][2])-D(cost[0][2])==D('37.92')
    assert D(cost[3][2])==D('9355.92')==D(cost[0][2])+D('284.76')+D('244.92')
    assert all(0<D(t[1])<=D(t[2])<=D(t[3]) for t in cost)
    assert all(t[-1].startswith('https://')for t in bill[:54]if t[-1])
    print("24D assembly, limits, preload, inspection-only controls and mainland channel references verified")

def documents():
    with ZipFile(base / book) as z:
        assert z.testzip() is None
        wks = ET.fromstring(z.read("xl/workbook.xml")).findall(".//{*}sheet")
        assert len(wks)==25 and [s.attrib['name']for s in wks[-3:]]==['轴承货源','R6选配','P3重量与核价'] and [s.attrib['name'] for s in wks[:3]]==['24D评审','24D核价','24D渠道']
        formulas = 0
        for i in range(1, 26):
            tree = ET.fromstring(z.read(f"xl/worksheets/sheet{i}.xml"))
            formulas += len(tree.findall(".//{*}f"))
            cells = {c.attrib["r"]: c for c in tree.findall(".//{*}c")}
            assert all(c.get("t") != "e" for c in cells.values())
            def value(key):return cells[key].findtext('{*}v')
            def agrees(key,x):
                assert abs(float(value(key))-float(x))<.0001,(key,value(key),x)
            if i==1:
                for key,x in [('B5',5589.24),('C5',8826.24),('D5',17737.84),('E5',8826.24),('F5',8826.24),('G5',0),('C25',12344),('E25',12292.4143865),('F27',23.8053575)]:
                    agrees(key,x)
                for j,r in enumerate(table('BR/damper/cost')[:5],10):agrees('F'+str(j),r[2])
                assert all(value('D'+str(k))in(None,'')for k in range(18,25)) and value('G26')=='待称'
            if i==2:
                for j,r in enumerate(table('BR/damper/budget'),5):
                    assert value('A'+str(j))==r[0] and value('I'+str(j))in(None,'')
                    for col,k in zip('FGHJ',(5,6,7,6)):agrees(col+str(j),r[k])
                    assert value('K'+str(j))=='待询价'
                assert value('K66')=='0' and value('I66')=='0'
            if i==3:
                for j,r in enumerate(table('BR/damper/market'),5):
                    for col,idx in zip('ABCEFGLM',(0,1,2,4,5,6,11,12)):assert value(col+str(j))==r[idx]
                    if r[7]:
                        for col,idx in zip('HIJK',(7,8,9,10)):agrees(col+str(j),r[idx])
            i-=3
            if i == 1:
                assert Decimal(cells["C5"].findtext("{*}v")) == Decimal("8194.4")
            if i == 2:
                for addr, value in [("L35","47.8"),("N35","161"),("F35","208.8")]:
                    assert abs(Decimal(cells[addr].findtext("{*}v"))-Decimal(value)) < Decimal(".001")
            if i == 3:
                assert int(cells["C12"].findtext("{*}v")) == 12441
            if i == 11:
                for j,row in enumerate(table("imports"),5):
                    for idx in (1,2,3,6,11):
                        assert cells[chr(65+idx)+str(j)].findtext("{*}v")==row[idx]
            if i == 12:
                for j,row in enumerate(table("fit-plan"),5):
                    def val(ch):return cells[ch+str(j)].findtext("{*}v")
                    assert val("A")==row[0] and val("L")=="未录入"
                    assert all(val(k) in (None,"") for k in "GHI")
                    assert all(Decimal(val(ch))==Decimal(row[p]) for ch,p in zip("DEFMN",(5,6,7,3,4)))
            if i in (13,15):
                for j,row in enumerate(table("stable/parts" if i==13 else "triple/parts"),5):
                    for col,idx in zip("ABCDEHI",(1,3,4,5,2,7,9)):
                        assert cells[col+str(j)].findtext("{*}v")==row[idx]
                    assert cells["F"+str(j)].findtext("{*}v") in (None,"")
                    assert cells["G"+str(j)].find("{*}f") is not None
                for addr,value in [("E17","26" if i==13 else "46"),("G17","缺单价"),("F20","139"),("G20","待核")]:
                    assert cells[addr].findtext("{*}v")==value
            if i == 14:
                for addr,value in (("D5","549"),("E5","0"),("L5","8439.32"),("F7","5167.72"),
                                   ("B13","549"),("C13","793.92"),("J7","0"),("K7","244.92")):
                    assert abs(Decimal(cells[addr].findtext("{*}v"))-Decimal(value))<Decimal(".001")
            if i == 16:
                for addr,value in (("D5","32"),("D6","72"),("F7","待核"),("I6","请补齐核价"),("I12","待称")):
                    assert cells[addr].findtext("{*}v")==value
                assert abs(float(cells["B13"].findtext("{*}v"))-23.028675875)<1e-6
                assert all(cells[ch+str(r)].findtext("{*}v") in (None,"") for r in [11,12]for ch in "BCD")
            if i == 17:
                for addr,value in (('C36','198'),('D36','缺单价'),('G36','待核'),('L5','待补齐'),('B39','0')):
                    assert cells[addr].findtext('{*}v')==value
                assert abs(float(cells['I39'].findtext('{*}v'))-113.5205143)<1e-6
                assert all(cells[s+str(j)].findtext('{*}v')in(None,'')for s in 'HI' for j in range(5,33))
            if i == 18:
                for n in range(4):
                    for addr,first in [('K',5),('K',12),('K',19),('H',26)]:
                        assert cells[addr+str(n+first)].findtext('{*}v')=='待录入'
            if i == 19:
                for j,q in enumerate(table('loom/market'),5):
                    assert all(cells[chr(65+k)+str(j)].findtext('{*}v')==v for k,v in enumerate(q))
            if i == 20:
                for j,r in enumerate(table('BR/damper/landed'),5):
                    for k in range(6):assert value(chr(65+k)+str(j))==r[k]
                    for k in range(6,12):agrees(chr(65+k)+str(j),r[k])
                    assert value('N'+str(j))==r[13]
            if i == 21:
                for col in 'FG':
                    assert all(value(col+str(j)) in (None,'')for j in range(5,23))
                assert all(value('H'+str(j))=='待测'for j in range(5,23))
                assert value('H31')=='缺测试'
                agrees('E31',18);agrees('D12',.14);agrees('D19',6)
                agrees('G26',.13718704);agrees('H26',.00281296)
            if i==25:
                agrees('B12',12282.889813);agrees('C12',12335);agrees('E14',15)
                agrees('F21',8995.24);agrees('F24',9524.92)
                assert value('F12')=='待称'and value('G21')=='仍含估算'
        assert formulas >= 1380
    manual=(base/guide).read_text("utf8")
    for target in re.findall(r"\]\(([^)]*)\)",manual):
        if target.startswith(("https://","http://","#")):continue
        item=((base/guide).parent/target.split("#")[0]).resolve()
        assert item.is_relative_to(base) and item.exists(),target
    pdf = (base / report).read_bytes()
    pages = len(re.findall(rb"/Type\s*/Page\b", pdf))
    assert pages >= (22 if "--preview" in sys.argv else 40) and pdf.startswith(b"%PDF-") and pdf.rstrip().endswith(b"%%EOF")
    print(f"Review: {pages} pages; workbook: 25 worksheets with {formulas} formulas")


def run(sealed=True,preview=False):
    if not __debug__:
        raise SystemExit("Please rerun without the Python optimization flag.")
    if sealed:
        check_manifest()
    d = module("data")
    assert d["release"] is (not preview)
    if preview:d={k:v for k,v in d.items() if v!=[['等待本轮结果']]}
    for key in ("W35-gauge","C02-pack","C02-exchange","fit-plan","fit-links","fit-service","bands","missions", "recovery", "risks", "budget", "maintenance", "imports", "vendor-orders", "domestic", "kicad", "W35-catch", "tolerance", "range"):
        assert d[key][1:] == table(key), key
    assemblies(d)
    safety()
    metrology()
    replay()
    boards()
    trial_cards(d)
    circuits(d)
    receiver(d)
    square7(d)
    costing_trials()
    missions(d)
    costs()
    loomcheck(d)
    design_d(d)
    durable_d(d,preview)
    documents()
    if preview:
        print('SIM 24 partial audit only. Full replay and seal pending.')
        return
    print("SIM 24 software checks passed. No manufacturing or procurement approval.")


if __name__ == "__main__":
    run("--before-seal" not in sys.argv and "--preview" not in sys.argv, "--preview" in sys.argv)
