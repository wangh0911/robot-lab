"""Hardware budget values are working estimates, never SIM19 virtual box volumes."""
from pathlib import Path
import csv,json,math
root=Path(__file__).resolve().parents[2]
out=root/'docs/SIM24';site=root/'web/sim24'
def read(name):return json.loads((out/name).read_text('utf8'))
def save(name,rows):
 with (out/name).open('w',encoding='utf-8-sig',newline='')as f:csv.writer(f).writerows(rows)
def js(name,v):(site/(name+'.mjs')).write_text('export default '+json.dumps(v,separators=(',',':'),ensure_ascii=False),'utf8')
if __name__=='__main__':
 a=read('spec.json')
 grams=dict(W42=6,W35=16,W36=2,S05=21,S13=14,S14=4,S18=0.85,S20=5,S23=3,E07=105,E08=29,E10=95,B02=160,B03=4,B05=10,B06=35,B07=12,E01=650,E02=192,E03=192,E04=85,E06=60,E05=15,T07=205,T08=191,T11=0,T12=22,T13=22,S03=10,S06=65,S08=205,S11=0,S12=6,
 W05=45,G07=53,G10=20,C05=40,C06=9,C07=12,H05=270,H06=67,H07=7,H08=18,H11=47)
 data=[]
 rho={'浇注弹性体':1.13,'POM':1.42,'ABS':1.05,'PA-CF':1.23,'钢':7.85,'铝合金':2.7,'耐磨带':1.42,'自润滑料':1.42,'弹性体':1.1,'聚合物':1.15,'紧固件光杆包络':7.85}
 for e in a['instances']:
  k=e['id'];p=a['parts'][k]
  m=grams[k]/1000 if k in grams else rho[p['material']]*1e-6*p['vol']
  mat=e['mat']
  pos=[sum(mat[4*i+j]*v for j,v in enumerate([*p['cg'],1]))for i in range(3)]
  data.append([e['tag'],p['name'],m,*pos,e['side'],e['joint'],'净体积' if p['make'] else '覆层净体积估计' if k=='T14' else ('已计入电机' if k in ['T11','S11'] else '资料或预算')])
 data.append(['X01','线束紧固件及安装预留',.55,0,222,0,0,'fixed','预算'])
 for side in (-1,1):data.append(['X02-'+str(side),'活动线及绳端件预留',.022,side*218,312,268,side,'arm','预算'])
 save('weights.csv',[['实例','名称','kg','X_mm','Y_mm','Z_mm','侧','运动组','依据'],*data])
 def group(rows):
  kg=sum(r[2]for r in rows)
  return [kg,*[sum(r[2]*r[j]for r in rows)/kg for j in range(3,6)]]
 fixed=group([r for r in data if r[6]==0])
 arm=group([r for r in data if r[6]==1])
 assert abs(arm[0]-group([r for r in data if r[6]==-1])[0])<1e-7
 def frac(j):return int(j[-1])/3 if j.startswith('stage')else int(j.startswith('finger')or j=='hand')
 wrist=sum(r[2]*frac(r[7])for r in data if r[6]==1)
 props=dict(total=group(data),arm=arm,fixed=fixed,wrist=wrist,made=group([r for r in data if r[-1]=='净体积'])[0])
 print(props,flush=True)
 (out/'balance.json').write_text(json.dumps(props))
 js('balance',props)
 js('cad',json.loads((site/'assembly.json').read_text('utf8')))
