"""Cross-language corner scans of the 24D loss-of-assistance transient.
Uses the same uncalibrated mechanical inputs as brdyn.py, implemented
independently in C. Runs locally. No target or hardware step. --damper required.
"""
import ctypes as ct
import os,subprocess,shutil,time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from hashlib import sha256
from brdyn import *
from collections import Counter
ROOT=Path(__file__).resolve().parents[2]
work=ROOT/'tmp/sim24'
def build():
    work.mkdir(exist_ok=True,parents=True)
    src=Path(__file__).with_name('caprk.c')
    dest=work/('caprk-'+sha256(src.read_bytes()).hexdigest()[:10]+('.dll' if os.name=='nt'else'.so'))
    if not dest.exists()or'--build'in sys.argv:
        cc=shutil.which('cc')or shutil.which('clang')or shutil.which('gcc')
        cmd=[cc]if cc else [os.getenv('ZIG24')or shutil.which('zig')or str(ROOT/'tmp/cc21/ziglang/zig.exe'),'cc']
        subprocess.run(cmd+['-O3','-ffp-contract=off','-std=c11','-shared','-fPIC',str(src),'-o',str(dest)],check=True)
    lib=ct.CDLL(str(dest))
    fn=lib.sim24_rk
    fn.argtypes=[ct.c_int,ct.c_int,ct.c_void_p,ct.c_double,ct.c_int,ct.c_void_p]
    fn.restype=ct.c_int
    return fn
@lru_cache(None)
def constant(ext,mass,shape,extra,rot,arm,base,u,zeta):
    A,G=system(ext,mass,shape,extra,rot)
    inv=np.linalg.inv(A)
    B=1.e3/arm;K=1.e3*base;v=.001*u
    assert max(abs(A@inv-np.eye(3)).ravel())<1e-9
    return (*inv.ravel(),*A.ravel(),*G,v,K,B,2*zeta*sqrt(K*v*v*A[0,0]),2*zeta*sqrt(B*A[1,1]))
def vec(c,T,F):
    return (*constant(c.extension,c.payload,c.shape,c.extra,c.rot,c.arm,c.base,c.u,c.zeta),
            c.absorp,c.fluid,c.damping,c.cap,.001*c.take,.001*c.delay+sqrt(1.1*1.78/2.35/1e6),
            pitch*c.phase+.00022,.001*c.speed,.001*c.payload,c.mu,.149+.001*c.extension,T,F,nosetime,window)
def simulate(fn,rows,dt=.000025,threads=3):
    a=np.ascontiguousarray([vec(*row)for row in rows],dtype='float64')
    b=np.empty((len(a),26))
    def run(part):
        i,j=part
        n=fn(j-i,a.shape[1],a[i:].ctypes.data,dt,round(.120/dt),b[i:].ctypes.data)
        assert n==j-i,(n,j-i,a.shape)
    increment=max(32,min(512,len(a)//threads))
    with ThreadPoolExecutor(max_workers=threads)as pool:
        list(pool.map(run,[(i,min(len(a),i+increment))for i in range(0,len(a),increment)]))
    assert np.all(np.isfinite(b))
    return b
def parity(fn):
    data=list(groups())[::163]
    val=[(c,(-1)**i*.5,(-1)**(i//2)*1.3) for i,c in enumerate(data)]
    names,a,_=solve(data,dt=.000025,duration=.120,initial_bias=[q[1:]for q in val])
    b=simulate(fn,val)
    peak=abs(a-b).max(axis=0)
    print('parity',len(data),peak.max(),flush=True)
    assert np.max(peak)<1e-6,peak
    write('damper/kernel','量,配对数,最大差,输入说明',[[name,len(a),format(v,'.10g'),'相同质量矩阵，25微秒，两种实现']for name,v in zip(names,peak)])
    return names
def jobs(payload):
    # 2^17 combinations for one carried mass. Two independent bias signs.
    for L,h,extra,rot,c,k,u,z,d,ak,f,v,phase,gap,cap,T,F in product(
        (0.,218.),(1.,2.5),(.02,.08),(.008,.030),(.017,.036),(2450.,3300.),(53.,67.),
        (.025,.06),(75.,115.),(8000.,11000.),(8.,18.),(-16.756,16.756),(.02,1.),(0.,.22),(6.6,7.4),
        (-.5,.5),(-1.3,1.3)):
        yield Trial(L,payload,h,extra,rot,c,k,u,z,d,ak,f,9.7,v,.45,phase,gap,cap),T,F
def criteria(p,c):
    t=check(p,c)
    return '预载' if p[18]>70 or p[18]<=0 else t
def inspect(fn,cases,tag,step=.000025):
    start=time.time();n=len(cases)
    p=simulate(fn,cases,step)
    why=[criteria(z,c[0]) for z,c in zip(p,cases)]
    print('group',tag,n,'seconds',round(time.time()-start,2),'fail',dict(Counter(why)),flush=True)
    return p,why
def run(fn,headers):
    summary=[];bad=[];best=[];inputrows=[]
    def store_row(k,i,z,reason):
        c,t,w=cases[i]
        return [k,i+1,reason,t,w,*c.__dict__.values(),*fp(z)]
    for load in (150,0,75,90):
        cases=list(jobs(load))
        assert len(cases)==131072
        p,why=inspect(fn,cases,load)
        idx=np.array([i for i,v in enumerate(why)if v!='瞬态条件内'],int)
        names=sorted(set(why))
        failures=set(idx.tolist())
        detail=[]
        for v in names:
            h=np.array([i for i,w in enumerate(why)if w==v],int)
            sel=p[h]
            extremes=set(int(h[sel[:,k].argmax()])for k in [0,1,3,5,6,7,8,9,10,11,13,15,17,18,19,20,22,23,24,25])
            extremes.add(int(h[sel[:,4].argmin()]))
            detail+=list(extremes)
            summary.append([load,v,len(h),*fp([sel[:,k].max()for k in (1,3,5,6,7,8,9,17,18,20,22,25)])])
        for i in idx:bad.append(store_row(load,i,p[i],why[i]))
        ids=sorted(set(detail))
        best.extend(store_row(load,i,p[i],why[i])for i in ids)
        sets=[cases[i]for i in ids]
        for dt in (.000025,.0000125,.00000625):
            compare=simulate(fn,sets,dt)
            for i,z in zip(ids,compare):
                inputrows.append([load,i+1,dt*1.e6,criteria(z,cases[i][0]),*fp(z)])
    h=','.join(['载物g','角点','状态','初始Nm','预弯N',*Trial.__annotations__,*headers])
    write('damper/corner-extreme',h,best)
    write('damper/corner-fail',h,bad)
    write('damper/corner-grid',','.join(['载物g','角点','步长µs','状态',*headers]),inputrows)
    write('damper/corner-test','载物g,判定,组合,末位mm,入槽前峰速mm每秒,下落mm,锚压缩mm,绳力N,单指N,托座N,能差mJ,初载N,反向步数,离座mm,齿面合力N',summary)
    print('failed',len(bad),'extremes',len(best),flush=True)
if __name__=='__main__':
    assert damped
    handle=build()
    if '--compile'in sys.argv:print('built')
    else:
        cols=parity(handle)
        if '--check'not in sys.argv:run(handle,cols)
