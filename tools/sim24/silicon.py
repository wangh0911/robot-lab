"""XR24 T4: compare gate drive and local reservoir options without substitutions."""
from balance import out,save
import csv
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from tune import designs,divider
from regen import run,cases
# Model key, part, on-resistance stress mOhm, effective nF, Coss nF, rail floor.
# Gate charge divided by test voltage is an approximation, not a capacitance curve.
models={
 'F':('IRF3205PBF',20,11,1,10),
 'M':('MGP060N06L',23,3.7,.484,5),
 'L':('IRLZ44NPBF',50,9.6,.4,5.5),
}
def jobs():
 # A/B bias at either limit. Separate 9.6 V rail and full pack. Same logic
 # trip voltage, same local capacitance, only one corner at a time.
 for typ,pack,p in product('FML',(9.6,12.6),(-1,1)):
  yield typ,18,(f'{typ}_{int(pack*10)}_{p+1}',11,10,1,'OK',pack,1),p,p
 for n,(pack,pa,pb,esr)in enumerate(product((9.6,11.1,12.6),(-1,1),(-1,1),(12,24,36))):
  yield 'M',esr,(f'Mix{n}',11,10,1,'OK',pack,1),pa,pb
 for n,(I,E) in enumerate(product((2,4,6),(12,18,24,36,47,82))):
  yield 'M',E,(f'Burst{n}',I,2,1,'OK',12.6,1),1,1
 for a in cases():
  if a[0].startswith('sw'):continue
  yield 'M',18,('M_'+a[0],*a[1:]),a[3],a[3]

def prepare(args):
 typ,esr,c,ka,kb=args
 pn,ron,cg,co,floor=models[typ]
 config=dict(pn=pn,ron=ron/1000,gate=cg,coss=co,floor=floor,esr=esr/1000)
 parts=[divider(x,y)for x,y in zip(designs['T4'],(ka,kb))]
 return c,parts,config

def measure(arg):
 c,parts,cfg=prepare(arg)
 row=run(c,parts,study='switches',trace=c[0] in ('M_96_2','L_96_2','F_96_2','M_both','M_late','Burst7','Burst11'),metrics=True,device=cfg)
 flag=row[30]
 # Watch thresholds for this simulation series only. Remain unapproved
 # even if no flags appear. Do not reinterpret simulated watts as SOA data.
 rapid=row[44]/c[2]
 warning=[]
 if flag!='筛查通过':warning.append(flag)
 if row[46] or rapid>50:warning.append('短脉冲或密集开关')
 if row[45]>14:warning.append('检查门极钳位')
 if row[11]>=14.8 and '锁停' not in flag:warning.append('超过锁停线')
 return [*row,*arg[-2:],round(rapid,5),'、'.join(warning) or '仅本工况内']

def main():
 with (out/'spice/test.csv').open(encoding='utf-8-sig') as f:keys=next(csv.reader(f))
 keys+=['A首次us','A最短周期us','B首次us','B最短周期us','对照器件','等效串阻mΩ','模型开态mΩ','控制筛查V','门等效nF','输出nF','电容积分A2s','按脉宽折算A','单管导通估算mJ','最多开通次','门压峰V','短于1us数','A偏差','B偏差','较多开通次每ms','复核']
 q=list(jobs())
 with ThreadPoolExecutor(max_workers=2) as pool:rows=list(pool.map(measure,q))
 assert len(q)==len({t[0]for t in rows}) and all(len(r)==len(keys)for r in rows)
 assert max(t[20]for t in rows)<5
 save('switches/test.csv',[keys,*rows])
 print(len(rows),'comparisons; max mix',max(t[11]for t in rows if t[0].startswith("Mix")))
if __name__=='__main__':main()
