"""XP23 protected distribution. All dimensions in mm. PCB viewed from component side."""
from pathlib import Path
from collections import defaultdict,Counter
import json,csv,math,sys,random,subprocess,os
root=Path(__file__).resolve().parents[2]
out=root/'docs/SIM23/power'
out.mkdir(parents=True,exist_ok=True)
pads=[];parts={};ends=defaultdict(list)
def add(ref,val,xy,nets,bbox,pad=1.65,hole=1):
 assert len(nets)==len(xy)
 parts[ref]=dict(val=val,box=bbox)
 for i,(net,(x,y)) in enumerate(zip(nets,xy),1):
  n=net or 'NC_'+ref+'_'+str(i)
  p=dict(ref=ref,pin=i,x=round(x,4),y=round(y,4),dia=pad,hole=hole,net=n)
  ends[n].append(p);pads.append(p)
def save(name,data):
 with (out/(name+'.csv')).open('w',encoding='utf-8-sig',newline='')as f:csv.writer(f).writerows(data)
for i,(x,y) in enumerate([(5,5),(89,5),(5,41),(89,41)],1):
 add('H'+str(i),'M3 NPTH',[(x,y)],[None],[x-3,y-3,x+3,y+3],3.4,3.4)
VIN='K1_OUT';G='PGND'
def jack(i,x,y,net):
 add('J'+str(i),'P5.08 vertical',[(x,y),(x,y+5.08)],[net,G],[x-4.2,y-2.5,x+4.2,y+7.58],3.4,1.5)
jack(1,13,7.5,VIN)
add('D1','TP1.5KE16A K1 A2',[(22,7.5),(22,22.5)],[VIN,G],[19,6,25,24],3,1.4)
add('C1','100u 35V P5',[(39.5,19),(39.5,24)],[VIN,G],[35.4,17.4,43.6,25.6],2.6,1)
tracks=[[VIN,0,13,7.5,77,7.5,5],[G,1,13,12.58,13,40,5],[G,1,13,40,77,40,5],
 [G,1,22,22.5,22,40,3],[VIN,0,39.5,7.5,39.5,19,1.5],[G,1,39.5,24,39.5,40,1.5]]
loss=[['负载组','电流A','正负铜路上界mm','压降mV','铜损W','筛查']]
for i,(x,n,A)in enumerate(zip([32,47,62,77],['D1_TRACK','D2_ARM','D34_TOOL','AUX_BRAKE'],[5,5,3,3]),1):
 add('F'+str(i),str(A)+'A DC axial P20 TBD',[(x,7.5),(x,27.5)],[VIN,n],[x-3,5.5,x+3,29.5],3.2,1.4)
 jack(i+1,x,34.92,n)
 tracks.append([n,0,x,27.5,x,34.92,3])
 for current in [A*.5,A,A*2]:
  run=2*(x-13)+27.42
  dv=.021*((run/5*(current+16-A)+7.42/3*current)/.07)
  loss.append([n,current,round(run+7.42,3),round(dv,1),round(dv*current/1000,3),'待核熔断' if current>A else '铜路估值'])
save('loss',loss)
if __name__=='__main__':
 (out/'board.json').write_text(json.dumps(dict(parts=parts,pads=pads,tracks=tracks,vias=[])))
 save('components',[['Ref','Value','x1','y1','x2','y2']]+[[k,v['val'],*v['box']]for k,v in parts.items()])
 save('pins',[list(pads[0])]+[list(p.values())for p in pads])
# First-order screen only. No time-current curves, switch SOA or hardware fault coverage.
if __name__=='__main__':
 rows=[['工况','母线V','模型','计算值','单位','参考限值','筛查']]
 for v in (9.6,11.1,12.6):
  for qty in [1,2]:
   i=16.5*qty/(.82*v)
   rows.append([str(qty)+'侧制动释放',v,'升压输入',round(i,3),'A',3,'分时释放'if i>=3 else '待测浪涌'])
  for joule in [.005,.02,.1,.5]:
   peak=math.sqrt(v*v+2*joule/.0001)
   rows.append(['回灌'+str(joule)+'J',v,'仅100µF',round(peak,2),'V',24,'需泄放' if peak>=24 else '待测瞬态'])
  for loop in [.04,.1,.25]:
   rows.append(['支路短接',v,'回路'+str(loop)+'Ω',round(v/loop,2),'A','器件待定','核分断能力'])
 for stray in [0,30,100]:
  peak=22.5+stray*1e-9*60/(1e-6)
  rows.append(['寄生'+str(stray)+'nH',12.6,'峰值叠加60A/µs',round(peak,2),'V',24,'越界' if peak>=24 else '仅静态包络'])
 save('faults',rows)
