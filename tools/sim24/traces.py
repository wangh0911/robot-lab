"""Replay the fifteen short controls with identical circuit text and save waveforms."""
import damping,stability,regen
from balance import out
from concurrent.futures import ThreadPoolExecutor
import csv

def records(dir):
 f=out/dir/'test.csv'
 if not f.exists():return {}
 with f.open(encoding='utf-8-sig')as a:return {r[0]:r for r in list(csv.reader(a))[1:]}

def replay(case):
 folder,(c,p,cfg)=case
 key=c[0]
 base=out/folder
 assert regen.circuit(c,p,cfg)==(base/(key+'.cir')).read_text('ascii')
 if not (base/(key+'.csv')).exists():
  row=regen.run(c,p,study=folder,metrics=True,device=cfg,trace=True)
  ref=records(folder)
  if key in ref:assert all(str(v)==x for v,x in zip(row,ref[key]))
 return key

def main():
 controls=[('damping',damping.probe(q))for q in damping.plans() if q[0][0].startswith(('both_','bare_'))]
 controls+=[('stable',stability.build(q))for q in stability.plans()if q[0][0][0].startswith('both_')]
 assert len(controls)==15
 with ThreadPoolExecutor(max_workers=2)as pool:print(list(pool.map(replay,controls)))
if __name__=='__main__':main()
