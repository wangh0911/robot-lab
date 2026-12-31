"""Ground return trial on T7/L20. No isolation claim for a manufactured circuit.
Re-reference every pair locally. Diagnostic wires and sensors are finite impedances.
No mid-pulse opening arc model. Loss of return is applied before initialization.
"""
import re,sys,csv,json,hashlib,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
import numpy as np
import looptest,regen
from balance import save,out
src=out/'loom/pulses';dest=out/'loom/return'
layout=['双端并地','分侧隔离','A侧误跨接']
faults=['完整','A回线增阻','B回线增阻','A回线断','B回线断','双负线断']
def cases():
 for l in range(3):
  for f in range(6):
   for i in (0,1,2):
    for amp in (4,11):yield l,f,i,amp,1
   for amp in (4,11):yield l,f,1,amp,.25
def title(task):return 'RET_%d_%d_%d_%d_%d'%(*task[:4],int(task[-1]*100))
def norton(net):
 # Preserve the Thevenin R and drive current with a local Norton source. Eliminate unused 0 V probes.
 result=[]
 for line in net.splitlines():
  k,*a=line.split()or ['']
  if k.startswith(('Berror','Bdrive')):
   c=k[-1];v=line.split('V=')[1]
   node,r=('dl',1000) if k.startswith('Berror') else ('gate',17.5)
   line=f'{k} gnd{c} {node}{c} I=({v})/{r}'
  if k.startswith(('Rdly','R11')):
   a[0]='gnd'+k[-1]
   line=' '.join([k,*a])
  if k.startswith('Voc')or k in ('Vsa','Vsb'):continue
  if k.startswith('Bsink'):line=k+' '+line.split(' ',1)[1].replace('sink'+k[-1],'cp'+k[-1])
  if k.startswith('Rdump'):line=line.replace(' x'+k[-1]+' ',' f'+k[-1]+' ')
  result.append(line)
 return '\n'.join(result)+'\n'

def build(task):
 l,f,i,amp,step=task
 name=title(task)
 (a,b),common=looptest.links(i);assert not common
 base=(src/f'L20_{i:02}_82_{amp}_0_100.cir').read_text('ascii')
 assert base==regen.circuit(*looptest.build((i,82,amp,-1,1)))
 core,post=base.split('.control')
 net=[];c=None
 for line in core.splitlines():
  if line.startswith('XR24'):line='XR24 '+name+' - split returns. Open fault applied before time zero'
  if line.startswith('* Branch '):
   c=line[9].lower();g='gnd'+c
   v=(a,b)[int(c=='b')]
   n=int(c=='b')
   fail=f in (3+n,5)
   rn=1.e7 if fail else v[0]/2000+(.10 if f==n+1 else 0)
   # J19 / J20 diagnostic ground. 25 mOhm total series, 0.10uH incl connectors:
   # lumped stress, not a cable guarantee. PG & ACT receivers high impedance.
   bond='.010' if l==0 or (l==2 and not n) else '1G'
   # Explicit numerical common-mode capacitor assumption. Never a suggested bond on the PCB.
   net.extend([line, f'Ccm{c} {g} 0 40p',
    f'Rmain{c} {g} neg{c} {rn}',f'Lmain{c} neg{c} 0 {v[1]/2}u',
    f'Rsense{c} {g} sense{c} .025',f'Lsense{c} sense{c} rx{c} .10u',
    f'Rbond{c} rx{c} 0 {bond}',f'Ciso{c} rx{c} 0 4p',
    f'Raux{c} bat aux{c} .025',
    f'Rload{c} aux{c} rx{c} 1500',
    f'RinPg{c} pg{c} rx{c} 1Meg',f'CinPg{c} pg{c} rx{c} 22p',
    f'RinAct{c} mon{c} rx{c} 1Meg',f'CinAct{c} mon{c} rx{c} 22p'])
   continue
  if c and line:
   w=line.split()
   if w[0]=='Rwire'+c:w[3]=str(v[0]/2000)
   if w[0]=='Lwire'+c:w[3]=str(v[1]/2)+'u'
   if w[0]=='Daux'+c:w[1]='aux'+c
   # Replace node fields only. Source amplitudes and switch parameters are unchanged.
   for j in range(1,5 if w[0][0]=='S' else 3):
    if w[j]=='0':w[j]=g
   line=' '.join(w)
   if line.startswith('B'):line=re.sub(r'v\((\w+)\)',lambda m:'v('+m[1]+','+g+')',line)
  net.append(line)
 measures='v(star) v(drv) i(vamp) v(ct) v(c0)'
 for c in 'ab':
  measures+=' '+ ' '.join([f'v(b{c},gnd{c})',f'v(gnd{c})',f'i(Lwire{c})',f'i(Lmain{c})',f'i(Lsense{c})',f'v(rx{c})',f'v(pg{c},rx{c})',f'v(mon{c},rx{c})',f'v(aux{c},rx{c})',f'v(d{c},gnd{c})',f'v(gate{c},gnd{c})'])
 post=re.sub('tran 1u 10m 0 1u',f'tran {step}u 10m 0 {step}u',post)
 post=re.sub('wrdata wave.dat .*','wrdata wave.dat '+measures,post)
 assert f'tran {step}u 10m 0 {step}u'in post
 return norton('\n'.join(net)+'\n.control'+post)
