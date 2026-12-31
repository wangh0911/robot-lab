"""Sensitivity to uncertain common-mode capacitance in the isolated-reference trial."""
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
import csv,subprocess,sys
import numpy as np
from balance import out,save
import returns as rx
from looptest import read
from itertools import product
root=rx.dest/'stray'
def jobs():return [(a,f,1,11,1,c)for a,f,c in product(range(3),(0,3,5),(20,1000))]
def key(task):return rx.title(task[:-1])+'_'+str(task[-1])
def build(task):
 n=rx.build(task[:-1])
 for c in 'ab':
  tag=f'Ccm{c} gnd{c} 0 '
  assert tag+'40p'in n
  n=n.replace(tag+'40p',tag+str(task[-1])+'p')
 return n
def one(task):
 path=root/(key(task)+'.cir')
 path.write_text(build(task),'ascii')
 with TemporaryDirectory(dir=rx.regen.tmp,prefix='rxz_')as wd:
  x=subprocess.run([rx.regen.exe,'-b',str(path)],cwd=wd,capture_output=True,text=True,errors='replace',timeout=200)
  assert x.returncode==0 and 'aborted'not in x.stderr,(path,x.stderr[-230:])
  row=rx.analyze(task[:-1],np.loadtxt(Path(wd)/'wave.dat',skiprows=1))
 old=next(v for v in read('loom/return/test')[1:] if v[0]==row[0])
 oldi=max(float(old[10]),float(old[18]));this=max(row[10],row[18])
 print(key(task),round(row[6],4),round(this,4),row[-3],flush=True)
 return [key(task),row[1],row[2],task[-1],row[6],float(old[6]),round((row[6]-float(old[6]))*1.e3,6),this,oldi,round(this-oldi,8),row[-3],old[-3],row[8]]
def verify():
 assert {p.stem for p in root.glob('*.cir')}=={key(t)for t in jobs()}
 for t in jobs():assert build(t)==(root/(key(t)+'.cir')).read_text('ascii')
 print('loom/return/stray',len(jobs()),'exact matches')
if __name__=='__main__':
 if '--verify'in sys.argv:verify()
 else:
  root.mkdir(exist_ok=True)
  with ThreadPoolExecutor(max_workers=3)as pool:data=list(pool.map(one,jobs()))
  save('loom/return/variation.csv',[['编号','布局','主负回路','共模pF','峰值V','40p参考V','差mV','诊断地峰A','40p参考A','差A','两路PG高','40p两路PG高','星点残差mJ'],*data])
