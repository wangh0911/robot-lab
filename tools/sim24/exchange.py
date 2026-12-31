"""Same single-side duty, two supply scopes. No claims of field life.
Whole-cartridge exchange avoids user lapping. It cannot waive supplier checks.
"""
from decimal import Decimal as D, ROUND_CEILING
from itertools import product
from metrology import read, write


def count_below(lim, unit):
    return int((lim/unit).to_integral_value(rounding=ROUND_CEILING))-1


def run():
    ref = read("spectrum")
    pulses={int(r[17]) for r in ref}
    assert len(ref)==96 and pulses=={4}
    detail = [r for r in read("W35-cost") if r[1].startswith(("W35.","W38-C/"))]
    assert len(detail)==5 and all(r[0]=="36" and r[3]=="2" for r in detail)
    pair, = [r for r in detail if r[1]=="W38-C/C02"]
    bare = [D(pair[i])/2 for i in [5,6,7]]
    complete = [sum(D(r[i]) for r in detail)/2 for i in [5,6,7]]
    assert bare==[14,43,130] and complete==[55,156,440]
    packages=[["换件范围","低位元","中位元","高位元","件数口径","供应要求","不可省略项"]]
    packages.append(["配磨副",*bare,"单侧 C02 和 W38-C 组合","专业返修时配磨测量，留存导套与锁舌配组号","再次复装、加载偏置、入槽、回位时间、净力和冲击复核"])
    packages.append(["预配总成",*complete,"一侧 W35-C 加 W38-C","原厂按图预装、给出配组号与检验记录。无已核实的现成商品","到货复核，安装后仍须测侧隙、偏置与退磁等。外部安全绳另查"])
    write("C02-pack",packages)
    records=[["磨耗倍率","侧向力N","每单退爪次数","等效单数","磨深µm每万次","预防上限次","整单上限",
              "换件批次","配磨副材料元","预配总成材料元","差额元","单批差额元","摩擦系数上限","初步复核","说明"]]
    # Same post-fit per-face allowance as fit-service, same 80% scheduling convention.
    service={int(r[2]):r for r in read("fit-service") if r[0]=="C02"}
    for mult,force,ops,n in product([1,3,10],[D(".8"),D("2"),D("5")],[4,6,8],[10000,100000,200000]):
        q=service[mult]
        # Operating wear from each 1.12 mm out-and-return pulse. All on one side.
        wear=D(".00001")*mult*force*D("2.24")/(850*D("2.77")*D("3.3"))
        stop=D(q[6])*D(".8")
        max_pulses=count_below(stop,wear)
        slots=max_pulses//ops
        swaps=(n-1)//slots
        assert slots>0 and slots*ops*wear<stop<=(slots+1)*ops*wear
        if n==200000 and ops==4 and force==D(".8"):
            assert swaps==int(q[9]) and slots==int(q[10])
        # This is an upper bound, consuming the entire mechanical resistance budget.
        # Higher loads are negative controls unless validated by measurements.
        mu=D(".25")/force
        critical="需核阻力" if force==D(".8") else "偏压对照，禁止外推"
        records.append([mult,force,ops,n,round(wear*1000*10000,7),max_pulses,slots,swaps,
                        swaps*bare[1],swaps*complete[1],swaps*(complete[1]-bare[1]),
                        complete[1]-bare[1],mu,critical,
                        "受力侧独立计数。仅算新增备件材料，未含专用检具、复检工时、运费、停机和其他损伤。不授权运行。"])
    write("C02-exchange",records)
    print("C02",len(records)-1,"variants. First case at 200k",records[3][5:13])


if __name__=="__main__":run()
