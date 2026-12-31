"""Observability experiment. The candidate receiver is NOT installed on XL22.

Re-use the exact T6 circuits with the original ngspice step control. Only the
waveform export is changed. Diagnostics are hypothetical high-impedance loads.
No GPIO mapping, outputs or reset authority.
"""
import csv
from concurrent.futures import ThreadPoolExecutor
from itertools import product
import subprocess
from tempfile import TemporaryDirectory
from pathlib import Path
import numpy as np
from balance import out,save
import regen,stability

# Assumed threshold and scan clocks. 16 relative phases, one unknown load start.
periods=(1000,100,10,2)
levels=(1.05,1.25,1.45)
phases=16
events=[(4,5),(11,5),(11,4)]
src=out/'stable'
dest=out/'observer'

def cases():
    # 1 reference (identical except capacitor state) plus 16 healthy challenges.
    for amp,ms in events:
        for i,(a,b,oc,drift) in enumerate([(1,1,0,0),*product((-1,1),(-1,1),(0,2),(-1,1))]):
            name=f'H{amp}_{ms}_{i}'
            q=((name,amp,ms,1,'OK',12.6,1),82,a,b,drift,-drift,oc,'both')
            c,p,cfg=stability.build((q,'',(),0))
            yield (name,amp,ms,'','',None,regen.circuit(c,p,cfg))
    with (src/'test.csv').open(encoding='utf-8-sig')as f:
        for r in list(csv.reader(f))[1:]:
            if r[59] not in ('单故障','双故障'):
                continue
            yield (r[0],int(r[1]),int(r[2]),r[60],r[61],float(r[11]),(src/(r[0]+'.cir')).read_text('ascii'))

def run(item):
    name,amp,ms,part,fault,goal,circuit=item
    control='wrdata wave.dat v(star) v(ba) v(bb) v(drv) v(pga) v(pgb) v(mona) v(monb)'
    assert circuit.count('wrdata ')==1
    net='\n'.join(control if s.startswith('wrdata ')else s for s in circuit.splitlines())+'\n'
    (dest/(name+'.cir')).write_text(net,'ascii')
    with TemporaryDirectory(prefix='xr24-')as work:
        log=subprocess.run([regen.exe,'-b',str(dest/(name+'.cir'))],cwd=work,text=True,
                           errors='replace',capture_output=True,timeout=300)
        file=Path(work)/'wave.dat'
        assert log.returncode==0 and file.exists(),(log.stdout+log.stderr)[-250:]
        a=np.loadtxt(file,skiprows=1)
    assert a.shape[1]==9 and np.isfinite(a).all() and a[-1,0]>(ms+4.999)*.001
    peak,star=float(a[:,1:5].max()),float(a[:,1].max())
    if goal is not None:
        assert abs(peak-goal)<1.1e-6,(name,goal,peak)
    t=a[:,0]*1e6
    assert min(np.diff(t))>=0
    # Observe only the window starting at the start of injection, no startup transients.
    # Binary trace bits 0/1 = PG_RAW A/B, bits 2/3 = ACT A/B. No hidden gate nodes.
    frames={}
    for dt in periods:
        tick=1500+np.arange(0,ms*1000,dt/phases)
        raw=np.stack([np.interp(tick,t,x) for x in a[:,5:9].T]).reshape(4,-1,phases)
        star_values=np.interp(tick,t,a[:,1]).reshape(-1,phases)
        for level in levels:
            code=np.sum((raw>=level).astype('u1')*np.array([1,2,4,8],dtype='u1')[:,None,None],axis=0,dtype='u1').T.copy()
            frames[dt,level]=code,star_values.max(axis=0)
    pg=np.min(a[(t>=1500)&(t<=1500+ms*1000),5:7])
    return (name,amp,ms,part,fault,round(peak,6),round(star,6),round(float(pg),6)),frames

def features(code):
    # Events and occupancy. An incomplete narrow activity pulse can disappear.
    a,b=(code&4)!=0,(code&8)!=0
    return np.column_stack([((code&3)!=3).sum(1),a.sum(1),b.sum(1),
        (a[:,1:]!=a[:,:-1]).sum(1),(b[:,1:]!=b[:,:-1]).sum(1)])

def main():
    dest.mkdir(exist_ok=True)
    items=list(cases())
    assert len(items)==123
    print(len(items),'waveforms',flush=True)
    with ThreadPoolExecutor(max_workers=3)as pool:
        runs=list(pool.map(run,items))
    print('Circuits complete',flush=True)
    save('observer/cases.csv',[['记录','电流A','宽度ms','注入位置','故障','全局峰V','星点峰V','PG最低V'],*[x for x,_ in runs]])
    detail=[['记录','电流A','宽度ms','注入位置','故障','信号门限V','采样周期us','起相数','PG异常相数',
             '四线码流相同相数','四线统计超窗相数','星点采样超限相数','星点采样低V','星点采样高V','全局峰V','处置']]
    limits=[['电流A','宽度ms','信号门限V','采样周期us','每相样本','对照数','PG丢失下','A有效下','B有效下','A跳变下','B跳变下',
             'PG丢失上','A有效上','B有效上','A跳变上','B跳变上']]
    example=[['记录','采样周期us','信号门限V','相序','健康码流','故障码流','相同','星点采样峰V']]
    for (amp,ms),dt,level in product(events,periods,levels):
        group=[(r,s[dt,level]) for r,s in runs if r[1:3]==(amp,ms)]
        normal=[(r,s) for r,s in group if not r[3]]
        assert len(normal)==17 and normal[0][0][0].endswith('_0')
        perfect=normal[0][1][0]
        ok=np.concatenate([features(s[0])for r,s in normal])
        lo=ok.min(0)
        hi=ok.max(0)
        limits.append([amp,ms,level,dt,perfect.shape[1],len(ok),*lo,*hi])
        for r,(code,peaks) in group:
            if not r[3]:
                continue
            v=features(code)
            same=(code==perfect).all(1)
            outside=((v<lo)|(v>hi)).any(1)
            assert not (outside&same).any()
            detail.append([*r[:5],level,dt,phases,int((v[:,0]>0).sum()),int(same.sum()),int(outside.sum()),
                           int((peaks>=14.8).sum()),round(float(peaks.min()),6),round(float(peaks.max()),6),r[5],'故障工况停用'])
            if dt in (100,1000)and level==1.25:
                f=lambda a:''.join('0123456789ABCDEF'[i]for i in a)
                example.extend([[r[0],dt,level,i,f(perfect[i]),f(code[i]),int(same[i]),round(float(peaks[i]),6)]for i in range(phases)])
    assert len(detail)==865 and len(example)==2305
    save('observer/compare.csv',detail)
    save('observer/bounds.csv',limits)
    save('observer/frames.csv',example)
    result=[['故障组','信号门限V','采样周期us','工况','起相总数','PG异常','相同码流','所有相均相同工况','至少一相相同工况','统计超窗','星点采样超限','全局峰超限工况']]
    for label,dt,v in product(('单故障','双故障'),periods,levels):
        chosen=[r for r in detail[1:] if r[5]==v and r[6]==dt and (' 'in r[3])==(label=='双故障')]
        row=[label,v,dt,len(chosen),len(chosen)*phases,*[sum(q[n] for q in chosen)for n in (8,9)],
             sum(q[9]==phases for q in chosen),sum(q[9]>0 for q in chosen),*[sum(q[n] for q in chosen)for n in (10,11)],
             sum(q[14]>=14.8 for q in chosen)]
        if v==1.25:
            print(row)
        result.append(row)
    save('observer/summary.csv',result)

if __name__=='__main__':
    main()
