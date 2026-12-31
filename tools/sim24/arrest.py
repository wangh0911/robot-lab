"""XL650 D24.3, no shoulder assist. SI, downward is positive.
The pass/fail upper bound deliberately credits neither worm self-lock nor the second brake.
The time-domain comparison uses both, with explicitly bounded latency and finite rise.
"""
from balance import read,save,out
from itertools import product
from math import pi,cos,sin,radians,degrees,atan,tan,hypot,sqrt,ceil
G=9.81
B=read('balance.json')
M,_,Y,Z=B['arm']
Y=.382-Y/1000
Z/=1000
RATIO=60
GEAR=90
REB=1.30*64/18*.89
# Min installed squeeze including wear, aged friction coefficient, mean contact radius.
MIN_DRAG=2*32*.23*.00875*.92
MAX_DRAG=2*38*.36*.0093
LOSS=MIN_DRAG*RATIO
MAX_J=8e-6*(RATIO*GEAR)**2+2.
LASH=.070
FLEX=.0014
V=1.
RAISE=2*pi*.004*40/60
def load(g,mm,f=1.05):
 h=Y+mm/1000*B['wrist']/M;drop=.149+mm/1000
 r=hypot(.384,drop)
 return f*M*Z+g*.384/1000,f*M*h+g*drop/1000,r,f*M*(h*h+Z*Z)+g*.001*r*r
def bound(g,mm,degps=V,lash=LASH,drag=MIN_DRAG,inertia=MAX_J,f=1.05,extra=.001):
 # Max of the gravity projection over all angles is bounded by the vector norm.
 a,b,r,_=load(g,mm,f)
 moment=G*hypot(a,b)
 v=radians(degps)
 # No credit for helpful friction in the worm itself. Entire mesh lash, compliance,
 # 6 ms at the speed limit before actual de-energization, and residual work.
 gap=lash/24+FLEX+v*.006
 energy=.5*inertia*v*v+moment*gap+extra
 net=RATIO*drag-moment
 stop=energy/net if net>0 else float('inf')
 return moment,energy,1000*r*(gap+stop),net
def wrist(g,delay=12,pitch=2*pi*8.2/48,slack=.22,cushion=2.25,mu=.45):
 # Line-driven common catch. Moving mass upper envelope from the staged wrist.
 t=delay*.001
 free=RAISE*t+.5*G*t*t+.001*(slack+pitch)
 speed2=RAISE**2+2*G*free
 peak=G+1.45*speed2/(.002*cushion)
 # Endpoint allows full travelling-stage mass plus load.
 mass=1.1*(B['wrist']+.100)+g/1000
 line=mass*peak
 finger=g*.001*peak/(2*mu)
 return free*1000+cushion,line,finger
def simulate(g,angle,mm,v,lash,drag,delay,coef,rotor,dt=.0002):
 # Hybrid contact-free phase, inelastic pickup using an energy-conserving
 # upper velocity, then coupled deceleration. Extra loss on pickup is ignored.
 a,b,r,arm=load(g,mm)
 alpha=radians(angle)
 speed=radians(v)
 t=0;fall=0;impulse=0;trace=[];work=0;dragwork=0
 gap=lash/24+FLEX
 reflected=rotor*1e-6*(GEAR*RATIO)**2+2.
 coupled=gap<=0
 while t<=2.5 and fall<.5:
  phase='受载' if coupled else '消隙'
  if round(t/dt)%max(1,round(.001/dt))==0:trace.append([round(1000*t,4),round(r*fall*1000,4),round(degrees(speed),4),phase])
  moment=G*(a*cos(alpha-fall)+b*sin(alpha-fall))
  assist=RATIO*drag if coupled else 0.
  tau=REB*coef*min(1.,max(0.,(1000*t-delay)/8))
  acc=(moment-assist-tau)/(reflected if coupled else arm)
  h=min(dt,speed/-acc)if acc<0 else dt
  ds=speed*h+.5*acc*h*h
  if not coupled and fall+ds>=gap:
   h=2*(gap-fall)/(speed+sqrt(max(0,speed*speed+2*acc*(gap-fall))))
   ds=gap-fall
  speed=max(0.,speed+h*acc)
  fall+=ds;work+=ds*tau;dragwork+=ds*assist;t+=h
  if not coupled and fall+1e-12>=gap:
   coupled=True
   speed=sqrt((arm*speed*speed+(reflected-arm)*radians(v)**2+.002)/reflected)
   impulse=speed
  if speed<1e-9 and acc<=0:
   trace.append([round(t*1000,4),round(r*fall*1000,4),0,'静止'])
   return (1000*r*fall,t*1000,work/.89,dragwork,True),trace
 return (1000*r*fall,1000*t,work/.89,dragwork,False),trace
