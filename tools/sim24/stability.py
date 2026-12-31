"""XR24 T6. Distinct capacitors in ngspice and on the board. No real hardware.

Four equal capacitors in two parallel strings of two. Single-component faults
retain a path, common tracks and double faults can still defeat a channel.
"""
from balance import out,save
from itertools import product
from concurrent.futures import ThreadPoolExecutor
import csv,sys,hashlib,json,inspect
import regen,damping
from damping import classify

def plans():
 for q in damping.plans():
  name=q[0][0]
  if q[-1]!='both':continue
  yield q,'',(),0
 # One open and one short on separate trials for all sixteen positions.
 # Repeat every terminal state at two currents, with a deliberately aged ESR.
 for no,bad,amp in product(range(9,25),'OS',(4,11)):
  yield ((f'C{no}{bad}_{amp}',amp,5,1,'OK',12.6,1),82,1,1,0,0,0,'both'),bad,(no,),0
 # Both shorted in one string vs both parallel paths open. Forbidden to operate.
 for n,bad in product((9,13,17,21),'OS'):
  fault=(n,n+1 if bad=='S'else n+2)
  yield ((f'pair{n}{bad}',11,4,1,'OK',12.6,1),82,1,1,0,0,0,'both'),bad,fault,0
 # Original T5 trouble spot. Worst k=-1 and asynchronous input offsets.
 for i,(offset,pa,pb,pack)in enumerate(product((0,3,8,18),(-1,1),(-1,1),(9.6,12.6))):
  yield ((f'par{i}',11,5,-1,'OK',pack,1),82,pa,pb,-1,-1,0,'both'),'',(),offset
 # Same physics for B-side optional-value sweep, feedback applied to both paths.
 for n,x in enumerate([5,10,15,22,33,47,68]):
  for q in damping.plans():
   if q[0][0] not in ('drift48','drift50','drift52','drift54','drift57','drift63'):continue
   c,*rem=q
   yield (('B'+str(x)+'_'+c[0],*c[1:]),*rem),'',(),-x

def build(task):
 q,bad,faults,offset=task
 c,p,cfg=damping.probe(q)
 (a,f),(b,_)=cfg.pop('filter')
 cap=(-offset if offset<0 else 15)*(1+q[5]*.06)
 values=[v for val in [a-10,f,b-10,cap]for v in [val]*4]
 cfg['matrix']=[(v,bad if ix in faults else 'N')for ix,v in enumerate(values,9)]
 cfg['stray']=max(0,offset)
 c=('T6_'+c[0].removeprefix('T5_'),*c[1:])
 return c,p,cfg

def execute(task):
 q,bad,faults,z=task
 c,p,cfg=build(task)
 key=c[0]
 s=regen.circuit(c,p,cfg)
 ident=hashlib.sha256((s+inspect.getsource(regen.run)+inspect.getsource(classify)).encode()).hexdigest()
 path=out.parent.parent/'tmp/sim24/cell'/ (ident+'.json')
 path.parent.mkdir(parents=True,exist_ok=True)
 stored=out/'stable'/(key+'.cir')
 if '--resume' in sys.argv and path.is_file() and stored.is_file() and stored.read_text('ascii')==s:
  row=json.loads(path.read_text('utf8'))
 else:
  row=regen.run(c,p,study='stable',metrics=True,device=cfg,
       trace=key in ('T6_normal','T6_both','T6_drift48','T6_both_82_4','T6_C9S_11','T6_pair9S','T6_overload','T6_low_pack'))
  path.write_text(json.dumps(row,ensure_ascii=False),'utf8')
 cat='双故障' if len(faults)==2 else '单故障' if bad else '反馈试配' if z<0 else '寄生耦合' if key.startswith('T6_par') else '独立偏差' if key.startswith('T6_edge') else '元件漂移' if key.startswith('T6_drift') else '功率管对照' if key.startswith('T6_fet') else '基线重放'
 check=classify(q,row,cfg)
 return [*check,cat,' '.join('C'+str(n) for n in faults),'开路' if bad=='O' else '短路' if bad else '',max(z,0),-z if z<0 else 15,
         ('发现故障须停用' if bad else '试配未装板' if z<0 else '仅本工况内' if check[-1]=='仅本工况内'else '停止复核')]

def main():
 with (out/'damping/test.csv').open(encoding='utf-8-sig')as f:h=next(csv.reader(f))
 h+=['组别','故障件','故障形式','附加寄生pF','B反馈标称pF','处置']
 q=list(plans())
 assert len(set(build(t)[0][0] for t in q))==len(q)
 print('running',len(q),'T6 cases',flush=True)
 with ThreadPoolExecutor(max_workers=3)as pool:a=list(pool.map(execute,q))
 assert all(len(x)==len(h)for x in a)and max(x[20]for x in a)<5
 save('stable/test.csv',[h,*a])
 summary=[['组别','试验数','峰值V','达14.8V次数','短脉冲工况','输入越窗','门压低','仅本工况内','说明']]
 from collections import Counter
 for k in dict.fromkeys(x[59]for x in a):
  rows=[x for x in a if x[59]==k]
  notes=('故障注入后无条件停用。诊断覆盖仍需另验。' if '故障'in k else '仅用于器件选择。' if k=='反馈试配' else '包含故障对照。' if k=='基线重放' else '检查条件内结论。')
  record=[k,len(rows),max(r[11]for r in rows),sum(r[11]>=14.8 for r in rows),sum('短脉冲'in r[58]for r in rows),sum('输入超'in r[58]for r in rows),sum('门压'in r[58]for r in rows),sum(r[-1]=='仅本工况内'for r in rows),notes]
  print(record[:8],Counter(r[58]for r in rows),flush=True)
  summary.append(record)
 save('stable/cases.csv',summary)
if __name__=='__main__':main()
