"""Independent sensitivity to loss of a prestressed actuator and of a flexural preload.
Run with --damper. This does not add stored energy to the earlier work bound.
No motor or brake torque after t=0. Preloads are affine static deformations.
"""
from brdyn import *
from collections import Counter

def trials():
    # Three active lengths and reversal at both speed limits. The released
    # forces may oppose one another. The bound on each is an input, not a rating.
    for c,L,v,phase,d,cap in product(basis(),(0.,109.,218.),(-16.756,16.756),(.02,1.),(75.,115.),(6.6,7.4)):
        yield replace(c,extension=L,speed=v,phase=phase,damping=d,take=.22,cap=cap)
def run():
    assert damped
    scenarios=list(trials())
    jobs=[(s,c,t,s*b*.5,s*h*1.3)for s in (0.,.25,.5,1.)for t,c in enumerate(scenarios,1)
                for b,h in (product((-1,1),repeat=2)if s else [(0,0)])]
    print('jobs',len(jobs),flush=True)
    cols,p,_=solve([v[1]for v in jobs],dt=.000025,duration=.120,initial_bias=[v[3:]for v in jobs])
    res=[]
    def why(row,c):
        bad=check(row,c)
        fail=[]if bad=='瞬态条件内'else[bad]
        if row[18]>70:fail.append('初始预载')
        return '、'.join(fail)or'瞬态条件内'
    for i,((s,c,t,b,h),r0)in enumerate(zip(jobs,p),1):
        res.append([i,t,s,b,h,why(r0,c),*fp(r0),*c.__dict__.values()])
    head=['编号','参照号','比例','卸除力矩Nm','卸除弯曲力N','结论',*cols,'伸腕','克','振型指数','模态附加kg','鼓折算kg','弯曲柔度','座刚度','力臂','阻尼比',
             '放绳阻尼','锚弹性','锚阻尼','响应','初速','摩擦','齿相','初空行程','限力假设N']
    write('damper/bias-all',','.join(head),res)
    details=[]
    ids=set()
    for scale in (0.,.25,.5,1.):
        ix=np.array([i for i,job in enumerate(jobs)if job[0]==scale])
        q=p[ix]
        outcomes=Counter(res[i][5] for i in ix)
        failures=sum(n for key,n in outcomes.items() if key!='瞬态条件内')
        print(scale,len(ix),outcomes,flush=True)
        details.append([scale,scale*.5,scale*1.3,len(ix),failures,*fp([max(q[:,j])for j in (1,3,5,6,7,8,9,17,18,22)]),
            int(sum(q[:,20]>0)),int(sum(q[:,8]>5)),int(sum(q[:,22]>.020))])
        for j in (1,3,5,6,7,8,9,17,18,20,22):
            ids.add(int(ix[np.argmax(q[:,j])]))
    write('damper/bias','比例,卸除Nm,弯曲N,组合,拒绝,退爪末位mm,候选止齿前mm每秒,下落mm,锚行程mm,绳力N,单指N,座反力N,能差mJ,初载N,离座mm,反向例,握持拒绝,离座超界',details)
    ids=sorted(ids)
    scan=[]
    for step in (25.,12.5,6.25):
        _,a,_=solve([jobs[i][1]for i in ids],dt=step*1e-6,duration=.120,initial_bias=[jobs[i][3:]for i in ids])
        for i,q in zip(ids,a):scan.append([i+1,jobs[i][0],step,why(q,jobs[i][1]),*fp(q)])
    write('damper/bias-grid',','.join(['编号','比例','步长微秒','结论',*cols]),scan)
    print(len(ids),'extremes',flush=True)
if __name__=='__main__':run()
