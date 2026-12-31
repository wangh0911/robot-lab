import json,csv
from pathlib import Path
root=Path('docs/SIM25')
d={f.stem:list(csv.reader(f.open(encoding='utf-8-sig')))for f in sorted(root.glob('*.csv'))}
for k in ['normal','stress','blind','blind-before']:d[k]=json.loads((root/(k+'.json')).read_text('utf8'))
Path('web/table25.mjs').write_text('export default '+json.dumps(d,ensure_ascii=False,separators=(',',':')),'utf8')
