"""Coupled check independent of the quasi-static work bound.
Coordinates: rotation at rest, flexural sag, rope payout relative to stage 0.
Rigid and first bending velocity shapes from each installed lump. A pre-seated arm,
no rebound-stop assistance, no W42 spring or REB, no motor. SI except tabulation.
The slip catch is a *trial* unilateral absorbing end after the last admissible tooth.
A missed-entry calculation is never reported as actual capture.
"""
from brgate import *
import numpy as np
from functools import lru_cache
import sys
damped='--damper' in sys.argv
def savegroup(code,h,d):write(('damper/' if damped else '')+code,h,d)
from math import pi,asin,sqrt
from itertools import product

def fraction(name):
    return int(name[-1])/3 if name.startswith('stage') else int(name.startswith('finger')or name=='hand')
w=np.array([[float(q[2])*.001,float(q[5])*.001,(382-float(q[4]))*.001,fraction(q[7])]
            for q in read('BR/damper/inventory' if damped else 'BR/rest/inventory')if q[6]=='1'])
@lru_cache(None)
def system(extension,payload,shape,extra,rot):
    g,z,y,s=np.vstack([w,[.001*payload,.384,.149,1]]).T
    h=y+.001*extension*s
    phi=np.sign(z)*(np.abs(z)/.384)**shape
    V=np.array([z,phi,s])
    A=(V*g)@V.T+np.diag([sum(h*h*g),extra,rot])
    b=9.81*V@g
    assert np.min(np.linalg.eigvalsh(A))>0.
    return A,b
@dataclass(frozen=True)
class Trial:
    extension:int=218
    payload:int=150
    shape:float=2.
    extra:float=.04
    rot:float=.012
    arm:float=.030
    base:float=2450.
    u:float=53.
    zeta:float=.035
    damping:float=0.
    absorp:float=10000.
    fluid:float=12.
    delay:float=9.7
    speed:float=16.756
    mu:float=.45
    phase:float=1.
    take:float=0.
    cap:float=999.
