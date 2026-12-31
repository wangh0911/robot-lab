"""P3 assembly audit on retained force, tolerance and wear scenarios.
All verification values are hypotheses. No tolerance equals measured data.
"""
from tubeguide import *
from collections import Counter
import hashlib,csv,sys
from pathlib import Path
def results():
    data=[]
    for name,key,lash,lo,hi in [('R6','r6',.14,6.6,7.4),('J','journal',.14,6.6,7.4),('P2','bridge',.14,41.777/8.2,56.517/7.8),
        ('P3','tube',.14,41.777/8.2,56.517/7.8),('P3 放宽','tube-L200',.20,41.777/8.2,56.517/7.8)]:
        def load(k):return read('BR/damper/'+key+k)
        raw=load('-force');steps=load('-force-grid');trial=load('-hunt-trials');grids=load('-hunt-grid')
        assert len(raw)>=8 and len(trial)==7*46 and len(grids)==231
        total=sum(int(q[3])for q in raw)
        num=sum(int(q[2])for q in trial)
        fail=sum(int(q[3])for q in raw if q[2]!='瞬态条件内')+sum(int(q[3])for q in trial)
        ng=sum(1 for q in steps if q[4]!='瞬态条件内')+sum(1 for q in grids if q[3]!='瞬态条件内')
        fm=max(float(q[9])for q in raw);peak=max(float(q[5])for q in trial)
        peakgrid=max([float(q[13])for q in steps]+[float(q[32])for q in grids])
        seat=max([float(q[14])for q in raw]+[float(q[6])for q in trial]+[float(q[27])for q in steps]+[float(q[46])for q in grids])
        # This is a bound on retained steps, not a maximum over every sample.
        required=max(fm,peak,peakgrid)
        data.append([name,*fp([lash,lo,hi]),total,num,fail,len(steps),len(grids),ng,*fp([fm,peak,peakgrid,required,5-required,seat]),
                    '余量不足'if required>4.7 else '假设内'])
    sheet('compare','方案,绳侧空程,平台低N,平台高N,角点,搜索,超界,角点复算,搜索复算,复算超界,角点单指N,搜索单指N,复算单指N,峰值N,距5N,离座mm,设计筛查',data)
    print('loads',[(q[0],q[13],q[15])for q in data])
    return data
def grip(cases):
    s=[];summary=[]
    for n in cases[-2:]:
        for label,choices in [('散装',[(.35,.45,.50,.55),(.10,.18,.25),(.0,.05,.10),(.0,.08,.15), (4.5,4.65,4.75,4.85,5.)]),
                ('试配',[(.50,.55),(.10,.18),(.0,.05),(.0,.00), (4.75,4.78,4.82)])]:
            start=len(s)
            for m,err,loss,peak,F in sorted(set(product(*choices))):
                demand=n[13]*.45/m
                available=(F-err)*(1-loss)
                actual=F+err+peak
                reasons=[]
                if demand>available:reasons.append('滑移')
                if actual>5:reasons.append('过夹')
                if demand>5:reasons.append('接触副不足')
                s.append([n[0],label,m,err,loss,peak,F,*fp([demand,available,actual,available-demand,5-actual]),'/'.join(reasons)or '区间内'])
            selected=s[start:]
            summary.append([n[0],label,len(selected),sum(q[-1]!='区间内'for q in selected),min(q[10]for q in selected),min(q[11]for q in selected)])
    # On the calibrated interval the total half-width 0.18 N must include
    # force sensing, quantisation, actuator overrun and both pads separately.
    sheet('pads','方案,组合,摩擦,测量包络N,松弛份额,额外过冲N,目标N,需求N,松弛后最少N,最大N,持物余量,限力余量,筛查',s)
    sheet('pad-max','方案,条件,组合,拒绝,最小握持余N,最小限力余N',summary)
    print('pads',summary)
def mating():
    rows=[];summary=[]
    for slack in (.14,.20):
        for u,v in [(.044,.010),(.046,.012)]:
            mark=len(rows)
            for pin,tab,e in product((.002,.003,.004,.006,.008,.010,.012,.014,.016,.02,.03,.05,.1),
                 (.003,.004,.006,.008,.010,.012,.014,.016,.02,.03,.05,.1),(.0005,.001,.0015,.002,.003,.004,.005,.006,.007,.008,.009,.010,.012,.015,.025,.05)):
                R=8.2
                # Compatible picked centres, .003 boundary D11 and .001 shaft.
                W=R*(u/(14.141*12/27)+v/5.10+.006/4.98+.002/5.96+pin/3+tab/4.10+1.25*radians(.06))+.010
                offset=min(pin,tab)/2
                ok=(offset>=e and W<=slack)
                rows.append([slack,u,v,pin,tab,e,*fp([offset,W,slack-W]),'两项内'if ok else '拒绝'])
            selected=rows[mark:];passed=[q for q in selected if q[-1]=='两项内']
            first=min([q for q in passed if q[5]==max(r[5]for r in passed)],key=lambda q:q[7])
            summary.append([slack,u,v,len(selected),len(passed),1000*first[5],first[3],first[4],first[7],first[8]])
    sheet('slot-fit','空程限mm,齿隙,W37,销槽差,耳槽差,偏心mm,可容偏心,空程和,空程余量,结论',rows)
    sheet('slot-max','空程限,齿隙,W37,组合,同时满足,最大试配偏心微米,销槽,耳槽,总空程,余量',summary)
    print('mating',summary)
if __name__=='__main__':
    grip(results());mating()
