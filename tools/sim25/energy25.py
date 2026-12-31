"""Off-line counterfactual using P3 duty bins, not new completed deliveries."""
import sys, csv, math
from pathlib import Path
from itertools import product
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'sim24'))
import energyD,energy
energyD.P='BR/damper/p3-'
logs=energyD.readlog()
assert len(set(z[:2] for z in logs))==96
data=Path('docs/SIM25')
def write(name,h,rows):
 with (data/(name+'.csv')).open('w',newline='',encoding='utf-8-sig') as f:
  w=csv.writer(f);w.writerow(h.split(','));w.writerows(rows)
def voltage(v,r,w):
 d=v*v-4*r*w
 return (v+math.sqrt(d))/2 if d>0 else 0
def discharge(power,cap,res,threshold):
 total=57.72*cap;used=elapsed=0;done=0;last=None;lowest=13
 for task,t,w,burst in power:
  if last!=task:
   if last:done+=1
   last=task
  voc=12.6-3*used/total
  low=voltage(voc,res,burst)
  if low<threshold:return done,elapsed/60,used,low,'电压联锁'
  v=voltage(voc,res,w);wh=(w+res*(w/v)**2)*t/3600
  if used+wh>total*.8:return done,elapsed/60,used,lowest,'保留20%'
  used+=wh;elapsed+=t;lowest=min(lowest,low)
 raise AssertionError('insufficient trace')
def calc():
 battery=[];thermal=[];f=lambda x:round(x,5) if isinstance(x,float) else x
 for mode,name in enumerate(['低阻','中阻','高阻']):
  original=energy.replay(logs,mode,mass_kg=12.5)
  for rpm,stall,extra in [(122,38,0),(122,38,3),(83,45,1.5),(83,45,3),(83,45,5)]:
   power=[];overI=overV=0;peakI=0
   R=12/7;K=(12-.35*R)*30/(rpm*math.pi);kt=stall*.0980665/6.65;radius=.370/(2*math.pi)
   for rec,ref in zip(logs,original):
    key,no,t,m,a,w,h,hold,l,r,de,coil,regen,peak,*_=rec
    crr,scrub,eff=[(.036,.20,.93),(.055,.32,.9),(.087,.55,.82)][mode]
    d=l+r;speed=d*.5/t
    frac=min(1,speed/.035) if speed>=.002 else 0
    torque=(12.5*9.81*(crr*m+scrub*.28/4*a)+de)*radius/max(d,.015*t)
    amps=.35+torque/kt
    overI+=int(frac>0 and (amps>1.95 or torque>.88))
    overV+=int(frac>0 and (amps*R+K*peak/radius)>10.5-.6)
    peakI=max(peakI,amps*frac)
    track=(2*amps**2*R*t*frac+amps*K*d/radius)/eff
    watts=((ref[4]-ref[5])*3600+track)/t+extra
    power.append(((key,no),t,watts,max(watts,watts-ref[7]*3600/t+ref[17])))
   mean=sum(t*w for _,t,w,_ in power)/sum(t for _,t,_,_ in power)
   for cap,res in product([1,.8,.65],[.065,.11,.18]):
    cutoff=10.5 if extra else 10.2
    row=[name,rpm,extra,cap,res,cutoff,mean,peakI,overI,overV,*discharge(power,cap,res,cutoff)]
    battery.append(list(map(f,row)))
   if mode==1 and rpm==83:
    for amb,rt in product([25,35,45],[4,8,12]):
     # Added package thermal load plus 1 W original camera allowance.
     temp=amb;trip=None;now=0
     for _,dt,_,_ in power:
      now+=dt;eq=amb+(extra+1)*rt
      temp=eq+(temp-eq)*math.exp(-dt/(rt*25))
      if temp>=70 and trip is None:trip=f(now)
     thermal.append([extra,amb,rt,25,f(temp),trip or '',int(trip is None)])
 write('energy','路阻,转速,新增W,容量比,回路欧,保护V,平均W,相电流估计A,力矩或电流越界秒段,低压转速风险秒段,能量覆盖整单,分钟,用量Wh,最低或触发V,停止条件',battery)
 write('heat','新增W,室温,热阻,热容,末温,触发秒,低于70',thermal)
 print(*[a for a in battery if a[0]=='中阻' and a[3:5]==[1,.11]],sep='\n')
if __name__=='__main__':calc()
