"""E10 one-coil release path. No gate-drive or commercial macro-model claims.
The two normally blocking high-side cutoffs isolate the slow PWM catch path.
The independent direct TVS paths remain at the winding after loss of power.
"""
from balance import *
from regen import exe,tmp
from itertools import product
import numpy as np
import subprocess
from concurrent.futures import ThreadPoolExecutor
folder=out/'E10'
def line(label,supply,R,L,I,mode,delay,bv,dt):
 # P-MOS body diodes conduct from drain to source. N-MOS opposite.
 # Low comparator/permit circuit not represented: switch times are inputs here.
 def cmd(k,t,stuck):
  if stuck:return f'V{k} {k} 0 5'
  return f'V{k} {k} 0 pwl(0 5 {t}u 5 {t+1}u 0)'
 def tv(k):
  if mode=='TVS_open' and k=='1':return ''
  first=f'D{k}a d a{k} ds' if mode!='diode_short' or k!='1' else f'R{k}a d a{k} 3m'
  z=f'D{k}c x{k} w{k} z{k}' if mode!='TVS_short' or k!='1' else f'R{k}c x{k} w{k} 3m'
  return f'''{first}
D{k}b a{k} w{k} ds
{z}
D{k}d pin{k} x{k} z{k}
Vs{k} pin{k} p 0
R{k}z x{k} p 22Meg
R{k}w w{k} p 22Meg
R{k}b a{k} p 22Meg'''
 # The initial condition is postulated current immediately before removal of low drive.
 # 10 us of nominal gate latency after permission is removed.
 return f"""XL650 E10 release {label} 
* surrogate SPICE models, not a certified design
Vdd b 0 {supply}
{cmd('a',delay*.8,mode in ['H1_short','both_short','plain','all_short'])}
{cmd('c',delay,mode in ['H2_short','both_short','plain','all_short'])}
{cmd('g',10,mode in ['pwm_short','all_short'])}
Sa b m a 0 swp
Sb m p c 0 swp
Da m b ds
Db p m ds
Cda m b 480p
Cdb p m 480p
Rp p 0 3Meg
Rcoil p k {R}
Lcoil k d {L}m ic={I}
Cp p d 720p
Sn d s g 0 swn
Dn s d ds
Cdn s d 720p
Rs s 0 .2
Rd d 0 4Meg
{''if mode=='freewheel_open' else 'Dslow d f ds'+chr(10)+'Dslow2 f b ds'}
{'Rfail d f 4m'if mode=='freewheel_short' else ''}
{tv('1') if mode!='plain' else ''}
{tv('2') if mode!='plain' else ''}
.model swp sw(ron=.18 roff=50Meg vt=2.5 vh=.1)
.model swn sw(ron=.09 roff=50Meg vt=2.5 vh=.1)
.model ds d(is=1u n=1.35 rs=.095 cjo=40p)
.model z1 d(bv={bv} ibv=1m n=1.3 rs=.32 cjo=160p)
.model z2 d(bv={bv+.35} ibv=1m n=1.3 rs=.32 cjo=160p)
.options method=gear reltol=1e-5 abstol=1e-10 chgtol=1e-15
.control
set wr_singlescale
set wr_vecnames
tran {dt}u 30m 0 {dt}u uic
wrdata release.dat i(lcoil) v(b,m) v(m,p) v(d,s) v(d,p) {('i(vs1)' if mode!='TVS_open' else 'v(a)')+' i(vs2)'if mode!='plain'else 'v(a) v(a)'}
quit
.endc
.end
"""
def run(c):
 name,V,R,L,I,mode,delay,bv,dt=c
 dir=tmp/('e10_'+name);dir.mkdir(parents=True,exist_ok=True)
 p=folder/(name+'.cir')
 p.write_text(line(*c),encoding='ascii')
 w=dir/'release.dat'
 if w.exists():w.unlink()
 r=subprocess.run([exe,'-b',str(p)],cwd=dir,text=True,capture_output=True,errors='replace',timeout=100)
 msg=r.stdout+r.stderr
 (dir/'test.log').write_text(msg,encoding='utf-8')
 if r.returncode or 'aborted' in msg or not w.is_file():raise RuntimeError((name,msg[-450:]))
 a=np.loadtxt(w,skiprows=1)
 t,j,q1,q2,q3,vc,d1,d2=a.T
 assert t[-1]>.0299 and np.isfinite(a).all()
 if mode in ['TVS_open','plain']:d1*=0
 if mode=='plain':d2*=0
 dur=t[np.flatnonzero(abs(j)>.01)[-1]+1]if abs(j[-1])<=.01 else np.inf
 peak=np.maximum.reduce([abs(q1),abs(q2),abs(q3)])
 e1,e2=[np.trapezoid(v.clip(0)*vc.clip(0),t)*1000 for v in (d1,d2)]
 voltage=peak.max()
 masked=mode in ['plain','both_short','all_short']
 reason='禁止或失效对照'if masked else '超界'if dur>.006 or voltage>=80 or j.max()>=2 else '电气时间预算内'
 def n(x,k=6):return float(round(x,k)) if np.isfinite(x)else'未衰减'
 d=[name,mode,V,R,L,I,delay,bv,dt,*map(n,[dur*1000,j.max(),q1.max(),q2.max(),q3.max(),voltage,vc.max(),e1,e2]),reason]
 if name in ['peak','hold','plain','H1_short','both_short','all_short','TVS_open','TVS_short','pwm_short','freewheel_open','fine']:
  picks=np.unique(np.r_[np.arange(0,len(t),max(1,len(t)//500)),np.argmax(abs(j)),np.argmax(peak),np.argmax(vc),len(t)-1])
  save('E10/'+name+'.csv',[['时间ms','绕组A','QH1压差V','QH2压差V','QL压差V','反压V','退磁1路A','退磁2路A']]+[[n(tt*1000),*map(n,row)]for tt,*row in a[picks]])
 print(name,d[9],d[10],d[14],reason,flush=True)
 return d
def main():
 folder.mkdir(exist_ok=True)
 with (out/'W35-linkage.csv').open(encoding='utf-8-sig')as f:links=list(csv.DictReader(f))
 assert max(float(r['割线电感mH'])for r in links)<51
 assert max(float(r['静拉力N'])for r in links if float(r['电流A'])==.010)<.014
 # 55mH is a linear high-inductance stress case; this overstates stored energy at 1.38 A.
 rows=[['代号','故障','电源V','绕组Ω','假设电感mH','初始电流A','截止延时μs','单管击穿V','最大步长μs','衰减至10mA用时ms','峰值A','QH1峰V','QH2峰V','QL峰V','器件最大压差V','反压峰V','退磁1路mJ','退磁2路mJ','结果']]
 cases=[(name,24,7,55,I,mode,300,16.7,dt)for name,I,mode,dt in [('peak',1.38,'OK',2),('hold',.35,'OK',2),('fine',1.38,'OK',.35),('plain',1.38,'plain',2)]]
 for fault in ['H1_short','H2_short','pwm_short','TVS_open','TVS_short','diode_short','freewheel_open','freewheel_short','both_short','all_short']:
  cases.append((fault,25.2,7,55,1.38,fault,300,18.5,2))
 for i,(R,L,I,V)in enumerate(product([6.7,10],[10,55],[.35,1.38],[22.8,25.2])):
  for j,mode in enumerate(['OK','TVS_short','pwm_short']):
   cases.append((f'e{i:02d}_{j}',V,R,L,I,mode,300,16.7,3))
 with ThreadPoolExecutor(max_workers=2)as ex:
  for row in ex.map(run,cases):
   rows.append(row);save('E10/drop.csv',rows)
 assert abs(rows[1][9]-rows[3][9])<.02
 assert float(rows[4][9])>10
if __name__=='__main__':main()
