from pathlib import Path
import json,csv
root=Path(__file__).resolve().parents[2];d=root/'docs/SIM27'
def rows(p):return list(csv.reader(open(p,encoding='utf-8-sig')))[1:]
def save(k,h,r):
 with (d/(k+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(h.split(','));w.writerows(r)
def build():
 prior=json.loads((root/'web/sim24/balanceP3.mjs').read_text('utf8').split('export default ')[1].strip().strip(';'))
 inv=rows(d.parent/'SIM24/BR/damper/tube-inventory.csv')
 parts=rows(d/'parts.csv')
 def group(k):
  if k.startswith(('H05','H06','H08')):return '头部'
  if k.startswith('C'):return '外壳'
  if k.startswith('P05'):return '电气仓'
  return '骨架'
 old=[(group(r[1]),*map(float,r[2:6])) for r in inv if r[1] in 'P01 P02 P04 P05 P12 P07 P13 H13 H05 H06 H08 C01 C02 C03 C04 C08'.split()]
 new=[(r[1],*map(float,r[3:7]))for r in parts]
 assert len(old)==21
 delta=sum(r[1]for r in new)-sum(r[1]for r in old)
 base=prior['total'];m=base[0]+delta/1000
 moments=[sum(r[1]*r[i]for r in new)-sum(r[1]*r[i]for r in old)for i in (2,3,4)]
 cg=[(base[i+1]*base[0]+q/1000)/m for i,q in enumerate(moments)]
 data=dict(mass=m,cg=cg,delta=delta/1000,sy=moments[1]/1e6,sz=moments[2]/1e6)
 print(data)
 (root/'web/mass27.mjs').write_text('export default '+json.dumps(data),'utf8')
 changes=[]
 for k in ['骨架','电气仓','外壳','头部','防脱']:
  a=sum(r[1]for r in old if r[0]==k)
  if k=='头部':a=205.11777171479818-61
  if k=='外壳':a+=100.241616-114.345
  if k=='防脱':a=3
  b=sum(r[1]for r in new if r[0]==k)
  changes.append([k,round(a,4),round(b,4),round(b-a,4)])
 old5=base[0]+(205.11777171479818-195.188479581-11.103384)/1000
 assert abs(sum(r[3]for r in changes)-(m-old5)*1000)<.001
 changes.append(['未改动',round(m*1000-sum(r[1]for r in new),4)]*1)
 changes[-1]+=[changes[-1][1],0]
 changes.append(['总计',round(old5*1000,4),round(m*1000,4),round((m-old5)*1000,4)])
 save('balance','范围,P5克,P6克,变化克',changes)
if __name__=='__main__':build()
