"""Selective indication bands for the review baseline plus linked worst cases.

Values are *proposed* virtual gauge readings. Standard library only. No machining
capability, material data, uncertainty traceability or operating approval is inferred.
"""
import math
from itertools import product
from metrology import read, write, bounds, assess, fixtures, root
import json

# Proposed robust bands on indicated values. Extra terms are drift AFTER inspection,
# separate from the measurement error. Other rows reuse endpoints already conditioned
# on the thermal load or assembled state in tolerance.csv.
plan = {
    "W1": (.022,.055,0,.015,"热湿后配导带，另留 15 µm 等效磨耗。到期重检，不自动补垫"),
    "W4": (.596,.604,0,0,"冷热态、带载全周分别复核插入量"),
    "W5": (.480,.520,0,0,"净距另以行程减插入量核对，退爪后复测"),
    "W6": (.121,.219,0,0,"在最大偏心与鼻宽两端复核，含预期磨损"),
    "C1": (.018,.019,0,.002,"导套初选。每面额外磨损上界 1 µm，早于单面 2 µm 停用值"),
    "C2": (-.034,.034,.002*(.5+1.95/3.3),.002*(.5+1.95/3.3),"带载偏置读数。两面各新增不超过 1 µm，另验非对称磨损"),
    "C3": (.100,.110,0,0,"有效厚度含压合与温漂等效值"),
    "C4": (1.185,1.225,0,0,"起始气隙以行程加隔磁片复算，并复核吸力"),
    "C5": (.086,.094,0,0,"磁环各侧分别查冷热态及偏磨，不能只算直径"),
    "C6": (.456,.464,0,0,"热处理后全高配磨，含鼻尖磨损，核最小强度"),
    "C7": (1.096,1.104,0,0,"调整 C14 后核端点和锁止位置"),
    "C8": (.047,.073,0,0,"含歪斜和角部间隙，验证加载无卡滞"),
    "C9": (2.82,2.88,0,0,"压缩工位冷热态和老化后均需测力，另核退磁净回位力"),
    "S1": (34.65,35.35,2.25,2.25,"留温度 0.35 N、偏载 0.65 N、磨损与松弛 1.25 N"),
    "S3": (.036,.045,.010,.022,"温变双向 10 µm，正向另留 12 µm 磨耗，60 µm 预警"),
    "H2": (-.080,.080,0,0,"轴向量规配垫，固定扭矩下复查"),
}
# A fixed contact stop takes precedence over inclusive drawing limits.
def accept(key, a, b, lo, hi):
    if a < lo-1e-10 or b > hi+1e-10:
        return False
    if key == "C1":return b < .024-1e-10
    if key == "C2":return max(abs(a),abs(b)) < .04-1e-10
    if key == "S3":return b < .070-1e-10
    if key == "W1":return b < .076-1e-10
    return True


def build():
    data = {r[0]:r for r in read("tolerance") if r[3]=="选配"}
    narrow = {r[0] for r in read("bands") if r[3]=="1" and r[13]=="收紧选配"}
    assert set(plan)==narrow|{"W1"}
    result = [["编号","测量项目","单位","设计下限","设计上限","建议读数小","建议读数大","总误差±",
               "后续负漂移","后续正漂移","投影小","投影大","本项结果","双倍误差","处置","额外条件"]]
    intervals = {}
    for k,r in data.items():
        lo, hi = map(float,r[4:6])
        a, b, lowdrift, highdrift, note = plan.get(k,(*map(float,r[6:8]),0.,0.,r[14]))
        u = float(bounds[k])
        def interval(m):
            return (0 if k=="W7" else a-u*m-lowdrift), b+u*m+highdrift
        x,y = intervals[k]=interval(1)
        assert accept(k,x,y,lo,hi), k
        twice = accept(k,*interval(2),lo,hi)
        result.append([k,r[1],r[2],lo,hi,a,b,u,round(lowdrift,9),round(highdrift,9),
                       round(x,9),round(y,9),"条件内","条件内" if twice else "拒绝",
                       "量测收紧" if k in narrow else "预留磨耗" if k=="W1" else "保留",note])
    assert len(intervals)==38
    write("fit-plan",result)
    checks=[["关联量","单位","枚举数","最差小","最差大","复核下限","复核上限","结论","核算条件"]]
    def cross(label, values, lo, hi, note, unit="mm"):
        seq=list(values)
        assert min(seq)>=lo-1e-10 and max(seq)<=hi+1e-10,(label,min(seq),max(seq),lo,hi)
        checks.append([label,unit,len(seq),round(min(seq),9),round(max(seq),9),lo,hi,"条件内",note])
    cross("W5 净距",(s-insert for s,insert in product(intervals["C7"],intervals["W4"])),
          .480,.520,"行程 C7 减插入 W4。另以量规复测，读数和推算均需符合")
    cross("C4 起始气隙",(s+shim for s,shim in product(intervals["C7"],intervals["C3"])),
          1.185,1.225,"行程 C7 加隔磁片 C3，扣除测量误差后仍位于读数窗口")
    ratio=.5+1.95/3.3
    def biases():
        for x,y,assembly in product([0,.001], [0,.001], [.017,.020]):
            # Monotone on both triangles x>=y and x<=y, ratio is greater than 0.5.
            yield max(.036+ratio*(x+y),.013+ratio*(assembly+x+y))+.5*abs(x-y)
    offsets=list(biases())
    cross("C2 横向偏置", offsets,0,.040,"两面各 0 或 1 µm，按较大带载偏置加中心漂移。40 µm 即停用")
    assert max(offsets)<.04 and abs(max(offsets)-intervals["C2"][1])<1e-10
    cross("W6 槽口单侧净距",
          (10.25*func(alpha)-width/2+sign*offset for func,alpha,width,sign,offset in
           product([math.sin,math.tan],[.0385,.0395],intervals["C6"],[-1,1],offsets)),
          .123,.217,"含 0.002 mm 读数误差预留。弦投影至切向投影，用极限半角、鼻宽及两侧偏置包络")
    cross("W7 三段自由侧偏",
          (sum(g*(1+2*r/14.2) for r,g in zip((258,185,112),gaps)) for gaps in product(intervals["W1"],repeat=3)),
          0,6.6,"三个导带间隙同向叠加，量具对 W7 的误差另计")
    cross("C9 回位净力",(pre-res for pre,res in product(intervals["C9"],[0,.43])),
          2.30,2.92,"剩磁和摩擦合计暂取 0.43 N 上限，退磁时间须独立验证","N")
    cross("S1 最小与最大拖曳",(2*p*mu*r*eta for p,mu,r,eta in
          product(intervals["S1"],[.23,.36],[.00875,.0093],[.92,1])),
          .118496,.255,"两面，沿用油污前的摩擦和半径范围，须实测总拖曳","N·m")
    worst=assess(fixtures[-1],json.loads((root/"balance.json").read_text("utf8")))
    assert abs(worst[10]-max(offsets))<1e-7 and abs(worst[11]-intervals["C6"][1])<1e-7
    assert worst[15]>0 and not worst[16] and worst[17]<10 and worst[18]=="无"
    write("fit-links",checks)
    print("proposed",len(result)-1,"linked",len(checks)-1,"rejected at 2x",
          [r[0] for r in result[1:] if r[13]=="拒绝"])


if __name__=="__main__":build()
