"""Wear inspection sensitivity for the tightened selective-fit trial only.
The original six wear budgets stay as independent, unmodified references.
"""
import numpy as np
from math import floor
from metrology import read, write


def run():
    spectrum=read("spectrum")
    assert len(spectrum)==96
    # Same scenario draws as life.py. Ignore any credit for sharing across arms.
    indices=np.random.default_rng(240650).integers(0,len(spectrum),200000)
    direct = {r[0]:r for r in read("wear") if r[2:4]==["200000","1"]}
    nominal = {r[0]:r for r in read("maintenance") if r[2]=="1"}
    # The operating budget represents anticipated drift AFTER fit inspection.
    # A separate error bound on subsequent wear measurement is charged against
    # that drift budget. No time-based inspection can replace a damage stop.
    sets = [
       ("W11","单面等效磨耗", .015,.002, 2e-5,18,50,15.8*9, [float(r[9])*.001/3 for r in spectrum],
        "恒载 18 N，每级分担等程。最差一节承担全行程按 3 倍系数对照"),
       ("C02","单面导套磨损", .001,.00025, 1e-5,.8,850,2.77*3.3, [float(r[17])*.00224 for r in spectrum],
        "侧向 0.8 N。每面独立核对。需证明可分辨 0.25 µm 的磨损增量，否则不采用该配组假设")]
    table=[["编号","量测项目","磨耗倍率","原停用限mm","新预留mm","磨耗误差±mm","读数上限mm","首检单数","预约单数",
            "20万单预防换件批次","首批更换前已运行单数","峰值含误差mm","到限超差次数","说明"]]
    events=[["编号","倍率","批次","换前单数","该批运行单数","换前最大读数mm","含误差上界mm","下一单会超预防线"]]
    for k,label,drift,u,c,f,h,a,length,comment in sets:
        step=np.array(length)*c*f*1000/h/a
        assert abs(float(step[indices].sum())-float(direct[k][9]))<1e-7
        assert floor(.30*float(direct[k][10])/step.max())==int(nominal[k][4])
        usable=drift-u
        assert 0<usable<drift<float(direct[k][10])
        for mult in [1,3,10]:
            # Plan from the maximum recorded one-order exposure. The trace uses
            # a virtual continuous counter and an 80% preventive replacement trigger.
            one=mult*step.max()
            first=floor(.30*usable/one)
            reserve=floor(.70*usable/one)
            totals=np.concatenate([[0.],np.cumsum(mult*step[indices])])
            n=0
            count=0
            peak=0
            first_replace=None
            bad=0
            while n<200000:
                stop=min(200000,int(np.searchsorted(totals,totals[n]+.8*usable,side="left"))-1)
                assert stop>n
                before=totals[stop]-totals[n]
                peak=max(peak,before+u)
                bad+=int(before+u>=drift)
                if stop<200000:
                    count+=1
                    if first_replace is None:first_replace=stop
                    assert before<.80*usable and totals[stop+1]-totals[n]>=.8*usable-1e-11
                    events.append([k,mult,count,stop,stop-n,round(before,10),round(before+u,10),"是"])
                n=stop
            assert bad==0 and peak<drift and first>0
            table.append([k,label,mult,direct[k][10],drift,u,round(usable,9),first,reserve,count,
                          first_replace or "",round(peak,10),bad,comment])
            print(k,mult,"inspect/book/replacements",first,reserve,count)
    write("fit-service",table)
    write("fit-events",events)


if __name__=="__main__":run()
