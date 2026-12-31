"""D23 sensitivity models. Units SI unless the column states otherwise."""
from balance import *
from itertools import product
def rows(name):
 with (out/(name+'.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
b=read('balance.json')
m,x,y,z=b['arm']; y=(382-y)/1000;z/=1000
gear=64/18;static=1.32*gear*.89
def brake():
 records=[['载荷g','角度°','助力倍率','延迟ms','初速°/s','动态折算','伸出mm','负载矩Nm','静态倍数','停稳ms','指端mm','耗能J','单指N','筛查']]
 for grams,deg,spring,ms,speed,fac,stroke in product([0,150,250],[0,15,30,45,65],[0,.45,.5,.55,.9,1,1.1],[20,25,35,50],[0,5,15],[.65,.85,1],[0,218]):
  a=math.radians(deg);s=math.sin(a);c=math.cos(a);g=grams/1000
  y1=y+b['wrist']/m*stroke/1000;h=.135+stroke/1000;r=math.hypot(.35,h)
  inertia=m*(z*z+y1*y1)+g*r*r+1.29e-6*gear**2
  moment=abs(9.81*(m*(z*c+y1*s)+g*(.35*c+h*s))-spring*(2.75-.55*a))
  v=math.radians(speed);t=ms/1000;tau=static*fac
  row=[grams,deg,spring,ms,speed,fac,stroke,round(moment,4),round(static/max(.0001,moment),3)]
  if tau<=moment:records.append(row+['','','','','动态矩不足']);continue
  # Torque builds after delay AND 50 um pitch-line backlash is taken up.
  accel=moment/inertia
  w=v+t*accel;backlash=.05/25.6
  peak=math.sqrt(w*w+2*accel*backlash)
  lag=2*backlash/(peak+w) if peak+w>0 else 0
  stop=inertia*peak/(tau-moment)
  d=1000*r*(v*t+accel*t*t/2+backlash+peak*stop/2)
  force=g*(9.81+r*(tau-moment)/inertia)/(.45*2)
  records.append(row+[round(1000*(t+lag+stop),2),round(d,3),round(tau*peak*stop/2/.89,6),round(force,3),
    '超10mm'if d>10 else '夹力不足' if force>5 else '预算内'])
 save('brake.csv',records)
 r=[q for q in records[1:] if q[0]==150 and q[4]==5 and q[5]==.85 and not q[6]]
 for fault in [0,1,2]:
  for ms in [20,25,35,50]:
   a=[q for q in r if (0 if q[2]==0 else 1 if q[2]<.9 else 2)==fault and q[3]==ms]
   print(fault,ms,max(q[10]or 0 for q in a),max(q[12]or 0 for q in a),sum(q[-1]=='预算内'for q in a),len(a))
 w=[['载荷g','延迟ms','齿距mm','缓冲mm','总行程mm','平均力N','筛查']]
 for load,ms,pitch in product([0,150,250],[12,20,25,35,50],[2,4]):
  t=ms/1000;v=.01676;h=v*t+4.905*t*t+pitch/1000
  force=(b['wrist']+load/1000)*(9.81+(2*9.81*h+v*v)/.004)
  w.append([load,ms,pitch,2,round(h*1000+2,2),round(force,2),'预算内'if h+.002<=.010 and 2*force<=100 else '超预算'])
 save('wrist.csv',w)
 return max(q[11] for q in r if q[3]==25 and q[2]>=.9)
def endurance(energy):
 raw=[['工况','单号','中心行程m','转向rad','单侧履带上界m','升降mm','夹距变化mm','肩角变化°']]
 for k in ['final0','final2']:
  runs=rows('run'+k);assert len(runs)==8 and all('配送完成'in q[10]for q in runs)
  samples=rows('telemetry'+k)
  for order in runs:
   v=[sum(float(t[j])for t in samples if t[1]==order[0])for j in range(2,8)]
   assert abs(v[0]-float(order[3]))<.001
   raw.append([k,order[0],*[round(a,5) for a in [v[1],v[2],v[1]+.19*v[2],v[4],v[5],v[3]]]])
 save('spectrum.csv',raw)
 travel,slide,gap=[sum(q[j]for q in raw[1:])/16 for j in (4,5,6)]
 # Nominal design horizon is 100k orders. Other horizons are sensitivity runs.
 flex=[['部位','订单','线径mm','单丝mm','R/D','半径mm','弯曲应变%','弯折次','假设寿命次','损伤D','自由段mm','筛查']]
 fat=[['构件','订单','应力倍率','参考幅MPa','最高等效幅MPa','循环次','损伤D','筛查']]
 history=[['构件','订单','工况','载荷因子','循环次','幅MPa','寿命次','损伤D']]
 wear=[['摩擦副','订单','磨耗倍率','累计滑移m','磨耗系数k','载荷N','硬度MPa','面积mm²','累计mm或J','限值','消耗%','筛查']]
 fe=rows('sections')
 for N in [10000,50000,100000,200000]:
  for item,D,d,cycles,stroke in [('肩部回环',3,.06,2,65*math.pi/180*28),('腕部拖弯',3,.05,4,218),('头部回环',2,.05,6,190*math.pi/180*16)]:
   for rd in [4,6,8,10,12,15]:
    radius=rd*D;strain=d/(2*radius);nref=1e6*(.001/strain)**3;damage=N*cycles/nref
    flex.append([item,N,D,d,rd,radius,round(100*strain,5),N*cycles,round(nref),round(damage,6),math.ceil(stroke/2+math.pi*radius+2*25),'预算内'if damage<.5 else '复核'])
  # Pulsating stress proxies, not a measured rainflow history. Do not sum simultaneous load envelopes.
  cases=[('空载',travel/(2*math.pi*.03),.2),('单臂取物',2,.5),('侧向转弯',6,.35),('双臂制动',2,.5),('垂向1.5g',2,.5),('左前轮悬空',.1,.5)]
  for comp in ['T06','P03','P01','P04','S04','A01','W01','P08纵']:
   ref,slope=(140,5)if comp in ['T06','S04']else (55,4)
   for mult in [1,1.5,2]:
    damage=count=peak=0
    for case,freq,amp in cases:
     stress=max(float(r[4])for r in fe if r[0]==case and r[1]==comp)
     a=stress*amp*1.6*mult
     life=1e6*(ref/max(a,.001))**slope;n=math.ceil(N*freq)
     damage+=n/life;count+=n;peak=max(peak,a)
     history.append([comp,N,case,mult,n,round(a,4),'%.5g'%life,'%.5g'%(n/life)])
    fat.append([comp,N,mult,ref,round(peak,3),count,round(damage,8),'预算内'if damage<.5 else '复核'])
  for f in [1,3,10]:
   # Archard depth(mm) = k F(N) L(mm) / H(N/mm2) / A(mm2).
   for label,k,F,L,H,A,lim in [('履带花纹',.00015,65,travel*.08,7,60*1100*.45,2),
      ('腕导向',.00002,13,slide/1000,50,200,.2),('夹爪丝母',.000005,10,gap/1000/2*math.pi*5/2,45,55,.15)]:
    depth=k*f*F*L*1000*N/H/A
    wear.append([label,N,f,round(L*N,2),k*f,F,H,A,round(depth,6),lim,round(100*depth/lim,3),'预算内'if depth<lim else '复核'])
   work=energy*math.ceil(.001*f*N)
   wear.append(['制动摩擦功',N,f,'—','—','—','—','—',round(work,5),17000,round(work/170,5),'预算内' if work<17000 and energy<87 else '复核'])
 for key,table in zip(['flex','fatigue','miner','wear'],[flex,fat,history,wear]):save(key+'.csv',table)
 maint=[['部位','磨耗倍率','十万单估算mm','限值mm','假设到限单数','半限首检单数','十万单允许k上界','十万单最少更换次']]
 for r in wear[1:]:
  if r[1]!=100000 or r[0]=='制动摩擦功':continue
  ratio=r[8]/r[9]
  maint.append([r[0],r[2],r[8],r[9],int(100000/ratio),int(50000/ratio),'%.4g'%(r[4]/ratio),max(0,math.ceil(ratio)-1)])
 save('maintenance.csv',maint)
 print('Mean usage',travel,slide,gap)
if __name__=='__main__':
 import sys
 energy=brake()
 if '--brake' not in sys.argv:endurance(energy)