# Conditions from W35-C, conservatively use the last possible tooth position.
nosetime=sqrt(.84*1.78/2.35/1e6)
window=2*(.0385-asin((.466/2+.03818182)/10.25))*.0078
pitch=.0082*(m.tau/48+.0008+2*(.0395-asin(.225/11)))
def solve(cases,dt=2.e-5,duration=.090,trace=None,initial_bias=None):
    n=len(cases)
    A=np.empty((n,3,3));G=np.empty((n,3))
    def get(key):return np.array([getattr(c,key)for c in cases],dtype=float)
    for i,c in enumerate(cases):A[i],G[i]=system(c.extension,c.payload,c.shape,c.extra,c.rot)
    H=np.linalg.inv(A)
    zeta=get('zeta')
    u=get('u')*.001;K=get('base')*1000;B=1000/get('arm')
    mu=get('mu');payload=get('payload')*.001
    k= get('absorp');f=get('fluid');d=get('damping')
    sy=2*zeta*np.sqrt(B*A[:,1,1]);sp=2*zeta*np.sqrt(K*u*u*A[:,0,0])
    arm=.149+get('extension')*.001
    active=get('delay')*.001+sqrt(1.1*1.78/2.35/1e6)
    # Round up by at most one step. Recheck convergence on all thresholds.
    sample=np.ceil(active/dt).astype(int)
    target=pitch*get('phase')+.00022
    v0=get('speed')*.001
    take=get('take')*.001
    cap=get('cap')
    Q=np.zeros((n,3));V=Q.copy();V[:,2]=v0
    play=np.full(n,1.e2);X=play.copy()
    # Measured *after* assembly; settled pad under gravity carries the whole moment.
    N0=G[:,0]/u
    assert max(N0)<70
    # Optional signed static imbalance. Remove every applied bias at t=0.
    # Initial seat reaction N0 + biasNm/u and flexure biasN/B. Stiffness
    # and gravity are identical to the zero-bias reference calculation.
    if initial_bias is not None:
        applied=np.asarray(initial_bias,dtype=float)
        assert applied.shape==(n,2)
        Q[:,0]=applied[:,0]/(K*u*u)
        Q[:,1]=applied[:,1]/B
        assert np.min(N0+applied[:,0]/u)>0
    q0=Q.copy()
    def rhs(x,v):
        # Damping torque on spool only up to latch. Damping in the shock
        # mount only while compressing. No tensile contact on the pad.
        NN=np.maximum(N0+K*u*x[:,0]+sp*v[:,0]/u,0)
        q=x[:,2]-play
        cord=np.where(q>0,np.maximum(k*q+f*np.maximum(0,v[:,2]),0),0.)
        drag=np.where((q<=0)&(~entered)&(x[:,2]>=take),np.minimum(cap,d*np.maximum(0.,v[:,2])),0.)
        F=G.copy()
        F[:,0]-=NN*u
        F[:,1]=-B*x[:,1]-sy*v[:,1]
        F[:,2]-=cord+drag
        return np.einsum('nij,nj->ni',H,F),NN,cord,drag
    entered=np.zeros(n,dtype=bool)
    acc,_,_,_=rhs(Q,V)
    cols=['初始相对加速度','解锁前末位mm','候选止齿mm','入槽前限速mm每秒','速度窗余ms','绝对下移mm',
          '绳端行程mm','总绳力N','单指N','托座N','竖向挠曲mm','压垫mm','肩摆mrad','相对峰mm每秒','末段动能mJ',
          '绳端峰力N','最小正压力N','能量差mJ','预载N','托垫卸载步数','反向步数','时窗所需宽mm','最大离座mm','首次受力ms','最大阻力N','啮合合力含20%N']
    peak=np.zeros((n,len(cols)))
    peak[:,0]=acc[:,2];peak[:,16]=N0+K*u*q0[:,0];peak[:,18]=peak[:,16]
    work=np.zeros(n)
    prevF=np.zeros(n)
    snapshots=[]
    for i in range(round(duration/dt)+1):
        t=i*dt
        if np.any(i==sample):
            hit=i==sample;X[hit]=Q[hit,2];play[hit]=X[hit]+target[hit]
        a,N,rope,drag=rhs(Q,V)
        q=Q[:,2]-play
        rel=V[:,2]
        entered|=q>=0
        finger=payload*np.hypot(9.81-a[:,0]*.384-a[:,1]-a[:,2],arm*a[:,0])/(2*mu)
        drop=(Q[:,0]-q0[:,0])*.384+(Q[:,1]-q0[:,1])+Q[:,2]
        # Conservative maximum before the anchor compresses (captures all first-entry windows).
        peak[:,3]=np.maximum(peak[:,3],np.where(entered,0,1000*rel))
        peak[:,5:14]=np.maximum(peak[:,5:14],np.stack([1000*drop,1000*q,rope+np.abs(drag),finger,N,
                   np.abs(Q[:,1])*1000,N/K*1000,np.abs(Q[:,0])*1000,np.abs(rel)*1000],axis=1))
        peak[:,15]=np.maximum(peak[:,15],rope)
        peak[:,16]=np.minimum(peak[:,16],N)
        peak[:,19]+=N<=0
        peak[:,24]=np.maximum(peak[:,24],drag)
        peak[:,22]=np.maximum(peak[:,22],-1000*(N0/K+u*Q[:,0]))
        peak[:,23]=np.where((peak[:,23]==0)&entered,t*1000,peak[:,23])
        peak[:,20]+=(i>=sample)&(~entered)&(rel<0)
        # Energy residual includes computed work of all nonconservative contacts.
        power=(N-N0-K*u*Q[:,0])*u*V[:,0]+sy*V[:,1]**2+(drag+rope-k*np.maximum(q,0))*rel
        if i:work+=(power+prevF)*(.5*dt)
        prevF=power
        if trace is not None and i%max(1,round(.0002/dt))==0:
            for j in trace:
                snapshots.append([trace[j],*fp([t*1000,drop[j]*1000,Q[j,2]*1000,rel[j]*1000,Q[j,1]*1000,
                        Q[j,0]*1000,N[j],rope[j],drag[j],finger[j],a[j,2]]),int(entered[j])])
        if i==round(duration/dt):break
        # Classical RK4. Nonsmooth events are step-resolved, checked on two smaller grids.
        v2=V+.5*dt*a
        b=rhs(Q+.5*dt*V,v2)[0]
        v3=V+.5*dt*b
        c=rhs(Q+.5*dt*v2,v3)[0]
        v4=V+dt*c
        e=rhs(Q+dt*v3,v4)[0]
        Q=Q+(dt/6)*(V+2*v2+2*v3+v4)
        V=V+(dt/6)*(a+2*b+2*c+e)
    peak[:,1]=X*1000
    peak[:,2]=play*1000
    peak[:,4]=1000*(window*1000/np.maximum(1,peak[:,3])-nosetime)
    peak[:,14]=500*np.einsum('ij,ijk,ik->i',V,A,V)
    endenergy=peak[:,14]+500*(K*(u*Q[:,0])**2+B*Q[:,1]**2+k*np.maximum(q,0)**2)
    initial=500*A[:,2,2]*v0*v0+500*(K*(u*q0[:,0])**2+B*q0[:,1]**2)
    peak[:,17]=np.abs(endenergy+1000*(work-G[:,2]*Q[:,2])-initial)
    peak[:,21]=peak[:,3]*nosetime
    peak[:,25]=1.2*peak[:,24]*8.2/(6*m.cos(m.radians(20)))
    assert entered.all()
    assert np.all(np.isfinite(peak))
    return cols,peak,snapshots

