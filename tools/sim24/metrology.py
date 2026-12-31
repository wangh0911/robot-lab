"""Illustrative indication-error budgets and independent W35-C envelope cases.

Run with Python 3.10+ without CAD packages. Units are mm, ms, g, N. This is
not a gauge capability study. Limits in tolerance.csv are never widened.
"""
import csv
import json
import math
from decimal import Decimal as D
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "docs/SIM24"


def read(name):
    with (root/(name+".csv")).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.reader(f))[1:]


def write(name, rows):
    with (root/(name+".csv")).open("w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerows(rows)


# Total assumed indication uncertainty at the point of decision, not per input.
# Apply once on the quantity under test, not once per manufacturing tolerance.
bounds = {
    "W1":".002","W2":".05","W3":".05","W4":".003","W5":".003","W6":".002","W7":".1",
    "C1":".001","C2":".002","C3":".002","C4":".004","C5":".002","C6":".002",
    "C7":".002","C8":".003","C9":".02",
    "G1":".005","G2":".005","G3":".003","G4":".003",
    "B1":".003","B2":".003","B3":".01","S1":".2","S2":".001","S3":".002",
    "T1":".02","T2":".05","E1":".02","E2":".02","H1":".01","H2":".01",
    "H3":".05","H4":".05","H5":".05","H6":".05","H7":".01","H8":"2",
}


def guard_bands():
    configured = [r for r in read("tolerance") if r[3]=="选配"]
    assert set(bounds) == {r[0] for r in configured} and len(configured)==38
    out = [["编号","特性","单位","误差倍率","假定总误差±","设计下限","设计上限","允许读数下限",
            "允许读数上限","选配端点小","选配端点大","下端需内缩","上端需内缩","判定","说明"]]
    for factor in (0,1,2):
        for row in configured:
            key, label, unit = row[:3]
            lo, hi, a, b = map(D,row[4:8])
            u = D(bounds[key])*factor
            # W7 is a nonnegative absolute displacement, with only an upper requirement.
            p, q = (lo if key=="W7" else lo+u), hi-u
            l, h = max(D(0),p-a), max(D(0),b-q)
            decision = "窗口不足" if p>=q else "收紧选配" if l or h else "覆盖原区间"
            note = ("W7 仅核上限。" if key=="W7" else "")
            if key=="C1":
                note += "此处只看设计公差。运行至 0.024 mm 须更换，投用还要预留磨损。"
            else:
                note += "将选配端点当成读数。仅核本量，不推算整机良率。"
            out.append([key,label,unit,factor,u,lo,hi,p,q,a,b,l,h,decision,note])
    write("bands", out)
    for k in range(3):
        bad = [r[0] for r in out[1:] if r[3]==k and r[13]!="覆盖原区间"]
        print("bands",k,"covered",38-len(bad),"narrow",len(bad)," ".join(bad))
    assert all(r[13]=="覆盖原区间" for r in out[1:] if r[3]==0)


# Same 150 g static shoulder displacement as arrest.bound(150,218,0).
def stopped_shoulder(b):
    m, _, y, z = b["arm"]
    gravity = 9.81*math.hypot(1.05*m*z/1000+.15*.384,1.05*(m*(.382-y/1000)+.218*b["wrist"])+.15*.367)
    net = 60*(2*32*.23*.00875*.92)-gravity
    assert net>0
    lash = .070/24+.0014
    return math.hypot(384,367)*(lash+(gravity*lash+.001)/net)


# Settings are hypothetical observations. Wear is additional TOTAL side play,
# not a value to add to each face. The clearance-derived offset and probe measure
# the same excursion. Use their upper envelope rather than adding them together.
fixtures = [
    #                 play  loaded  nose   g     N   delay  wear   multiplier
    ("内收配组",       .019, .032, .460, 1.68, 2.55, 8.0,  .002, 1),
    ("不计量测误差",   .023, .040, .470, 1.80, 2.30,10.0,     0, 0),
    ("相同读数计误差", .023, .040, .470, 1.80, 2.30,10.0,     0, 1),
    ("到期侧隙",       .021, .033, .460, 1.68, 2.55, 8.0,  .002, 1),
    ("单项超时",       .019, .032, .460, 1.68, 2.55, 9.9,  .002, 1),
    ("偏磨失捕",       .022, .058, .468, 1.78, 2.35, 9.8,     0, 1),
    ("仅偏置超界",     .019, .039, .460, 1.68, 2.55, 8.0,     0, 1),
    ("净力不足",       .019, .032, .460, 1.68, 2.33, 8.0,  .002, 1),
    ("动件过重",       .019, .032, .460, 1.79, 2.55, 8.0,  .002, 1),
    ("双倍误差",       .019, .032, .460, 1.68, 2.55, 8.0,  .002, 2),
    ("单面集中磨损",   .019, .032, .460, 1.68, 2.55, 8.0,  .002, 1, 100),
    ("偏置到限",       .019, .038, .460, 1.68, 2.55, 8.0,     0, 1),
    ("收紧后最差组",   .019, .034, .464, 1.76, 2.40, 9.5,  .002, 1),
]


def assess(case, b):
    label, play, eccentric, nose, grams, force, delay, growth, k = case[:9]
    skew = case[9] if len(case)>9 else 0
    centre_shift = growth*skew/200
    face = growth/2+centre_shift
    ratio = .5+1.95/3.3
    side = play + .001*k + growth
    offset = max(eccentric+.002*k+ratio*growth,ratio*side+.013)+centre_shift
    width, mass, net, ms = nose+.002*k, grams+.02*k, force-.05*k, delay+.2*k
    errors = []
    def limit(f, label):
        if not f:
            errors.append(label)
    limit(play-.001*k >= .016-1e-12 and side < .024-1e-12,"总侧隙")
    limit(face < .002-1e-12,"单面磨损")
    limit(offset < .040-1e-12,"尖端偏置")
    limit(nose-.002*k >= .450-1e-12 and width <= .470+1e-12,"鼻宽")
    limit(mass <= 1.80+1e-12,"动件")
    limit(net >= 2.30-1e-12,"净力")
    limit(ms <= 10+1e-12,"响应")
    v, g, pitch = 16.756, 9810, math.tau/48+.0008
    slot = .0385-math.asin((width/2+offset)/10.25)
    t = ms/1000+math.sqrt(1.1*mass/net/1e6)
    travel = v*t+.5*g*t*t
    last = travel+8.2*(pitch+2*(.0395-math.asin(.225/11)))
    fit = math.sqrt(.84*mass/net/1e6)
    spare = 1000*(2*slot*7.8/math.sqrt(v*v+2*g*last)-fit)
    # For each phase only the first complete opening after an interrupted one
    # can improve the result. Later teeth run faster and their windows shrink.
    def at(s):
        return 2*s/(math.sqrt(v*v+2*g*s)+v)
    misses = 0
    for radius in (7.8,8.2):
        for phase in range(4096):
            for turn in (0,1):
                centre = travel+radius*pitch*(turn+phase/4096)
                start = at(max(travel,centre-radius*slot))
                end = at(centre+radius*slot)
                if end-start >= fit:
                    break
            else:
                misses += 1
    limit(spare > 0 and not misses,"入槽")
    fall = stopped_shoulder(b)+last+.22+2.4
    peak = 9.81+1.45*((v*.001)**2+2*9.81*(last+.22)/1000)/(.002*2.1)
    cord = (1.1*(b["wrist"]+.1)+.15)*peak
    finger = .15*peak/.9
    limit(fall <= 10 and 2*cord <= 100 and finger <= 5,"载荷")
    def trim(x):return round(x,8)
    return [*case[:9],*map(trim,[side,offset,width,mass,net,ms,spare]),misses,
            trim(fall) if not errors else "", "、".join(errors) or "无",
            "拒绝" if errors else "仅本组条件内",skew,trim(face),
            trim(fall) if (errors==["尖端偏置"] and abs(offset-.040)<1e-12) else ""]


def envelope():
    b = json.loads((root/"balance.json").read_text("utf-8-sig"))
    output = [["假设情景","总侧隙mm","加载偏置mm","鼻宽mm","动件g","净力N","响应ms","预留总磨损mm","误差倍率",
               "侧隙上界mm","偏置上界mm","宽度上界mm","质量上界g","净力下界N","响应上界ms","窗口余量ms",
               "失捕相位","合规指端上界mm","超界项","软件筛查","偏磨百分比","单面磨损上界mm","仅设计边界对照mm"]]
    for case in fixtures:
        row = assess(case,b)
        print(row[0],row[15:])
        output.append(row)
    assert abs(output[2][22]-9.110722) < 1e-6 and output[6][16]==226
    assert {r[0] for r in output[1:] if not r[17]==""} == {"内收配组","双倍误差","收紧后最差组"}
    write("W35-gauge",output)


if __name__ == "__main__":
    guard_bands()
    envelope()
