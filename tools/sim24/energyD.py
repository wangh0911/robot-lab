"""24D-R6. Route-specific duty and thermal check at faster discharge limits.
Off-board simulation, no energy recovery credit and no battery chemistry claim.
"""
from energy import endurance,temperatures,replay
from life import table,values,save,modes,f
from math import pi,ceil,floor,exp
from itertools import product
import numpy as np
import sys
B='BR/damper/'
who='P3'if '--p3'in sys.argv else'R6'
P=B+who.lower()+'-'
def readlog():
    bins=[]
    for key,n,title in modes:
        rows=table(P+'logs/'+key+'-duty')
        assert set(int(a['order'])for a in rows)==set(range(1,n+1))
        for a in rows:
            z=values(a,'dt','m','rad','wristMm','gapMm','holdingSec','leftM','rightM','kineticLostJ','releaseS','peakW','peakBeltMps','returnMm','lowerMm','events')
            assert 0<z[0]<=1 and 0<=z[9]<=z[0]+1e-6
            assert z[-3]/6+z[-2]/16.7551608<=z[0]+2e-6
            assert float(a['peakReturn'])<=6.00001 and float(a['peakLower'])<=16.756
            bins.append((key,int(a['order']),*z))
    assert sum(r[-1]for r in bins)==384
    return bins
def service():
    h=['路线','手臂','半径mm','循环折减','实际单','本臂执行次数','本臂总行程m','阻尼等效每单',
       '当轮等效','复查单数','十万等效至单','二十万单等效','复查区间数','换件数假设','备注']
    a=[h];b=[['单号','左累计','右累计','左下一复查','右下一复查','左累计置换','右累计置换']]
    rec=table(P+'path')
    assert len(rec)==96
    # One comparison cycle is one full turn out plus one turn back.
    # Other vendor strokes require a different conversion. Never infer fatigue life.
    for key,hand,R,ratio in product(['合计',*[q[0]for q in modes]],('左','右'),(7.8,8.2),(.50,1.)):
        mm=np.array([float(q[hand+'腕程mm'])for q in rec if key=='合计' or q['场景']==key])
        load=mm*.8/(4*pi*R)
        per=np.mean(load)
        if not per:
            a.append([key,hand,R,ratio,len(mm),0,0,0,0,'','',0,0,0,'本序列未使用'])
            continue
        point=30000*ratio
        horizon=100000*ratio
        extended=np.tile(load,ceil(200000/len(mm)))[:200000].cumsum()
        def first(level):
            j=int(extended.searchsorted(level))
            return j+1 if j<len(extended)else ''
        a.append([key,hand,R,ratio,len(mm),int((mm>0).sum()),f(mm.sum()/1000),f(per),f(load.sum()),
                  first(point),first(horizon),f(extended[-1]),ceil(extended[-1]/point),floor(extended[-1]/horizon),
                  '重复同序列，折减后阈值计次，含回程。仅行程对照'])
    # The alert is at the first order crossing a threshold. It must be inspected before starting it.
    total=[]
    for k in ('左腕程mm','右腕程mm'):
        total.append(np.tile(np.array([float(q[k])for q in rec]),2084)[:200000].cumsum()*.8/(4*pi*7.8))
    for i in [1,96,1000,2000,5000,10000,20000,50000,100000,150000,200000]:
        row=[x[i-1]for x in total]
        b.append([i,*map(f,row),*[f(15000-x%15000)for x in row],*[floor(x/50000)for x in row]])
    save(P+'service.csv',a);save(P+'usage.csv',b)
    print('duty',a[1][1:14],a[5][1:14])
