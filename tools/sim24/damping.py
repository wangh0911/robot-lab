"""XR24 T5 candidate. Added sense filters plus current-limited comparator.

Separate from both XR24 and T4. Uses the same comparator equations for the
unfiltered and filtered controls. No transistor SOA or hardware response claim.
"""
import csv,sys
from itertools import product
from concurrent.futures import ThreadPoolExecutor
from balance import out,save
from silicon import prepare
from regen import run,cases

# Current limit mA, saturation slope in ohms, receiving logic threshold V.
ocsets=[(6,160,.8),(10,70,1.6),(16,39,2.4)]
def plans():
 # Compare the same operating point and same current-limited OC model.
 # A has 68 pF from trip to sense + 3300 pF to G. B has 1000 pF to G.
 for i,esr,g in product((4,11),(18,82),('bare','shunt','both')):
  yield (f'{g}_{esr}_{i}',i,2,1,'OK',12.6,1),esr,1,1,0,0,0,g
 for name in ['bare','both']:
  yield (name+'_quarter',4,2,1,'OK',12.6,.25),82,1,1,0,0,0,name
 # Independent branch errors and actual input voltage, 11 A for 10 ms.
 for n,(u,v,pack,esr,h) in enumerate(product((-1,1),(-1,1),(9.6,11.1,12.6),(18,82),(-1,1))):
  yield (f'edge{n}',11,10,1,'OK',pack,1),esr,u,v,h,-h,int(h+1),'both'
 # Exercise isolated filter tolerances. Do not infer independence of real faults.
 for n,(i,esr,k,a,b,oc) in enumerate(product((4,11),(18,82),(-1,1),(-1,1),(-1,1),(0,2))):
  yield (f'drift{n}',i,5,k,'OK',12.6,1),esr,1,1,a,b,oc,'both'
 for n,(fault,amp) in enumerate(product(('C9o','C10o','C11o','C9s','C10s','C11s'),(4,11))):
  yield (f'{fault}_{amp}',amp,3,1,'OK',12.6,1),82,1,1,0,0,0,fault
 # Use all unchanged baseline test conditions, including fault and overload.
 for a in cases():
  yield ('T5_'+a[0],*a[1:]),18,a[3],a[3],0,0,1,'both'
 # Alternative device, same filter, low supply and uncorrelated offsets.
 for ty,x,amp in product(('F','L','M'),(9.6,12.6),(4,11)):
  yield (f'fet{ty}{int(x*10)}_{amp}',amp,10,1,'OK',x,1),18,1,1,0,0,1,'both'

def probe(q):
 c,esr,pa,pb,ds,dh,oc,mode=q
 key=c[0]
 typ=key[3] if key.startswith('fet')else 'M'
 c,parts,cfg=prepare((typ,esr,c,pa,pb))
 # 10 pF input + board assumption, 6% filter endpoints include initial
 # tolerance and drift. Faults remove one part and retain parasitics.
 a=0 if mode in ('bare','C10o') else 3300*(1+ds*.06)
 b=0 if mode in ('bare','shunt','C9o') else 68*(1+dh*.06)
 u=0 if mode in ('bare','C11o') else 1000*(1+ds*.06)
 cfg.update(filter=((a+10,b),(u+10,0)),oc=ocsets[oc],fault={'C9s':'Fa','C10s':'Ga','C11s':'Gb'}.get(mode))
 return c,parts,cfg

def compute(q):
 c,parts,cfg=probe(q)
 key=c[0]
 name=q[-1]
 r=run(c,parts,study='damping',metrics=True,device=cfg,
       trace=key in ('bare_82_4','both_82_4','T5_both','T5_overload','C9s_4','T5_low_pack'))
 return classify(q,r,cfg)

def classify(q,r,cfg):
 c=q[0];name=q[-1]
 rate=max(r[21:23])/r[2]
 warn=[]
 if name.startswith('C'):warn.append('电容故障停用')
 if r[30]!='筛查通过':warn.append(r[30])
 if r[46] or rate>50 or any(z!=''and z<2 for z in (r[32],r[34])):warn.append('短脉冲或密集开关')
 if r[11]>=14.8 and '锁停' not in r[30]:warn.append('超过锁停线')
 if r[47]<0 or r[48]>r[23]-2:warn.append('输入超工作窗')
 if r[45]>14:warn.append('检查门极钳位')
 if r[50]>cfg['oc'][0]+.05:warn.append('复核输出电流')
 if r[31]!='' and r[33]!='' and r[31]>=r[33] and c[4]=='OK':warn.append('B先导通')
 return [*r,*q[2:],round(rate,5),'、'.join(warn)or'仅本工况内']

def main():
 with (out/'switches/test.csv').open(encoding='utf-8-sig')as f:keys=next(csv.reader(f))[:47]
 keys+=['输入低V','输入高V','输出高V','灌电流峰mA','A偏差','B偏差','并联容差组','反馈容差组','比较器组','滤波状态','较多开通次每ms','综合复核']
 jobs=list(plans())
 assert len({j[0][0] for j in jobs})==len(jobs)
 def collect(i):
  # Keep completed results in a scratch directory to allow restarts.
  from hashlib import sha256
  import inspect,json,regen
  key=sha256((regen.circuit(*probe(i)) + inspect.getsource(regen.run)+inspect.getsource(compute)).encode()).hexdigest()
  path=out.parent.parent/'tmp/sim24/filter-results'/(key+'.json')
  path.parent.mkdir(exist_ok=True,parents=True)
  if '--resume' in sys.argv and path.is_file() and (out/'damping'/(i[0][0]+'.cir')).is_file():
   return json.loads(path.read_text('utf8'))
  row=compute(i)
  path.write_text(json.dumps(row,ensure_ascii=False),'utf8')
  return row
 with ThreadPoolExecutor(max_workers=3)as pool:records=list(pool.map(collect,jobs))
 assert all(len(t)==len(keys)for t in records)
 assert max(t[20] for t in records)<5
 save('damping/test.csv',[keys,*records])
 from collections import Counter
 for n in ('edge','drift','T5_','fet'):
  v=[t for t in records if t[0].startswith(n)]
  print(n,len(v),max(t[11] for t in v),max(t[57]for t in v),Counter(t[-1]for t in v))
 print('complete',len(records))
if __name__=='__main__':main()
