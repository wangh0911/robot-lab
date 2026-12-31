"""Bundle CSV evidence for local access without a cloud connection."""
from pathlib import Path
import csv,json,io
root=Path(__file__).resolve().parents[2]
base=root/'docs/SIM30'
with (base/'delivery.csv').open('w',encoding='utf-8-sig',newline='')as f:
 keys='mode layout retried i order arm success validated released raised t contacts error peak slip best boost state blocked'.split()
 w=csv.DictWriter(f,keys,extrasaction='ignore')
 w.writeheader()
 for name in ['normal','stress','layout','layout-first','blind','fault','stiff-control']:
  for row in json.loads((base/(name+'.json')).read_text('utf8')):
   row['mode']=name
   w.writerow(row)
tables={p.stem:p.read_text('utf-8-sig') for p in sorted(base.glob('*.csv'))}
(root/'web/table30.mjs').write_text('export default '+json.dumps(tables,ensure_ascii=False)+'\n','utf8')