def basis():
    # Coupled sets preserve dependencies rather than treating them as an exhaustive proof.
    for s,q,rot,co,k,u,zeta,ke,fd in [
        (1.,.02,.008,.018,2450.,53.,.025,8000.,8.),
        (1.,.04,.018,.024,3300.,66.,.05,11000.,18.),
        (1.5,.025,.008,.017,2900.,60.,.025,9500.,12.),
        (1.5,.06,.018,.023,2450.,60.,.05,8000.,17.),
        (2.,.02,.008,.035,2450.,53.,.025,11000.,8.),
        (2.,.04,.012,.030,2450.,53.,.035,10000.,12.),
        (2.,.08,.030,.030,3300.,66.,.06,11000.,18.),
        (2.5,.035,.020,.036,2450.,60.,.035,8000.,8.)]:
        yield Trial(shape=s,extra=q,rot=rot,arm=co,base=k,u=u,zeta=zeta,absorp=ke,fluid=fd)
def check(z,c):
    failing=[]
    # Direct integrated constraints; initial relative acceleration need not equal free fall.
    if z[1]>.75:failing.append('退爪阶段位移')
    if z[3]>200 or z[4]<=0 or z[20]:failing.append('入槽轨迹')
    if z[7]>20.205 or z[15]>18.27:failing.append('绳力')
    if z[6]>2.10:failing.append('锚端行程')
    if z[8]>5.:failing.append('握持')
    if z[5]>(9.886954 if damped else 9.832345):failing.append('总行程')
    if z[9]>650 or z[11]>.25 or z[22]>.020:failing.append('托座')
    if z[23]<=0:failing.append('未到候选齿')
    if damped and z[25]>13.4:failing.append('齿轮载荷')
    if z[17]>.10:failing.append('能量差')
    return '、'.join(failing)if failing else '瞬态条件内'
def groups():
    for d in [0,75,95,115]:
        for c,g,L,v,phase,take in product(basis(),[0,75,90,150],[0,109,218],[0.,16.756],[.02,.25,.5,.75,1.],([0] if not d else [0,.22])):
            for cap in ([6.6,7.4] if damped and d else [999.]):
                yield replace(c,extension=L,payload=g,speed=v,damping=d,phase=phase,take=take,cap=cap)
def record(cols,peak,cases,code):
    header=['序号','判定',*cols,'伸腕','克','振型指数','模态附加kg','鼓折算kg','弯曲柔度','座刚度','力臂','阻尼比',
             '放绳阻尼','锚弹性','锚阻尼','响应','初速','摩擦','齿相','初空行程','限力假设N']
    rows=[[i+1,check(z,c),*fp(z),*c.__dict__.values()]for i,(z,c)in enumerate(zip(peak,cases))]
    savegroup(code,','.join(header),rows)
    return rows
def run():
    cases=list(groups())
    cols,p,_=solve(cases,dt=.000025,duration=.12)
    rows=record(cols,p,cases,'dynamic')
    ids=[];a=[]
    for d in (0,75,95,115):
        ix=[i for i,t in enumerate(cases)if t.damping==d]
        sel=p[ix]
        failure=sum(rows[i][1]!='瞬态条件内'for i in ix)
        a.append([d,len(ix),failure,*fp([sel[:,1].max(),sel[:,3].max(),sel[:,4].min(),sel[:,5].max(),
            sel[:,6].max(),sel[:,7].max(),sel[:,8].max(),sel[:,9].max(),sel[:,17].max(),sel[:,0].max()]),
            sum(sel[:,19]>0),sum(sel[:,20]>0),r(sel[:,22].max()),r(sel[:,23].max()),r(sel[:,24].max()),r(sel[:,25].max())])
        print('group',a[-1],flush=True)
        ids.extend(ix[np.argmax(sel[:,i])] for i in [1,3,5,6,7,8,9,17,22,23])
    savegroup('dynamic-summary','放绳阻尼,情景,拒绝,退爪前mm,入槽前速度,最小时窗ms,末端mm,锚端行程mm,绳力N,单指N,托座N,能量差mJ,初始相对加速度,短时卸载,反向,离座mm,到候选齿ms,最大阻力N,啮合合力含20%N',a)
    # Independent grid sensitivity on each extremum and its matching negative control.
    tests=[Trial(damping=d,cap=(7.4 if damped else 999.))for d in (0,75,95,115)]+[cases[i]for i in sorted(set(ids))]
    comparisons=[]
    for step in (25.,12.5,6.25):
        traces={0:'无阻尼',1:'低限',2:'中位',3:'高限'}if step==6.25 else None
        cols,arr,trace=solve(tests,dt=step*1.e-6,duration=.12,trace=traces)
        comparisons.extend([[j+1,step,*fp(z[:11]),r(z[17]),check(z,t)] for j,(t,z) in enumerate(zip(tests,arr))])
    record(cols,arr,tests,'dynamic-details')
    savegroup('dynamic-step',','.join(['对照','步长微秒',*cols[:11],cols[17],'判定']),comparisons)
    savegroup('dynamic-trace','分支,ms,绝对下落mm,相对放绳mm,相对速度mm每秒,弯曲mm,肩位移mrad,托座N,缓冲N,阻尼N,单指N,相对加速度,假设入槽',trace)
if __name__=='__main__':run()