def summaries(options):
    orders=table(P+'orders');prior=table(B+'nav')
    checks=table(P+'path')
    assert len(orders)==len(prior)==len(checks)==96
    a=[['场景','单号','授权','24D秒',who+'秒','增量秒','可补秒','剩余秒','24D米',who+'米','落点mm','净空mm','单次最长s','时限','此单Wh']]
    summary=[['序列','单数','杯','盒','24D秒',who+'秒','增加秒','增加百分比','超260秒单','最少时限余秒','行程m','礼让','落点P95mm','落点最大mm','插值下界mm','最长通电s','脉冲数','总通电s','双臂总行程m']]
    for r,q,p in zip(orders,prior,checks):
        assert q['序列']=='d'+r['场景']+'.csv'and q['授权']==r['授权']==p['口令'] and q['单号']==r['单号']==p['序号']
        t,b,c=map(float,[r['用时s'],q['用时s'],r['实际补时s']])
        v=[s for s in options[1]if s[0]==r['场景']and s[1]==int(r['单号'])]
        wh=sum(s[4]for s in v)
        assert abs(sum(s[2]for s in v)-t)<.0001 and abs(sum(s[16]for s in v)-.24)<.000001
        a.append([r['场景'],r['单号'],r['授权'],b,t,f(t-b),c,f(260+c-t),q['行程m'],r['行程m'],r['落点mm'],p['插值下界mm'],r['最长连通s'],
                  '按实际收腕补时'if t>260 else '原时限内',f(wh)])
    for k in [x[0] for x in modes]+['合计']:
        rr=[r for r in a[1:]if k=='合计' or r[0]==k]
        def vals(j):return np.array([float(r[j])for r in rr])
        b,t=vals(3).sum(),vals(4).sum()
        cups=sum('杯'in r[2]for r in rr)
        nm=sum(int(x['礼让'])for x in orders if k=='合计' or x['场景']==k)
        on=sum(x[15]for x in options[1]if k=='合计' or x[0]==k)
        travel=sum(float(x['腕程mm']) for x in orders if k=='合计' or x['场景']==k)
        summary.append([k,len(rr),cups,len(rr)-cups,f(b),f(t),f(t-b),f((t/b-1)*100,3),int((vals(4)>260).sum()),
            f(vals(7).min()),f(vals(9).sum()),nm,f(np.percentile(vals(10),95)),f(vals(10).max()),f(vals(11).min()),
            f(vals(12).max()),4*len(rr),f(on),f(travel/1000)])
    save(P+'time.csv',a);save(P+'summary.csv',summary)
    print('mission',summary[-1])
def thermal_sensitivity(options):
    # Resolve the two physical coils separately. Upper envelope for each
    # in its 1s bin: locate all heating last with the highest level last.
    # Identical order can draw at most one arm. The new order resets no heat.
    rec=table(P+'path')
    hand={(q['场景'],int(q['序号'])):int(float(q['右腕程mm'])>0)for q in rec}
    assert all((float(q['右腕程mm'])>0)^(float(q['左腕程mm'])>0)for q in rec)
    profile=np.array([[q[2],q[15],q[16],hand[q[:2]]]for q in options[1]])
    r=[['环境℃','热阻K每W','等效热容J每K','保持W','左峰℃','右峰℃','首次越70秒','占空比','状态']]
    rows=list(product([25,35,40,45],[14,17,19,24],[7,10,13],[1.225,1.40,2.30,3.40,6.25]))
    tab=np.array(rows);env,R,C,power=tab.T
    # Lossless, isolated RC first-order upper screen for an arbitrary
    # arrangement inside a bin. Put an on interval at either end to bound
    # both the maximum during that bin and the temperature at the next bin.
    temp=np.array([env.copy(),env.copy()]);top=temp.copy()
    early=np.zeros(len(rows));clock=0;on=0
    factors={}
    def multiplier(t):
        k=round(t,6)
        if k not in factors:factors[k]=np.exp(-k/(R*C))
        return factors[k]
    for dt,h,p,i in np.tile(profile,(int(28800/profile[:,0].sum())+2,1)):
        if clock>=28800:break
        i=int(i);other=1-i
        left=multiplier(dt-h);hold=multiplier(h-p);burst=multiplier(p)
        inc=R*(power*(1-hold)*burst+19.044*(1-burst))
        peak=env+(temp[i]-env)*hold*burst+inc
        temp[i]=env+(temp[i]-env)*left*hold*burst+inc
        temp[other]=env+(temp[other]-env)*multiplier(dt)
        top[i]=np.maximum(top[i],peak)
        clock+=dt;on+=h
        early[(early==0)&(peak>=70)]=clock
    for i,desc in enumerate(rows):
        r.append([*desc,f(top[0][i],4),f(top[1][i],4),f(early[i],2)if early[i]else'',f(on/clock),'锁停'if early[i]else '初筛内'])
    save(P+'coil.csv',r)
    print('coil',len(rows),sum(q[-1]=='锁停'for q in r))
def main():
    logs=readlog()
    opts=endurance(logs,P,mass_kg=12.5)
    assert abs(sum(a[16]for a in opts[0])-384*.06)<1e-6
    temperatures(opts,P)
    summaries(opts);service();thermal_sensitivity(opts)
if __name__=='__main__':main()
