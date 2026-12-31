"""XR24 ngspice batch. Behavioral delay / gate / cable model, no vendor macromodels.
Profiles are injection at the star point after K1. No free energy from battery absorption.
The comparator, drive and shunt model is mapped to the independent KiCad pin report.
"""
from balance import *
from itertools import product
import numpy as np
import subprocess,shutil,sys,os
from concurrent.futures import ThreadPoolExecutor
folder=out/'spice';folder.mkdir(exist_ok=True)
tmp=root/'tmp/sim24'
exe=os.getenv('NGSPICE') or shutil.which('ngspice') or str(tmp/'spice/Library/bin/ngspice_con.exe')
pin={(r[0],int(r[1])):r[3] for r in list(csv.reader((out/'power/verified.csv').open(encoding='utf-8-sig')))[1:]}
def check(i,label):
 def need(ref,prefix):
  for j,n in enumerate(prefix.split(),1):
   if n!='-':assert pin[ref,j]==n+'_'+label,(ref,j,n)
 base=lambda t,j,b:t+str(i*b+j)
 for j,s in enumerate(['K1 G','FUSED DRAIN','AUX G PG_RAW ACT'],1):need(base('J',j,3),s)
 need(base('U',1,2),'TRIP REF SENSE G UV REF PG_RAW VDD')
 need(base('U',2,2),'VDD TRIP - G G GOUT GOUT VDD')
 need(base('Q',1,1),'GATE DRAIN G');need(base('Z',1,1),'REF G REF')
 need(base('F',1,1),'K1 FUSED')
 for j,s in enumerate(['K1 SENSE','G SENSE','TRIP SENSE','VDD REF','TRIP VDD','UV VDD','UV G','VDD PG_RAW','PG_RAW G','OR VDD','GATE GOUT','GATE G','ACT TRIP','ACT G','TRIP G'],1):need(base('R',j,15),s)
 for j,s in enumerate(['FUSED DRAIN','K1 G','OR AUX','OR K1','VDD G'],1):need(base('D',j,5),s)
 for j,s in enumerate(['K1 G','VDD G','VDD G','VDD G'],1):need(base('C',j,4),s)
check(0,'A');check(1,'B')
# Nominal EN thresholds with DC loading of the diagnostic output and hysteresis.
def trip(i,k):
 rt=[45300,48700][i]*(1+k*.001);rb=10000*(1-k*.001)
 rh=680000*(1+k*.01)
 ref=2.495*(1+k*.01)+k*.010
 th=lambda out:ref+rt*(ref/rb+(ref-out)/rh)
 hi=(12/4700+ref/rh)/(1/4700+1/43000+1/1e5+1/rh)
 return th(.1),th(hi)
def cases():
 # name, injection A, width ms, tolerance side, fault, supply, max step us
 yield ('precharge',0,2,0,'OK',12.6,1)
 yield ('normal',4,10,0,'OK',12.6,1)
 yield ('fine',4,10,0,'OK',12.6,.25)
 yield ('minimum',4,10,1,'OK',11.1,1)
 yield ('low_pack',4,10,0,'OK',9.6,1)
 yield ('aux_cut',4,10,0,'AUX',12.6,1)
 yield ('hot',6,12,1,'OK',12.6,1)
 yield ('both',11,10,1,'OK',12.6,1)
 yield ('both_fine',11,10,1,'OK',12.6,.25)
 yield ('overload',20,15,1,'OK',12.6,1)
 yield ('fuseA',5,10,1,'OPEN_A',12.6,1)
 yield ('fuseB',5,10,1,'OPEN_B',12.6,1)
 yield ('blindA',9,10,1,'NO_A',12.6,1)
 yield ('noFET',8,10,1,'NO_AB',12.6,1)
 yield ('noXR',8,10,1,'NO_XR',12.6,1)
 yield ('short',0,20,-1,'SHORT_A',12.6,1)
 yield ('isolated_drive',5,6,1,'ISLAND',12.6,1)
 yield ('local_TVS',5,6,1,'LOCAL',12.6,1)
 yield ('local_long',9,15,1,'LOCAL',12.6,1)
 yield ('late',11,8,1,'SLOW',12.6,1)
 for k,I in product([-1,0,1],[2,6,9,12,14]):
  yield ('sw'+str(k+1)+'_'+str(I),I,8,k,'OK',12.6,1)
