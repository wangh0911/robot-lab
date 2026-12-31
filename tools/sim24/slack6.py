"""P3 assembly practicability. Probe lash/misalignment using retained adverse
points, then run the full 2^17 by eight independent corner groups and a seeded
interior search only for selected windows. Run with --damper. No hardware.
"""
import pdynamic as dyn
from pdynamic import *
from collections import Counter
from itertools import product
def start():
    data=read('BR/damper/tube-inventory')
    brdyn.w=np.array([[float(q[2])*.001,float(q[5])*.001,(382-float(q[4]))*.001,brdyn.fraction(q[7])]for q in data if q[6]=='1'])
    brdyn.system.cache_clear()
    cornerD.constant.cache_clear()
    return build()
low,high=41.777/8.2,56.517/7.8
def bads():
    # Distinct previously retained extremes. Keep input dimensions unchanged
    # except for explicit settings of load, backlash and clutch limits.
    points={}
    for kind in ['bridge-force-extreme','r6-extreme','hunt-r6-grid','tube-force-extreme']:
        for q in read('BR/damper/'+kind):
            c=Trial(*map(float,q[6:24]))
            a,b=map(float,q[4:6])
            if c.payload in (150.,0.) or kind=='hunt-r6-grid':
                v=(replace(c,payload=150,cap=low if c.cap<6.8 else high,take=0),a,b)
                points[v]=1
    return list(points)
def screen(fn):
    sources=bads();out=[];bad=[]
    for mass in (150.,120.,90.,0.):
        for gap in (.14,.16,.18,.20,.22,.24,.26,.28,.30,.35,.40,.50,.60,.80,1.40):
            cases=[(replace(c,payload=mass,take=gap),a,b)for c,a,b in sources]
            z=simulate(fn,cases)
            issues=Counter(criteria(p,c)for (c,a,b),p in zip(cases,z))
            peak=z.max(0)
            good=issues.pop('瞬态条件内',0)
            out.append([mass,gap,len(cases),len(cases)-good,*fp(peak[[1,3,5,6,7,8,22]]),'/'.join(issues)or '复算内'])
            if issues:
                i=next(i for i in range(len(cases))if criteria(z[i],cases[i][0])!='瞬态条件内')
                c,t,f=cases[i]
                bad.append([mass,gap,criteria(z[i],c),t,f,*astuple(c),*fp(z[i])])
        print(mass,[(q[1],q[3],q[9],q[-1])for q in out[-15:]],flush=True)
    write('damper/tube-gap','质量g,总空程mm,样本,超界,末位mm,入齿速度mm每秒,下移mm,锚行程mm,绳力N,指力N,离座mm,筛查',out)
    write('damper/tube-gap-fail',','.join(['质量g','总空程mm','原因','预扭矩','预弯力',*Trial.__annotations__,*labels()]),bad)
def tolerate(fn,lash,code,full):
    k='tube-'+code
    def groups():
        for label,cases in duty():
            rs=[(replace(c,take=lash if c.take else 0.,cap=low if c.cap<7 else high),a,b)for c,a,b in cases]
            yield label,rs
    old=huntD.bounds
    def limits(name):
        lim=old(name)
        lim[15]=(0.,lash)
        lim[16]=(low,high)
        return lim
    try:
        huntD.bounds=limits
        huntD.search(fn,'r6',k+'-hunt')
    finally:huntD.bounds=old
    if full:summarize(fn,k+'-force',code,groups())
if __name__=='__main__':
    assert damped
    fn=start()
    if '--lash'in sys.argv:
        value=int(sys.argv[sys.argv.index('--lash')+1])
        assert 140<value<=800
        tolerate(fn,value*.001,'L'+str(value),'--full'in sys.argv)
    else:screen(fn)