def finite(x):return round(x,5) if x<1e6 else ''
def run():
 # Reproduce D23 with the original constants, independent of D24 mass.
 import csv
 p=out.parent/'SIM23'/'brake.csv'
 with p.open(encoding='utf-8-sig')as f:orig=[r for r in list(csv.reader(f))[1:]if r[0]=='150'and r[2]=='0'and r[3]=='25'and r[4]=='5'and r[5]=='0.85'and r[6]=='0']
 assert len(orig)==5 and max(float(r[10])for r in orig)==21.329
 d=[['载荷g','伸腕mm','实速度每秒','总侧隙mm','阻力矩Nm','转子惯量gcm2','重力矩界Nm','总能量J','净阻矩Nm','肩部弧长界mm','结论']]
 # 1 g cm² = 1e-7 kg m².
 for g,mm,v,lash,drag,rotor in product([0,75,90,150,250],[0,109,218],[0,.8,1,1.5,3,5],[.04,.07,.08,.12,.20],[0,.05,.09,MIN_DRAG,.185],[20,50,80,120]):
  mo,en,disp,net=bound(g,mm,v,lash,drag,rotor*1e-7*(GEAR*RATIO)**2+2)
  d.append([g,mm,v,lash,round(drag,7),rotor,finite(mo),finite(en),finite(net),finite(disp),'不能证明保持' if net<=0 else '超10mm' if disp>10 else '预算内'])
 save('fall_bound.csv',d)
 s=[['模式','载荷g','伸腕mm','肩实速度每秒','棘爪延迟ms','肩弧长mm','腕止跌mm','合计上界mm','绳峰值N','单指N','结论']]
 for g,delay in product([0,75,90,150,250],[8,12,16,20,25,35]):
  drop,force,grip=wrist(g,delay)
  for state,mm,v in [('收腕转肩',0,1),('伸腕锁肩',218,0),('静止保持',218,0),('同时运动故障',218,1)]:
   # Shoulder move requires the fully retracted, taut safety catch.
   ds=bound(g,mm,v)[2]
   active=state in ['伸腕锁肩','同时运动故障']
   w=drop if active else .45
   ok=ds+w<=10 and (not active or (2*force<100 and grip<=5))
   s.append([state,g,mm,v,delay,finite(ds),finite(w),finite(ds+w),finite(force)if active else '',finite(grip)if active else '', '互锁禁止'if state=='同时运动故障'else '预算内'if ok else '超界'])
 save('coupled.csv',s)
 t=[['情景','载荷g','角度','腕行程mm','实速度每秒','间隙mm','阻力矩Nm','独立闸延迟ms','动态系数','转子惯量gcm2','弧长mm','用时ms','独立闸功J','阻尼功J','结论']]
 h=[['情景','ms','弧长mm','角速度每秒','阶段']]
 errors=[]
 for label,v,drag,coef,delay,L,rotor in [
 ('双路正常',.8,.185,.85,25,.04,5),('衰减边界',1,MIN_DRAG,.65,50,.07,8),('独立闸未接合',1,MIN_DRAG,0,50,.08,8),
 ('常压片失效',1,0,.65,50,.08,8),('两路失效',1,0,0,50,.08,8),('超速对照',5,MIN_DRAG,.65,50,.08,8)]:
  for g,mm,angle in product([0,90,150,250],[0,218],[0,15,30,45,65]):
   p=[g,angle,mm,v,L,drag,delay,coef,rotor]
   (fall,time,work,heat,stopped),curve=simulate(*p)
   if drag>=MIN_DRAG and v<=1:
    assert fall<=bound(g,mm,v,L,drag)[2]+1e-3
   t.append([label,g,angle,mm,v,L,round(drag,7),delay,coef,rotor*10,*map(finite,[fall,time,work,heat]),'未停稳'if not stopped else '超界'if fall>10 else '预算内'])
   if g==150 and mm==218 and angle==45:
    h.extend([[label,*q]for q in curve])
    if stopped:errors.append(abs(simulate(*p,dt=.0001)[0][0]-fall))
 save('arrest.csv',t);save('arrestTrace.csv',h)
 save('convergence.csv',[['仿真','0.2ms与0.1ms步长最大位移差mm','对照数'],['制动',max(errors),len(errors)]])
 print('facing min/max',MIN_DRAG,MAX_DRAG,'convergence',max(errors))
 for q in s:
  if q[1]==150 and q[4]==12:print(q)
 print('no assist grid',len(d)-1,len(t)-1)
if __name__=='__main__':run()
