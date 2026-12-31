from pathlib import Path
import json,csv,math
root=Path(__file__).resolve().parents[2];d=root/'docs/SIM28'
def rows(k):
 with (d/(k+'.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
def save(k,h,r):
 with (d/(k+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(h.split(','));w.writerows(r)
old=json.loads((root/'web/mass27.mjs').read_text('utf8')[15:])
a=rows('ledger')
change=sum(float(r[4])for r in a)
mass=old['mass']+change/1000
moment=[sum(float(r[4])*float(r[j])for r in a)/1e6 for j in (5,6,7)]
cg=[(x*old['mass']+1000*y)/mass for x,y in zip(old['cg'],moment)]
delta={**old,'mass':mass,'cg':cg,'delta':old['delta']+change/1000,'sy':old['sy']+moment[1],'sz':old['sz']+moment[2]}
if __name__=='__main__':
 b=[]
 for k in dict.fromkeys(r[2]for r in a):
  v=[float(r[4])for r in a if r[2]==k]
  b.append([k,round(-sum(min(g,0)for g in v),3),round(sum(max(g,0)for g in v),3),round(sum(v),3)])
 b.append(['整机',round(old['mass']*1000,3),round(mass*1000,3),round(change,3)])
 save('balance','部位,原件g,新件及预留g,变化g',b)
 print(delta)
 (root/'web/mass28.mjs').write_text('export default '+json.dumps(delta),'utf8')