# The stock route keeps its original netlists. Optional study overrides apply
# to the comparator reference and divider only, independently on A and B.
def circuit(case,dividers=None,device=None):
 name,I,ms,k,fault,v,dt=case
 cold=fault=='SHORT_A';end=ms+5
 sense=2.495*(1+.01*k)+k*.010
 tv=16+.8*k
 # 60-100 mOhm at the dump loop, local RC + L/R link, finite comparator filtering.
 s=f"""XR24 {name} - behavioral switch model / units SI
.options method=gear reltol=0.0002 abstol=1n vntol=5u itl4=500
.model DX D(Is=2u N=1.08 Rs=.020 Cjo=100p)
.model DN D(Is=.1u N=1.3 Rs=.05)
.model K SW(Ron=.025 Roff=1e8 Vt=.5 Vh=.08)
.model Q SW(Ron={.014+.006*k} Roff=1e7 Vt=3.8 Vh=.2)
.model OC SW(Ron=39 Roff=1e8 Vt=0 Vh=.00005)
Vpack bat 0 {v}
Vctrl ct 0 PWL(0 1 {ms+1.5 if cold else 1}m 1 {ms+1.501 if cold else 1.001}m 0)
SK star bat ct 0 K
Ibrake 0 inj PWL(0 0 1.50m 0 1.510m {I} {1.5+ms}m {I} {1.51+ms}m 0)
Vamp inj {'drv' if fault in ('ISLAND','LOCAL') else 'star'} 0
Rboard star c0 .12
Cboard c0 0 100u
Bclip star 0 I=max(0,(v(star)-{tv})/.11)
Rbleed1 star 0 3.9k
Rbleed2 star 0 3.9k
Rdrv star drv {1e7 if fault in ('ISLAND','LOCAL') else .025}
Cdrv drv 0 100u
Blocal drv 0 I=max(0,(v(drv)-{tv if fault=='LOCAL' else 1e6})/.11)
Rleak drv 0 47k
Vstuck force 0 PWL(0 0 1.5m 0 1.501m 11)
"""
 for i,c in enumerate(('a','b')):
  if dividers is None:
   rt,rb,rh=[45300,48700][i]*(1+.001*k),10000*(1-.001*k),680000*(1+.01*k)
   bias=''
  else:
   rt,rb,rh,sense,current=dividers[i]
   bias=f'Ibias{c} sn{c} 0 {current}\n'
  op=fault=='OPEN_'+c.upper()
  dead=fault in ('NO_AB','NO_'+c.upper())
  gate='0' if dead else 'force' if cold and not i else 'gate'+c
  delay=40 if fault=='SLOW' else 2.2+k*1.2
  s+=f"""* Branch {c.upper()} | independent supply, feedback, switching and load
Rwire{c} star inp{c} {1e7 if fault=='NO_XR' else .023+.012*k}
Lwire{c} inp{c} b{c} {1+.5*k}u
Resr{c} b{c} cap{c} {.047+.035*k}
Cbulk{c} cap{c} 0 {1000-200*k}u
Btv{c} b{c} 0 I=max(0,(v(b{c})-{tv})/.11)
Daux{c} {'0' if fault in ('AUX','NO_XR') else 'bat'} or{c} DX
Dbus{c} b{c} or{c} DX
R10{c} or{c} vs{c} 68
Bz{c} vs{c} 0 I=max(0,(v(vs{c})-11.9)/4)
Cvs{c} vs{c} 0 47.2u
Rid{c} vs{c} 0 4000
R4{c} vs{c} ref{c} 3.3k
Btl{c} ref{c} 0 I=max(0,(v(ref{c})-{sense})/.5)
{bias}R1{c} b{c} sn{c} {rt}
R2{c} sn{c} 0 {rb}
R3{c} sn{c} cp{c} {rh}
R5{c} vs{c} cp{c} 4700
R15{c} cp{c} 0 100k
R13{c} cp{c} mon{c} 33k
R14{c} mon{c} 0 10k
R6{c} vs{c} uv{c} 21k
R7{c} uv{c} 0 10k
R8{c} vs{c} pg{c} 33k
R9{c} pg{c} 0 10k
Spg{c} pg{c} 0 ref{c} uv{c} OC
Berror{c} err{c} 0 V=v(ref{c})-v(sn{c})
Rdly{c} err{c} dl{c} 1000
Cdly{c} dl{c} 0 {delay}n
Soc{c} cp{c} 0 dl{c} 0 OC
Ccp{c} cp{c} 0 80p
Bdrive{c} out{c} 0 V=v(vs{c})*.5*(1+tanh((v(cp{c})-1.6)*5))
R11{c} out{c} gate{c} 17.5
Cgate{c} gate{c} 0 11n
R12{c} gate{c} 0 10k
Rfuse{c} b{c} f{c} {1e7 if op else .019}
Vs{c} f{c} x{c} 0
Rdump{c} x{c} y{c} {2*(1+k*.05)}
Rseries{c} y{c} w{c} {.06+.025*k}
Ldump{c} w{c} d{c} {3+2*k}u
Dfly{c} d{c} f{c} DX
Coss{c} d{c} 0 1n
Sq{c} d{c} 0 {gate} 0 Q
Roff{c} d{c} 0 1e7
"""
 if device:
  if 'loom' in device:
   # Each pair is a lumped feed + return, excluding the separately modeled fuse.
   # Trial values are milliohms and microhenries. L20 has two independent links.
   # Single common lead is an explicit negative control only.
   assert fault!='NO_XR'
   links,common=device['loom']
   if common:
    baseR,baseL=common
    s+=f'Rjoint star leadR {baseR}m\nLjoint leadR join {baseL}u\n'
   for c,(r,l,rd,ld) in zip('ab',links):
    node='join'if common else 'star'
    for key,arg in [(f'Rwire{c}',f'{node} inp{c} {r}m'),(f'Lwire{c}',f'inp{c} b{c} {l}u'),
                    (f'Rseries{c}',f'y{c} w{c} {rd}m'),(f'Ldump{c}',f'w{c} d{c} {ld}u')]:
     start=s.index('\n'+key+' ')+1
     s=s[:start]+key+' '+arg+s[s.index('\n',start):]
  if device.get("oc"):
   limit,resistance,threshold=device['oc']
   s=s.replace('.model OC SW(Ron=39 ',f'.model OC SW(Ron={resistance} ')
   s=s.replace(')-1.6)*5',f')-{threshold})*5')

  # This is a switched-resistance sensitivity study. The voltage threshold
  # stays at 3.8 V in every run to isolate RC delay from gm uncertainty.
  s=s.replace(f'Q SW(Ron={.014+.006*k} ',f'Q SW(Ron={device["ron"]} ')
  for c in 'ab':
   s=s.replace(f'Resr{c} b{c} cap{c} {.047+.035*k}',f'Resr{c} b{c} cap{c} {device["esr"]}')
   if device.get("oc"):
    s=s.replace(f'Soc{c} cp{c} 0 dl{c} 0 OC',
      f'Voc{c} cp{c} sink{c} 0\nBsink{c} sink{c} 0 I={limit}m*tanh(v(sink{c})/{limit*resistance}m)*.5*(1+tanh(v(dl{c})/.0002))')
   if device.get("fault"):
    bridge=device['fault']
    if bridge[-1].lower()==c:
     dest='0' if bridge.startswith('G') else 'cp'+c
     s+=f'Rshort{c} sn{c} {dest} 0.1\n'
   if device.get("matrix"):
    # T6 uses 2 series x 2 parallel. T7 uses 3 x 3. Each element retains
    # the same 10 Gohm numerical path. T6 node names remain unchanged.
    size=device.get("square",2)
    assert size in (2,3) and len(device["matrix"])==4*size*size
    branch=int(c=='b')
    extras=[f'Cinput{c} sn{c} 0 10p']
    if device.get('stray'):
     extras.append(f'Cpar{c} sn{c} cp{c} {device["stray"]}p')
    for group in range(2):
     target='cp'+c if group else '0'
     for side in range(size):
      mid=f'm{branch}{group}{side}'
      series=[target,mid,'sn'+c] if size==2 else [target,mid+'0',mid+'1','sn'+c]
      for pos,nodes in enumerate(zip(series,series[1:])):
       ix=(2*branch+group)*size*size+size*side+pos
       value,state=device['matrix'][ix]
       path=' '.join(nodes)
       if state!='O':extras.append(f'C{ix+9} {path} {value}p')
       leakage='0.1' if state=='S' else '10G'
       extras.append(f'Rcap{ix+9} {path} {leakage}')
    s=s.replace(f'R3{c} sn{c}',('\n'.join(extras)+'\n')+f'R3{c} sn{c}')
   if device.get("filter"):
    shunt,feed=device["filter"][int(c=='b')]
    extras=f'Csn{c} sn{c} 0 {shunt}p\n' if shunt else ''
    if feed:extras+=f'Ch{c} sn{c} cp{c} {feed}p\n'
    s=s.replace(f'R3{c} sn{c}',extras+f'R3{c} sn{c}')
   s=s.replace(f'Cgate{c} gate{c} 0 11n',f'Cgate{c} gate{c} 0 {device["gate"]}n')
   s=s.replace(f'Coss{c} d{c} 0 1n',f'Coss{c} d{c} 0 {device["coss"]}n')
 return s+f""".control
set wr_singlescale
set wr_vecnames
tran {dt}u {end}m 0 {dt}u
wrdata wave.dat v(star) v(ba) v(bb) v(drv) i(vsa) i(vsb) v(da) v(db) v(gatea) v(gateb) v(vsa) v(vsb) v(pga) v(pgb) i(vamp) i(vpack) v(capa) v(capb) v(c0) i(Lwirea) i(Lwireb) v(fa) v(fb) v(ora) v(orb) v(ct){' v(sna) v(snb) v(cpa) v(cpb) i(Voca) i(Vocb)' if device and device.get('oc') else ''}
quit
.endc
.end
"""
def run(case,dividers=None,*,study="",trace=False,metrics=False,device=None):
 name,I,ms,k,f,v,step=case
 cwd=tmp/('sp_'+name);cwd.mkdir(parents=True,exist_ok=True)
 dest=out/study if study else folder
 dest.mkdir(exist_ok=True)
 path=dest/(name+'.cir')
 path.write_text(circuit(case,dividers,device),encoding='ascii')
 w=cwd/'wave.dat'
 w.unlink(missing_ok=True)
 res=subprocess.run([exe,'-b',str(path)],cwd=cwd,text=True,capture_output=True,errors='replace',timeout=360)
 log=res.stdout+'\n'+res.stderr
 (cwd/'log.txt').write_text(log,'utf8')
 if not w.exists():raise RuntimeError(log[-500:])
 dat=np.loadtxt(w,skiprows=1)
 if dat[-1,0]<(ms+4.999)*.001:raise RuntimeError(name+' '+log[-550:])
 t,star,a,b,drv,ia,ib,da,db,ga,gb,sa,sb,pga,pgb,current,bat,ca,cb,c0,la,lb,fa,fb,oa,ob,ct=dat[:,:27].T
 # Integrate on adaptive samples with duplicated transition points preserved.
 def energy(p):
  return float(((p[1:]+p[:-1])*.5*np.diff(t)).sum())
 def diff(p):return p[-1]**2-p[0]**2
 def ctg(p):return len(np.where((p[1:]>4)&(p[:-1]<=4))[0])
 tv=16+.8*k
 V=drv if f in ('ISLAND','LOCAL') else star
 feed=energy(V*current)
 Rd=2*(1+k*.05)
 E1=energy(ia**2)*Rd;E2=energy(ib**2)*Rd
 Et=energy(sum(np.maximum(z-tv,0)*z/.11 for z in (star,a,b)))
 Eloc=energy(drv*np.maximum(drv-tv,0)/.11) if f=='LOCAL' else 0
 Et+=Eloc
 # Energy flowing into the star incl. K1 closed interval, excluding AUX supply.
 src=feed+energy(np.where(ct>.5,(v-star)/.025*star,0))
 # Independent integral of power entering both local chopper harnesses.
 outputs=Eloc+energy(star*(la+lb)+star*star/1950+drv*drv/47000+(star-c0)**2/.12+(star-drv)**2/(1e7 if f in ('ISLAND','LOCAL') else .025)+np.maximum(star-tv,0)*star/.11)+50e-6*(diff(c0)+diff(drv))
 ecap=50e-6*(diff(c0)+diff(drv))+.5*(1000-200*k)*1e-6*(diff(ca)+diff(cb))
 err=abs(src-outputs)
 peak=max(star.max(),a.max(),b.max(),drv.max())
 zener=max(np.max(sa*np.maximum(sa-11.9,0)/4),np.max(sb*np.maximum(sb-11.9,0)/4))
 pwrpk=max(max(ia),max(ib))**2*Rd
 flag='筛查通过'
 if f=='LOCAL':flag='单脉冲锁停' if Eloc<=.6 and peak<21 else '禁止运行'
 elif f=='SHORT_A':flag='必须硬切断'
 elif f in ('NO_AB','NO_XR','ISLAND') or peak>=16 or Et>.002:flag='禁止运行'
 elif f!='OK' and f!='AUX':flag='降级锁停'
 elif peak>=15.5 or max(E1,E2)>1.25 or pwrpk>150 or max(da.max(),db.max())>=42:flag='需降额'
 act=(ia>1)|(ib>1)
 bias=np.minimum(sa,sb)[act].min() if act.any() else 0.
 if 0<bias<(device['floor'] if device else 10) and flag=='筛查通过':flag='门压待核'
 if peak>=14.8 and flag=='筛查通过':flag='钳位后锁停'
 # I²t and timing at the two branch fuses, not a manufacturer trip model.
 cufa=(a-fa)/(1e7 if f=='OPEN_A' else .019)
 cufb=(b-fb)/(1e7 if f=='OPEN_B' else .019)
 row=[name,I,ms,k,f,v,step,star.max(),a.max(),b.max(),drv.max(),peak,max(da.max(),db.max()),ia.max(),ib.max(),feed,E1,E2,Et,ecap,err*1000,ctg(ga),ctg(gb),min(sa.min(),sb.min()),max(sa.max(),sb.max()),zener,pwrpk,bias,energy(cufa**2),energy(cufb**2),flag]
 row=[round(float(x),6) if isinstance(x,(float,np.floating)) else x for x in row]
 if trace or not study and name in ('normal','low_pack','minimum','hot','both','overload','fuseA','noFET','short','isolated_drive','local_TVS','late'):
  # Include actual extrema rather than uniformly decimating away spikes.
  keep={0,len(t)-1}
  for lo in range(0,len(t),max(1,len(t)//330)):
   end=lo+max(1,len(t)//330)
   for x in (star,a,b,drv,ia,ib,da,db):
    keep.add(lo+int(x[lo:end].argmax()));keep.add(lo+int(x[lo:end].argmin()))
  save((study or 'spice')+'/'+name+'.csv',[['ms','Vstar','Va','Vb','Vdrv','Ia','Ib','VdsA','VdsB','VaGate','VbGate','Vdda','Vddb','PGa','PGb','Iregen','Ipack'],*[[round(t[j]*1000,7),*np.round(dat[j,1:17],6)] for j in sorted(keep)]])
 print(name,round(peak,3),round(max(da.max(),db.max()),3),round(E1,4),round(E2,4),round(err*1000,3),flag,flush=True)
 if metrics:
  def switches(g):
   high=t[np.flatnonzero((g[1:]>4)&(g[:-1]<=4))+1]*1e6
   return [round(float(high[0]-1500),5) if high.size else '',round(float(np.min(np.diff(high))),5) if high.size>1 else '']
  row.extend([*switches(ga),*switches(gb)])
 if device:
  ic=[(a-ca)/device['esr'],(b-cb)/device['esr']]
  ci=max(energy(x*x)for x in ic)
  # I^2 R based on load current for the entire cycle (including freewheel)
  # gives a deliberately high conduction estimate, not switching losses.
  heat=max(E1,E2)/Rd*device['ron']
  pulses=max(ctg(ga),ctg(gb))
  # Strong ringing can give sub-microsecond pulses. Count short high states.
  def gate(g):
   h=(g>4).astype('i1')
   on=np.flatnonzero(np.diff(h)==1)+1
   off=np.flatnonzero(np.diff(h)==-1)+1
   if len(on)>len(off):off=np.append(off,len(t)-1)
   return (np.count_nonzero(t[off]-t[on]<1e-6),max(g))
  shortA,highA=gate(ga)
  shortB,highB=gate(gb)
  row.extend([device['pn'],device['esr']*1000,device['ron']*1000,device['floor'],device['gate'],device['coss'],
              round(ci,8),round(math.sqrt(ci/(.001*ms)),6),round(heat*1e3,6),pulses,
              round(float(max(highA,highB)),6),int(shortA+shortB)])
  if device.get('oc'):
   sna,snb,cpa,cpb,oca,ocb=dat[:,27:].T
   extra=[min(sna.min(),snb.min()),max(sna.max(),snb.max()),max(cpa.max(),cpb.max()),max(oca.max(),ocb.max())*1e3]
   row.extend([round(float(z),7) for z in extra])
 w.unlink()
 return row
if __name__=='__main__':
 s=[['支路','偏差组','接通V','退出V','滞回V']]
 for i,k in product(range(2),(-1,0,1)):
  u,d=trip(i,k);s.append(['AB'[i],k,round(u,4),round(d,4),round(u-d,4)])
 save('spice/trip.csv',s)
 args=sys.argv[1:]
 with ThreadPoolExecutor(max_workers=3)as ex:rows=list(ex.map(run,[a for a in cases() if not args or a[0] in args]))
 if not args:
  save('spice/test.csv',[['场景','回灌A','宽度ms','偏差组','故障','初始电压V','步长上限us','星点峰V','A峰V','B峰V','驱动峰V','全局峰V','漏极峰V','A峰值A','B峰值A','输入J','A泄放J','B泄放J','TVS耗能J','储能变化J','星点残差mJ','A触发次','B触发次','控制最低V','控制最高V','稳压峰W','电阻峰W','开通期控制最低V','A积分A2s','B积分A2s','处置'],*rows])
  assert max(r[20]for r in rows)<5

