"""T8: exercise T7/L20 returns under passive monitor loading and a simulated
off-motion diagnostic request. Not installed. No MCU can force an actual load.
Neither ACT nor PG is credited as a measurement of the main shunt.
"""
import sys,re,csv,json,subprocess,hashlib
from itertools import product
import numpy as np
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import returns as old
import regen
from balance import save,out
base=out/'loom'/'t8'
cache=regen.tmp/'t8'
names=['完整','A增阻','B增阻','A断','B断','双断','A诊断地短接','B诊断地短接','A取样开路','A激励缺失','A主正增阻','双侧增阻','A分流检测失效','A远端钳地','A激励常开通']
def put(n,h,a):save('loom/t8/'+n+'.csv',[h.split(','),*a])
def name(j):
    kind,f,link,v,i,delta,step=j
    return 'T8_%s_%02d_%d_%03d_%02d_%03d_%03d'%(kind,f,link,round(v*10),i,delta,int(step*100))
def build(job):
    kind,f,k,V,A,add,step=job
    pulse=kind=='P'
    # The existing 10 mOhm cross-bond is a deliberate wiring fault.
    text=old.build((1,f if f in (3,4,5)else 0,k,A,step))
    core,ctrl=text.split('.control')
    core=core.replace(core.splitlines()[0],'XR24 T8 virtual only '+name(job))
    core=core.replace('Vpack bat 0 12.6','Vpack bat 0 '+str(V))
    core+='Vbias mid 0 1.65\n'
    if pulse:
        core=re.sub('Vctrl .*\n','Vctrl ct 0 1\n',core)
        core=re.sub('Ibrake .*\n','Ibrake 0 inj 0\n',core)
        ctrl=ctrl.replace('u 10m 0 ','u 4m 0 ')
    extra=[]
    # New signals have a finite impedance. RX is at the local diagnostic
    # return, separate from the noisy star. No low-Z bond is added.
    for idx,c in enumerate('ab'):
        core=core.replace(f'Lmain{c} neg{c} 0 ',f'Lmain{c} neg{c} sr{c} ')
        if f==6+idx:core=core.replace(f'Rbond{c} rx{c} 0 1G',f'Rbond{c} rx{c} 0 .010')
        if f==idx+1 or f==11 or (f==10 and c=='a'):
            item=('Rwire' if f==10 else 'Rmain')+c
            line=next(x for x in core.splitlines()if x.startswith(item+' '))
            val=add*.001
            start=float(line.split()[-1])
            if kind=='M':
                # 20 us current-path resistance change, no opening-arc claim.
                part=f'R={{{start}+{val}*min(1,max(0,(time-3m)/20u))}}'
            else:part=str(start+val)
            core=core.replace(line,line.rsplit(' ',1)[0]+' '+part)
        # Injection is an independent OR, not an ability to inhibit dumping.
        if pulse:
            line=next(x for x in core.splitlines()if x.startswith('Bdrive'+c))
            cmd=line.split('I=')[1]
            v='0' if f==9 and not idx else '1' if f==14 and not idx else 'PULSE(0 1 '+('2.1m'if idx else '.5m')+' 1u 1u 850u 20m)'
            core+=f'Vtest{c} cmd{c} 0 {v}\n'
            core=core.replace(line,line.split('I=')[0]+f'I=max({cmd},v(vs{c},gnd{c})*v(cmd{c})/17.5)')
        # 1 mOhm series shunt; one differential input pair referenced to
        # mid-rail, 49.9 V/V, GBW approximation of the *closed* circuit.
        # A calibration/temperature error envelope is tested separately.
        node='0'if f==12 and not idx else 'sr'+c
        target='0'if f==13 and not idx else 'rx'+c
        high='1T'if f==8 and not idx else '604k'
        core+=f"""Rsh{c} sr{c} 0 1m
Rip{c} {node} pi{c} 1k
Rpref{c} pi{c} mid 49.9k
Rin{c} 0 ni{c} 1k
Rfb{c} ni{c} ci{c} 49.9k
Bamp{c} aout{c} 0 V=min(3.26,max(.04,50.9*v(pi{c})))
Rresp{c} aout{c} out2{c} 1k
Cbw{c} out2{c} 0 5.3n
Ebuf{c} ci{c} 0 out2{c} 0 1
Rcflt{c} ci{c} fi{c} 2k
Ccflt{c} fi{c} 0 7.5n
Rtap{c} {target} sep{c} {high}
Rsep{c} sep{c} div{c} 604k
Rref{c} div{c} mid 100k
Cflt{c} div{c} 0 220p
Bbuf{c} bf{c} 0 V=min(3.26,max(.04,v(div{c})))
Rout{c} bf{c} vg{c} 100
Cout{c} vg{c} 0 1n
"""
        extra+=[f'v(sr{c})',f'v(fi{c})',f'v(vg{c})',f'v(div{c})',f'v(y{c},f{c})']
    assert core.count('Rsh')==2 and core.count(' 0 1m\n')>=2
    ctrl=re.sub('wrdata wave.dat [^\n]+',lambda m:m[0]+' '+' '.join(extra),ctrl)
    return core+'.control'+ctrl