def analyze(task,dat,keep=False):
 l,f,i,amp,step=task
 assert len(dat[0])==28 and dat[-1,0]>.009999
 t,s,d,j,ct,c0=dat[:,:6].T
 def integral(x):return ((x[1:]+x[:-1])*.5*np.diff(t)).sum()
 aa,bb=dat[:,6:17].T,dat[:,17:].T
 # KCL at the star excludes upstream battery diversion to the auxiliary supply.
 e=integral(s*(j+np.where(ct>.5,(12.6-s)/.025,0)-aa[2]-bb[2]-s/1950-(s-c0)/.12-(s-d)/.025-np.maximum(s-16.8,0)/.11))
 assert abs(e)<.0001,e
 peak=max(max(s),max(d),max(aa[0]),max(bb[0]))
 r=[title(task),layout[l],faults[f],i,amp,step,peak,max(s),abs(e)*1.e3]
 ready=True
 trace=[t*1000,s]
 for a in (aa,bb):
  vp,g,feed,m,diag,rx,pg,act,vdd,ds,vgs=a
  active=(t>.0013)&(t<.0065)
  live=(vdd>=5)&(pg>=1.25)
  ready=ready and np.all(live[active])
  r.extend([max(abs(m)),max(abs(diag)),integral(diag**2),max(abs(g)),min(pg[active]),min(vdd[active]),max(abs(ds)),int(np.all(live[active]))])
  trace.extend([m,diag,g,pg,vdd])
 if keep:
  indices={0,len(t)-1}
  for lo in range(0,len(t),max(1,len(t)//200)):
   for arr in trace[1:]:
    val=arr[lo:lo+max(1,len(t)//200)]
    indices.update((lo+int(val.argmin()),lo+int(val.argmax())))
  save('loom/return/'+title(task)+'.csv',[['ms','星点V','A主负A','A诊断地A','A地偏V','A_PG','A供电V','B主负A','B诊断地A','B地偏V','B_PG','B供电V'],*[[round(float(a[ix]),7)for a in trace]for ix in sorted(indices)]])
 # No permission is granted by the diagnostic readback.
 condition='仅正常对照' if not f and l==1 and ready and peak<14.8 else '故障或对照停用'
 r.extend([int(ready),int(ready and bool(f)),condition])
 return [round(float(x),9)if isinstance(x,(float,np.floating))else x for x in r]
def run(task):
 dest.mkdir(exist_ok=True);cache=regen.tmp/'returns';cache.mkdir(exist_ok=True)
 key=title(task);p=dest/(key+'.cir');net=build(task)
 stamp=hashlib.sha256(net.encode()+Path(__file__).read_bytes()).hexdigest()
 cached=cache/(stamp+'.json')
 l,f,i,amp,dt=task
 keep=l<2 and f in (0,3,4) and i==1 and amp==11 and dt==1
 if '--resume'in sys.argv and p.is_file()and p.read_text('ascii')==net and cached.exists()and(not keep or p.with_suffix('.csv').exists()):return json.loads(cached.read_text('utf8'))
 p.write_text(net,'ascii')
 with TemporaryDirectory(dir=regen.tmp,prefix='rx_')as wd:
  r=subprocess.run([regen.exe,'-b',str(p)],cwd=wd,capture_output=True,text=True,errors='replace',timeout=200)
  w=Path(wd)/'wave.dat'
  if r.returncode or not w.exists()or 'aborted' in r.stderr:raise RuntimeError((key,r.stdout[-350:],r.stderr[-900:]))
  row=analyze(task,np.loadtxt(w,skiprows=1),keep)
 cached.write_text(json.dumps(row,ensure_ascii=False),'utf8')
 print(key,'peak',round(row[6],3),'diag',round(row[10],4),round(row[18],4),'pg',row[-3],flush=True)
 return row
def summarize(rows):
 hdr=['编号','连接方式','主负回路','线参组','回灌A','步长us','最高V','星点V','星点残差mJ']
 for side in 'AB':hdr.extend([side+s for s in ('主负峰A','诊断地峰A','诊断地A2s','地偏峰V','PG最低V','接收供电低V','Vds最大V','PG全程高')])
 hdr+=['两PG高','负线故障仍高','处置']
 assert len(rows)==144 and all(len(r)==len(hdr)for r in rows)
 save('loom/return/test.csv',[hdr,*rows])
 result=[['连接方式','主负回路','组数','诊断地峰A','主负峰A','最大地偏V','母线最高V','达14.8组','两PG高组','负线故障仍高组','主峰步差mV']]
 for l in layout:
  for fault in faults:
   a=[r for r in rows if r[1]==l and r[2]==fault]
   assert len(a)==8
   delta=max(abs(z[6]-w[6]) for z in a for w in a if z[3:5]==w[3:5]and z[5]!=w[5])
   result.append([l,fault,len(a),max(max(r[10],r[18])for r in a),max(max(r[9],r[17])for r in a),max(max(r[12],r[20])for r in a),max(r[6]for r in a),sum(r[6]>=14.8 for r in a),sum(r[-3]for r in a),sum(r[-2]for r in a),round(delta*1000,5)])
   print(*result[-1])
 save('loom/return/summary.csv',result)
def verify():
 seq=list(cases());assert len(seq)==144 and {title(c) for c in seq}=={p.stem for p in dest.glob('*.cir')}
 for c in seq:assert build(c)==(dest/(title(c)+'.cir')).read_text('ascii')
 print('loom/return',len(seq),'exact matches')
if __name__=='__main__':
 if '--sample'in sys.argv:
  for l in range(3):
   for f in (0,3,4,5):run((l,f,1,11,1))
 elif '--verify'in sys.argv:verify()
 else:
  with ThreadPoolExecutor(max_workers=3)as pool:summarize(list(pool.map(run,cases())))
