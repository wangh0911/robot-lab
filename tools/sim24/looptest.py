"""XR24-T7 sensitivity to L20 link geometry and single-feed regression controls."""
import csv,sys,json,hashlib
from functools import lru_cache
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
from balance import save,out
import triplet,regen
from damping import classify

def read(f):
 with (out/(f+'.csv')).open(encoding='utf-8-sig')as h:return list(csv.reader(h))
@lru_cache(None)
def cut():return {r[0]:r for r in read('loom/L20-cut')[1:]}
# terminal/PCB aggregate in mΩ, feed µH, extra loop resistance (mΩ), dump µH, temperature
# Independent variables, not a field distribution. Loop area, contact and fuse trials only.
regimes={
 'tight':(4,.15,15,1,20),'std':(15,.5,45,3,85),'high':(32,1.5,75,5,85),
 'oxid':(80,.5,45,3,85),'openL':(15,3.0,45,7,85),'idle':(1.e10,.5,45,3,85)
}
sets=[
 ('短且低阻','tight','tight',False),('一般假设','std','std',False),
 ('高阻与高感','high','high',False),('A低B高','tight','high',False),
 ('A高B低','high','tight',False),('A端接劣化','oxid','std',False),
 ('B端接劣化','std','oxid',False),('两端接劣化','oxid','oxid',False),
 ('大环路','openL','openL',False),('共用单线对照','std','std',True),
 ('共线高感对照','high','high',True),('A断路','idle','std',False),
 ('B断路','std','idle',False)]
def branch(regime,k,load):
 r,l,rd,ld,temp=regimes[regime]
 col=13 if temp==20 else 14
 return (round(r+float(cut()[k][col]),6),l,round(rd+float(cut()[load][col]),6),ld)
def links(num):
 _,a,b,shared=sets[num]
 a,b=branch(a,'J08','J09'),branch(b,'J18','J10')
 common=a[:2]if shared else ()
 if shared:a,b=(2,.05,*a[2:]),(2,.05,*b[2:])
 return (a,b),common
def cases():
 for i in range(len(sets)):
  # Keep device stress identical across harnesses. ESR is separately varied.
  for esr in (18,82):
   for amp in (4,11):
    for group in range(-1,4):
     if amp==4 and group>=0:continue
     yield i,esr,amp,group,1
  # Slow time step checks are repeated at .25 us on the most energetic normal filter case.
  yield i,82,11,-1,.25
def model(task):
 i,esr,amp,group,dt=task
 key=f'L20_{i:02}_{esr}_{amp}_{group+1}_{int(dt*100)}'
 q=((key,amp,5,1,'OK',12.6,dt),esr,1,1,0,0,0,'both')
 short=()if group==-1 else tuple((n+9+group*9,'S')for n in range(2))
 c,p,cfg=triplet.build((q,short,0,'',1))
 cfg['loom']=links(i)
 return q,short,((key,*c[1:]),p,cfg)
def build(task):return model(task)[2]
def run(task):
 q,short,(c,p,cfg)=model(task)
 name=c[0];i,esr,amp,group,dt=task
 cache=regen.tmp/'loom';cache.mkdir(exist_ok=True)
 net=regen.circuit(c,p,cfg)
 path=out/'loom/pulses'/(name+'.cir')
 key=hashlib.sha256(net.encode()+Path(regen.__file__).read_bytes()).hexdigest()
 record=cache/(key+'.json')
 trace=group==-1 and amp==11 and esr==82 and dt==1 and i in (0,1,2,5,7,9,10,11,12)
 if '--resume'in sys.argv and record.exists()and path.exists() and path.read_text('ascii')==net and (not trace or path.with_suffix('.csv').exists()):
  row=json.loads(record.read_text('utf8'))
 else:
  row=regen.run(c,p,study='loom/pulses',metrics=True,device=cfg,trace=trace)
  record.write_text(json.dumps(row,ensure_ascii=False),'utf8')
 result=classify(q,row,cfg)
 flag='独立对照'if i<=4 else '故障或布置反例'
 mode='停用复核'if short or i>=5 or result[58]!='仅本工况内'else '限本工况'
 return [*result,i,sets[i][0],flag,triplet.fields(short)[0],mode]
def summarize(data):
 assert len(data)==169 and max(float(r[20])for r in data)<.1
 header=read('triple/test')[0][:59]+['编号','连接','类别','短路电容','处置要求']
 assert all(len(r)==len(header)for r in data)
 save('loom/pulses/test.csv',[header,*data])
 tab=[['编号','连接','A输入mΩ','A输入µH','A泄放mΩ','A泄放µH','B输入mΩ','B输入µH','B泄放mΩ','B泄放µH','共用mΩ','共用µH']]
 res=[['编号','连接','组数','峰值≥14.8V','电气筛查未过','无短路峰V','含短路峰V','Vds峰值V','步长峰值差mV','峰值工况','处置']]
 for i,(title,*_)in enumerate(sets):
  (a,b),common=links(i)
  tab.append([i,title,*a,*b,*(common or (0,0))])
  block=[r for r in data if r[59]==i]
  base=[r for r in block if not r[62]]
  dt=[r[11]for r in base if r[36]==82 and r[1]==11]
  assert len(dt)==2
  peak=max(block,key=lambda r:r[11])
  res.append([i,title,len(block),sum(r[11]>=14.8 for r in block),sum(r[58]!='仅本工况内'for r in block),max(r[11]for r in base),peak[11],max(r[12]for r in block),round(abs(dt[0]-dt[1])*1e3,4),peak[0],('有异常' if any(r[58]!='仅本工况内'for r in block)else '限本工况') if i<=4 else '反例锁停'])
  print(*res[-1],flush=True)
 save('loom/pulses/groups.csv',tab);save('loom/pulses/summary.csv',res)
if __name__=='__main__':
 (out/'loom/pulses').mkdir(exist_ok=True)
 args=list(cases())
 if '--sample'in sys.argv:
  for ix in (0,13,25,89,141,158):print(run(args[ix])[58:])
 else:
  with ThreadPoolExecutor(max_workers=3)as pool:summarize(list(pool.map(run,args)))