def spice(job):
    base.mkdir(parents=True,exist_ok=True)
    cache.mkdir(parents=True,exist_ok=True)
    fn=name(job);p=base/(fn+'.cir')
    net=build(job)
    stamp=hashlib.sha256(net.encode('ascii')).hexdigest()
    data=cache/(stamp+'.npz')
    if '--resume'in sys.argv and data.exists() and p.exists() and p.read_text('ascii')==net:
        return np.load(data)['arr_0']
    p.write_text(net,'ascii')
    import os
    with TemporaryDirectory(dir=cache,prefix='T8_')as wd:
        r=subprocess.run([regen.exe,'-b',str(p)],cwd=wd,capture_output=True,text=True,errors='replace',
                         timeout=240,creationflags=getattr(subprocess,'BELOW_NORMAL_PRIORITY_CLASS',0)if os.name=='nt'else 0)
        w=Path(wd)/'wave.dat'
        if r.returncode or not w.exists() or 'aborted'in r.stderr:
            raise RuntimeError((fn,r.stdout[-250:],r.stderr[-580:]))
        raw=np.loadtxt(w,skiprows=1)
        assert raw.shape[1]==38 and raw[-1,0]>.003999 and np.all(np.isfinite(raw))
        np.savez_compressed(data,raw)
    return raw
if __name__=='__main__' and '--smoke'in sys.argv:
    row=('P',0,1,12.6,11,0,1)
    q=spice(row)
    for ms in (.3,1.24,2.89):
        z=q[np.argmin(abs(q[:,0]-.001*ms))]
        print(ms,z[[1,7,9,28,29,30,32,18,20,33,34,35,37]])
def jobs():
    for k,v in product(range(3),(9.6,12.6)):
        for f in range(15):
            yield ('P',f,k,v,11,100 if f in (1,2,10,11)else 0,1.)
        for f,d in product((1,2),(10,20,30,40,60)):
            yield ('P',f,k,v,11,d,1.)
    for f in (0,1,3,6,8,12,14):
        yield ('P',f,1,12.6,11,100 if f==1 else 0,.25)
    for k,A in product(range(3),(4,11)):
        for f in (0,1,2,3,4,5,6,7,8,10,11,12,13):
            yield ('R',f,k,12.6,A,100 if f in (1,2,10,11)else 0,1.)
        for f in (1,2,11):yield ('M',f,k,12.6,A,100,1.)
    for f in (0,1,2,3,5,6):
        yield ('R',f,1,12.6,11,100 if f in (1,2)else 0,.25)
    for f in (1,2,11):yield ('M',f,1,12.6,11,100,.25)
if __name__=='__main__'and '--solve'in sys.argv:
    work=list(jobs());assert len(work)==len(set(work))
    print('T8 decks',len(work),flush=True)
    def go(j):
        try:a=spice(j);return [name(j),len(a),round(a[:,1].max(),5)]
        except Exception as e:print(str(e)[-850:],flush=True);raise
    with ThreadPoolExecutor(max_workers=2)as p:
        for i,x in enumerate(p.map(go,work),1):
            if i%5==1 or i==len(work):print(i,x,flush=True)
