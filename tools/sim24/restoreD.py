"""24D-R: paired acceptance of final drive lost motion and anchor response.
Original rejected corners remain on disk. No new credit for clamp force, grip
friction, motor, housing stop, rebound arrest or brakes. Run with --damper.
"""
from gripD import *
from dataclasses import astuple
from itertools import islice
def setup(code,c,T,F):
    # Design points for the revised anchor; the force versus displacement
    # specification has to be supplied at installed speed and temperature.
    if code in ('original',):return c,T,F
    if code=='slack':return replace(c,take=min(.14,c.take)),T,F
    v=replace(c,take=min(.14,c.take),absorp=7000 if c.absorp<9500 else 9000,fluid=12 if c.fluid<13 else 24)
    if code.startswith('d3'):v=replace(v,zeta=max(v.zeta,.035))
    if code.startswith('d4'):v=replace(v,zeta=max(v.zeta,.04))
    if code.startswith('d5'):v=replace(v,zeta=max(v.zeta,.05))
    return v,T,F
def reduce(tag,group,cases,p,why):
    out=[];edge=set();rejected=[]
    def extract(i):
        c,t,f=cases[i]
        return [tag,group,i+1,why[i],t,f,*astuple(c),*fp(p[i])]
    for verdict in sorted(set(why)):
        ids=np.array([i for i,v in enumerate(why)if v==verdict],int)
        m=p[ids]
        for j in (0,1,3,5,6,7,8,9,10,11,13,15,17,18,19,20,22,23,24,25):
            edge.add(ids[m[:,j].argmax()])
        edge.add(ids[m[:,4].argmin()])
        out.append([tag,group,verdict,len(m),*fp([m[:,j].max()for j in(1,3,5,6,7,8,9,11,17,18,22,25)])])
        if verdict!='瞬态条件内':
            rejected.extend(map(extract,ids))
    return out,sorted(edge),[extract(i)for i in sorted(edge)],rejected
def labels():
    return next(csv.reader((out/'BR/damper/dynamic.csv').open(encoding='utf-8-sig')))[2:28]
def summarize(fn,key,code,groups):
    headline='方案,工况,判定,组合,末位mm,入槽前峰速mm每秒,下落mm,锚压缩mm,绳力N,单指N,托座N,垫压缩mm,能差mJ,初载N,离座mm,齿面合力N'
    details=','.join(['方案','工况','角点','状态','初载Nm','预弯N',*Trial.__annotations__,*labels()])
    grid=','.join(['方案','工况','角点','步长微秒','判定',*labels()])
    summary=[];extremes=[];bad=[];comparison=[]
    for name,cases in groups:
        p,why=inspect(fn,cases,name)
        raw,ids,peaks,fails=reduce(code,name,cases,p,why)
        summary.extend(raw);extremes.extend(peaks);bad.extend(fails)
        for dt in (25.,12.5,6.25):
            points=simulate(fn,[cases[i] for i in ids],dt=dt*1e-6)
            for z,i in zip(points,ids):comparison.append([code,name,i+1,dt,criteria(z,cases[i][0]),*fp(z)])
        print('maxima',name,np.max(p[:,[1,3,6,8,22]],axis=0),'refine',Counter(q[4]for q in comparison),flush=True)
        for suffix,h,r0 in [('',headline,summary),('-extreme',details,extremes),('-fail',details,bad),('-grid',grid,comparison)]:
            write('damper/'+key+suffix,h,r0)
def trial(fn):
    base=[replay(r)for r in read('BR/damper/corner-fail')]
    scenarios=[(s,[setup(s,*b)for b in base]) for s in ('original','slack','revised','d3','d4')]
    summarize(fn,'fix135','设计比较',scenarios)
    groups=(('150g',list(map(lambda x:setup(code,*x),jobs(150))))for code in ['revised'])
    summarize(fn,'pilot','减小空程及软化锚端',groups)
if __name__=='__main__' and '--pilot'in sys.argv:
    assert damped
    trial(build())

def retime(c,T,F,earliest=False):
    # Anchor force window unchanged on both sides of the test.
    a,t,f=setup('revised',c,T,F)
    delay=.55-sqrt(1.1*1.78/2.35) if earliest else a.delay
    return replace(a,speed=max(-6.,c.speed),delay=delay),t,f
def duty():
    for g in (150,0,75,90):
        for early in (False,True):
            yield str(g)+'g'+('最早'if early else'最晚'),[retime(*q,earliest=early)for q in jobs(g)]
def recovery(fn):
    v=read('BR/damper/hunt-revised-fail')
    paths=[replay(r[1:])for r in v]
    assert len(paths)>0
    s=[]
    for speed in (16.756,12.,10.,8.,7.,6.,5.):
        for tau in (.55,.70,.912801,1.25,1.50,2.):
            cases=[(replace(c,speed=-speed,delay=tau-sqrt(1.1*1.78/2.35)),t,f)for c,t,f in paths]
            data=simulate(fn,cases,dt=.00000625)
            s.append([speed,tau,len(paths),sum(criteria(z,c[0])!='瞬态条件内'for z,c in zip(data,cases)),
                    int(max(data[:,20])),*fp(max(data[:,k])for k in (1,3,5,8,22))])
    write('damper/reversal','收腕mm每秒,开始捕获时刻ms,样本,失败,反向步数峰,末位mm,速度mm每秒,下移mm,单指N,离座mm',s)
if __name__=='__main__'and'--r6'in sys.argv:
    assert damped
    h=build()
    recovery(h)
    summarize(h,'r6','R6',duty())

