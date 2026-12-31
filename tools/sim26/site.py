"""Regenerate local review tables, never read user settings or connect to hardware."""
from pathlib import Path
import json,csv,base64,itertools
root=Path(__file__).resolve().parents[2]
d=root/'docs/SIM26'
def load(k):
 with (d/(k+'.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))
def save(k,h,rows):
 with (d/(k+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:
  w=csv.writer(f);w.writerow(h.split(','));w.writerows(rows)
rows=[]
for a,b,c,e in itertools.product([2,4,6],[0,1,2,3,4],[0,1,2,3,4],[0,1,2,4]):
 g=2*a-b-c-e
 rows.append([a/10,b/20,c/20,e/20,g/20,'保留余隙' if g>=2 else '不足' if g>=0 else '挤压'])
save('tolerance','试片间隙mm,A边增厚mm,B边增厚mm,错位投影mm,净隙mm,判据',rows)
gross=sum(float(r[-1]) for r in load('print')[1:])*1.15
save('cost','假设元每kg,含试片和损耗g,耗材元,辅料电费预留元,按耗合计元,旧件未抵扣整机元',[[p,round(gross,3),round(p*gross/1000,2),6,round(6+p*gross/1000,2),round(9441.24+6+p*gross/1000,2)] for p in (60,90,120,160)])
def val(x):return '' if x is None else round(x,3)
runs=[]
for mode,n in [('normal',8),('stress',4),('blind',2)]:
 def read(path):return json.loads((path/(mode+'.json')).read_text('utf8'))
 old=read(d.parent/'SIM25')
 now=read(d)
 assert len(now)==len(old)==n
 for a,b in zip(old,now):
  assert a['order']==b['order'] and a['i']==b['i']
  checks=b['cupChecks']
  if b['success'] and '杯' in b['order']:assert checks and checks[-1]['fit']
  runs.append([dict(normal='日常',stress='强噪声',blind='深度全失')[mode],b['i']+25,b['order'],int(a['success']),int(b['success']),val(a['error']),val(b['error']),b['contacts'],len(checks),b['t'],val(b['dist']),b['frames'],b['state']])
save('delivery','场景,种子,授权指令,P4完成,P5完成,P4偏差mm,P5偏差mm,接触,杯口复核次数,时间s,路程m,帧数,终态',runs)
data={f.stem:load(f.stem) for f in sorted(d.glob('*.csv'))}
stl={k[0]:base64.b64encode((d/(k[0]+'.stl')).read_bytes()).decode() for k in data['print'][1:]}
for k,v in [('table',data),('download',stl)]:
 (root/f'web/{k}26.mjs').write_text('export default '+json.dumps(v,ensure_ascii=False,separators=(',',':')),'utf8')
