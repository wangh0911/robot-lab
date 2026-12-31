"""Package the CAD intersections and observed software missions as local browser data."""
from pathlib import Path
import csv,json
root=Path(__file__).resolve().parents[1]
folder=root/'docs/SIM18'
def table(file):
 with (folder/(file+'.csv')).open(encoding='utf-8-sig',newline='') as f:return list(csv.reader(f))[1:]
out={}
for key in ['B','L']:
 pairs=table(key+'交叠')
 hits=[[int(i),int(j),float(v),s=='跨组'] for i,g,j,h,v,x,y,z,s in pairs]
 hits.sort(key=lambda r:(r[-1],r[2]),reverse=True)
 out[key]={'pairs':hits,'nav':table(key+'导航'),'jobs':table(key+'配送汇总')}
(root/'web/data18.mjs').write_text('// Recorded offline inspections. Rebuild with tools/report18.py.\nexport default '+json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
