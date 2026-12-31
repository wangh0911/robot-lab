"""Adversarial interior test points; a search is never an analytic maximum.
Run with --damper. Uses a fixed-seed, clipped differential population and repeats
retained candidates at 1/2 and 1/4 time step. Keep each failing experiment.
"""
from restoreD import *
import sys
def bounds(code):
    limits=[ (0.,218.),(0.,150.),(1.,2.5),(.02,.08),(.008,.03),(.017,.036),
        (2450.,3300.),(53.,67.),(.035 if code=='d3'else .04 if code=='d4'else .025,.06),
        (75.,115.),(7000.,9000.),(12.,24.),(0.,9.7),(-16.756,16.756),
        (.0,1.),(0.,.14),(6.6,7.4),(-.5,.5),(-1.3,1.3)]
    if code=='r6':
        # Electrical delay parameter is shifted so the earliest actual free-flight endpoint is .55 ms.
        limits[12]=(.55-sqrt(1.1*1.78/2.35),9.7)
        limits[13]=(-6.,16.756)
    return limits
def sample(code,points):
    a=np.array(bounds(code))
    v=a[:,0]+points*(a[:,1]-a[:,0])
    trials=[(Trial(*row[:14],.45,*row[14:17]),row[17],row[18]) for row in v.tolist()]
    return trials
def search(handle,code,key):
    import time
    begin=time.time()
    size=192;generations=46
    rand=np.random.default_rng(240031)
    failures=[];top=[];hist=[];saved=[];gaps=[]
    for idx in [8,22,6,3,5,1,7]:
        a=rand.random((size,19))
        a[:size//3]=(a[:size//3]>.5)
        a[::2,1]=1
        a[::4,15]=1
        a[::3,12]=1
        a[::5,2]=1.
        a[::5,3]=0.
        score=np.zeros(size)-1e4
        for epoch in range(generations):
            if epoch:
                l,r1,s=rand.integers(0,size,(3,size))
                a0=np.where(rand.random((size,1))<.33,a[l],a[score.argmax()])
                x=a0+rand.uniform(.36,.90,size=(size,1))*(a[r1]-a[s])
                y=np.where(rand.random(x.shape)<.72,x,a)
                y=np.where(rand.random(y.shape)<.04,rand.random(y.shape),y)
                y=np.clip(y,0,1)
            else:y=a
            sim=sample(code,y)
            z=simulate(handle,sim)
            verdicts=[criteria(p,v[0])for p,v in zip(z,sim)]
            bad=[j for j,w in enumerate(verdicts)if w!='瞬态条件内']
            failures.extend((idx,epoch,j,verdicts[j],sim[j],z[j])for j in bad)
            good=z[:,idx]>score
            a[good]=y[good];score[good]=z[good,idx]
            hist.append([labels()[idx],epoch+1,size,len(bad),r(max(score)),r(max(z[:,8])),r(max(z[:,22])),r(max(z[:,3]))])
            if epoch%5==0:saved.append((labels()[idx]+' #'+str(epoch),sample(code,a[[score.argmax()]])[0]))
        best=sample(code,a[[score.argmax()]])[0]
        top.append((labels()[idx],best))
        print('search',code,idx,round(max(score),7),'failures so far',len(failures),'t',round(time.time()-begin,1),flush=True)
    head=','.join(['指标','组','步长µs','判定','预扭Nm','预弯N',*Trial.__annotations__,*labels()])
    check_rows=[]
    for dstep in (25.,12.5,6.25):
        cases=top+saved
        z=simulate(handle,[p[1]for p in cases],dstep*1e-6)
        for i,((name,(c,t,f)),row)in enumerate(zip(cases,z)):
            check_rows.append([name,'优先' if i<len(top)else '历次',dstep,criteria(row,c),t,f,*astuple(c),*fp(row)])
    seen={}
    for i,j,k,why,(c,t,f),row in failures:
        seen.setdefault((c,t,f),[labels()[i],str(j+1)+'-'+str(k+1),25.,why,t,f,*astuple(c),*fp(row)])
    print('repeated',Counter(t[3]for t in check_rows),'distinct failures',len(seen),flush=True)
    write('damper/'+key+'-trials','目标,代,组数,拒绝,该目标累计峰值,本代单指峰N,本代最大离座mm,本代最高速度mm每秒',hist)
    write('damper/'+key+'-grid',head,check_rows)
    write('damper/'+key+'-fail',head,list(seen.values()))
if __name__=='__main__':
    assert damped
    code=sys.argv[-1]
    assert code in ('revised','d3','d4','r6')
    search(build(),code,'hunt-'+code)
