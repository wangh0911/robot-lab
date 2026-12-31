"""Closed-form conservative local drop during delayed engagement, constant moment over small angle."""
from balance import *
from itertools import product
b=read('balance.json')
m,x,y,z=b['arm']; y=(382-y)/1000; z/=1000
records=[['载荷g','起始角deg','助力比例','延迟ms','轴制动Nm','静态需求Nm','停转ms','指端位移上界mm','耗散J','维持夹持所需单指N','结果']]
# Gravity magnitude worst case including spring overbalance. Residual angular energy dissipated at output brake.
for grams,angle,assist,ms,brake in product([0,150,250],[0,15,30,45,65],[0,.9,1.1],[12,25,50,100],[0,4,6]):
 g=grams/1000;theta=math.radians(angle);c=math.cos(theta);s=math.sin(theta)
 r=.382;inertia=m*(z*z+y*y)+g*(.35**2+.135**2)
 moment=abs(9.81*(m*(z*c+y*s)+g*(.350*c+.135*s))-assist*(2.75-.55*theta))
 speed=math.radians(15);delay=ms/1000;alpha=moment/inertia;omega=speed+alpha*delay
 if brake<=moment:records.append([grams,angle,assist,ms,brake,round(moment,4),'','','','','不能保持']);continue
 stop=inertia*omega/(brake-moment)
 d=r*(speed*delay+.5*alpha*delay**2+.5*omega*stop)
 force=g*(9.81+r*(brake-moment)/inertia)/(2*.45)
 records.append([grams,angle,assist,ms,brake,round(moment,4),round(1000*(stop+delay),2),round(1000*d,3),round(brake*omega*stop/2,4),round(force,3),
 '超10mm' if d>.010 else '夹持不足' if force>5 else '预算内'])
save('brake.csv',records)
for ms in [12,25,50,100]:
 for t in [4,6]:
  a=[r for r in records[1:] if r[0]==150 and r[3]==ms and r[4]==t]
  print(ms,t,max(r[7]for r in a),max(r[9]for r in a),sum(r[-1]=='预算内'for r in a))
w=[['载荷g','延迟ms','齿距mm','吸能行程mm','跌落mm','平均止挡力N','结果']]
for grams,ms,pitch in product([0,150,250],[12,25,50,100],[2,4]):
 mass=b['wrist']+grams/1000;dt=ms/1000
 travel=.01676*dt+4.905*dt**2+pitch/1000
 force=mass*(9.81+(2*9.81*travel+.01676**2)/.004)
 w.append([grams,ms,pitch,2,round(travel*1000+2,3),round(force,2),'预算内'if travel+.002<=.010 and 2*force<=100 else '超预算'])
save('wrist.csv',w)
# Thermal fault injection. Two rpm/flow signals are a prototype interface requirement.
a=[['场景','时间s','有效CFM','输入热W','热点C','模式']]
res={int(r[3]):(float(r[9])-40)/26 for r in list(csv.reader((out/'thermal.csv').open(encoding='utf-8-sig')))[1:] if r[0]=='24'and r[1]=='40' and r[-1]=='2'}
for name,flow,mon in [('全速',12,1),('半堵',6,1),('全停',0,1),('风量误报',0,0),('无保护对照',0,-1)]:
 temp=40;lock=False
 for t in range(3600):
  f=12 if t<900 else flow
  seen=f if mon==1 else 12
  lock=lock or (mon>=0 and (seen==0 or temp>=78))
  cap=min(26,32/res[seen])
  watts=2 if lock else min(14,cap)if temp>=75 and mon>=0 else cap
  temp+=(40+watts*res[f]-temp)*(1-math.exp(-1/(res[f]*90)))
  if t%10==0 or t==3599:a.append([name,t,f,round(watts,2),round(temp,2),'锁停'if lock else '降额'if watts<26 else '运行'])
save('faults.csv',a)
