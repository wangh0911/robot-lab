"""Replay accepted duty. Thermal network units J/K and K/W are sensitivity assumptions.
Ground energy reduction is an upper bound for this inertial component only. No charge credit.
"""
from life import table,save,modes,read,values,f
import math,sys
from itertools import product,cycle
import numpy as np
from collections import defaultdict

def readlog(pre=False):
 records=[]
 for name,n,tag in modes:
  try:r=table('telemetry'+name)
  except FileNotFoundError:
   if pre:continue
   raise
  if not pre:assert int(r[-1]['order'])==n
  for a in r:
   assert 'leftM'in a, name
   records.append((name,int(a['order']),*values(a,'dt','m','rad','wristMm','gapMm','holdingSec','leftM','rightM','kineticLostJ','releaseS','peakW','peakBeltMps')))
 assert records
 return records

def replay(records,mode,*,mass_kg=None):
 # DC motor equivalent at two track outputs, motor copper + back-EMF input / driver efficiency.
 # Pivot drag is an assumed, travel-weighted friction moment. During stop do not charge stall current.
 mass=read('balance.json')['total'][0]+.15 if mass_kg is None else mass_kg;g=9.81
 R=12/7;K=(12-.35*R)/(122*math.pi/30);R0=74*.005/(2*math.pi)
 crr,scrub,loss,controller,servo,release,throttle=[(.036,.20,.93,7.8,1.2,1.4,.9),(.055,.32,.9,9.8,1.8,2.3,1.2),(.087,.55,.82,12.2,3.6,3.4,1.8)][mode]
 # Duty slots are grouped into one-second bins. A rising release command gets
 # a full 60 ms at hot pull-in power. Carry any partial pulse into the next bin.
 logs=[];prev=False;remaining=0.
 release=[1.00,1.225,1.40][mode]
 eff=[.92,.87,.82][mode];reg=.94
 for key,num,dt,m,a,w,h,hold,l,r,de,coil,regen,peak,*directions in records:
  distance=l+r
  speed=distance*.5/dt
  frac=min(1,max(0,speed/.035)) if speed>=.002 else 0
  # Worst equal torque split including travel scrub and measured spin losses.
  work=mass*g*(crr*m+scrub*.28/4*a)+de
  torque=work/max(distance,.015*dt)*R0
  current=.35+torque/(K*.627)
  track=(2*current*current*R*dt*frac+current*K*distance/R0)/loss
  drive_heat=track*(1-loss)
  # Powered wrist plus inactive hold electronics. Coil time comes directly from the latch state machine.
  if directions:
   up,down,starts=directions
   assert abs(w-up-down)<2e-5 and starts in (0.,1.)
   # New trace records each release edge explicitly, including consecutive bins.
   active=min(dt,up/6+down/16.75516082)+min(dt,h/5.333)
   # Bound the added drag on the lowering stroke. Reverse drag uncharacterised.
   drag=min([75,95,115][mode]*.016756,7.4)*down*.001/[.72,.60,.45][mode]
   lift=throttle*active+.3*hold+drag
   remaining+=starts*.060
  else:
   active=min(dt,w/16.755)+min(dt,h/5.333)
   lift=throttle*active+.3*hold
   if coil and not prev:remaining=.060
  onPeak=min(remaining,coil)
  remaining=max(0,remaining-onPeak) if coil else 0.
  prev=coil>0
  heat=release*coil+(19.044-release)*onPeak
  pawl=(heat/reg+.65*coil)/eff
  # Supplement bin average with a conservative peak, assuming concurrent
  # trajectory loads remain present. This is not a battery transient model.
  burst=((19.044/reg+.65)/eff if onPeak>0 else 0.)

  # Controller includes radar, camera, radios, controls, keep-alive, 2 contactors, fan and audio.
  logic=(controller+servo)*dt
  wh=(logic+track+pawl+lift)/3600
  logs.append((key,num,dt,m,wh,track/3600,lift/3600,pawl/3600,logic/3600,de,regen,peak,
                current*frac,torque*frac,drive_heat,coil,onPeak,burst,pawl-heat))
 return logs
def endurance(logs,prefix='',**params):
 bykey=defaultdict(list)
 cols=['情景','序列','订单数','秒','地面m','总Wh','行走Wh','升降夹持Wh','退爪Wh','控制与头部Wh','均功率W','峰秒均W','轨迹动能下降J','峰20ms制动W','峰带速m每秒','估相电流A','估输出力矩Nm','释放秒']
 counts=[cols];bat=[['情景','容量剩余','回路Ω','单次上限Wh','抵达单数','距下一单秒','分钟','米','输出Wh','电池内耗Wh','最低负载V','峰A','停止原因']]
 options=[]
 for i,label in enumerate(['轻载假设','中值假设','阻力偏高']):
  src=replay(logs,i,**params);options.append(src)
  for key in [m[0]for m in modes]+['合计']:
   rr=[a for a in src if key=='合计' or a[0]==key]
   if not rr:continue
   a=np.asarray([r[2:]for r in rr])
   sum0=a.sum(axis=0);max0=a.max(axis=0)
   n=len(set((r[0],r[1])for r in rr))
   counts.append([label,key,n,*np.round(sum0[:7],6),f(sum0[2]*3600/sum0[0],4),f(max(a[:,2]*3600/a[:,0]),5),f(sum0[7],5),*np.round(max0[8:12],6),f(sum0[13],4)])
  for cap,res in product([1,.8,.65],[.065,.11,.18]):
   # Open-circuit voltage linearised over remaining capacity, guard at *loaded* 10.2 V.
   supplied=loss=mins=run=dist=0;low=13;peak=0
   energy=57.72*cap
   capWh=energy*.8
   n=0;stop='保留20%';last=(src[0][0],src[0][1]);within=0
   for j,r in enumerate(cycle(src)):
    if j>200000:raise AssertionError('no discharge')
    key,num,dt,d,Wh=r[:5]
    if last!=(key,num):
     within=0;n+=1;last=(key,num)
    power=Wh*3600/dt
    Voc=12.6-3*(supplied+loss)/energy
    volts=(Voc+math.sqrt(max(0,Voc**2-4*res*power)))*.5
    I=power/volts
    crest=max(power,power-r[7]*3600/dt+r[17])
    Vcrest=.5*(Voc+math.sqrt(max(0,Voc**2-4*res*crest)))
    low=min(low,Vcrest);peak=max(peak,crest/Vcrest)
    if Vcrest<10.2:stop='10.2V执行器联锁';break
    heat=res*I**2*dt/3600
    if supplied+loss+heat+Wh>capWh:break
    within+=dt;run+=dt;dist+=d;supplied+=Wh;loss+=heat
   bat.append([label,cap,res,f(capWh),n,f(within,2),f(run/60,3),f(dist,3),f(supplied,4),f(loss,4),f(low,4),f(peak,4),stop])
 save(prefix+'energy.csv',counts);save(prefix+'range.csv',bat)
 print('Middle energy',next(r for r in counts if r[:2]==['中值假设','合计']))
 print('Middle range',next(r for r in bat if r[:3]==['中值假设',1,.11]))
 return options
def temperatures(options,prefix=''):
 # Lumped internal air/structure (a), shunt+spreader (b), actuator (c).
 # dT_a/dt: electronics losses, convection from b, exhaust to ambient. c is on the arm in ambient.
 cases=[['情景','环境℃','换气热阻K每W','退爪热阻K每W','保持W','惰性制动倍率','脉冲附加Hz','时长h','机内℃','板座℃','退爪℃','首次越界s','筛查']]
 trend=[['情景','秒','机内℃','板座℃','退爪℃','主动热限℃']]
 nominal=float(next(r['A泄放J']for r in table('spice/test')if r['场景']=='normal'))
 profiles=[
  ('室内',1,25,.95,17,2.3,1,0),('夏季',1,35,1.25,19,2.3,1,0),
  ('高阻',2,40,1.35,24,3.4,1,0),('堵风',1,35,3.8,19,2.3,1,0),
  ('配组保持',1,35,.95,14,1.225,1,0),('导风优化',2,40,.68,14,1.4,1,0),('导风优化加制动',2,40,.68,14,1.4,2,8),
  ('降保持',2,40,1.15,14,1.4,1,0),('连续制动',2,40,1.15,14,1.4,2,8),
  ('连续制动堵风',2,40,3.8,14,1.4,2,8),('无节能退爪',1,35,1.25,19,6.25,1,0)]
 for name,load,Tamb,Ra,Rc,coil,ratio,hz in profiles:
  T=[Tamb]*3;maxT=T[:];clock=0;lastOn=0;exceed=None;mark=0
  for r in cycle(options[load]):
   dt=r[2];a,b,c=T
   if clock>=8*3600:break
   incoming=(r[8]*3600*.81+r[14]+r[6]*3600*.15+r[18])/dt
   dump=ratio*r[9]/dt+nominal*hz
   on=r[15];attract=r[16]
   hot=(coil*on+(19.044-coil)*attract)/dt
   flow=(b-a)/1.7
   T=[a+dt*(incoming+flow-(a-Tamb)/Ra)/410,
      b+dt*(dump-flow)/82,
      c+dt*(hot-(c-Tamb)/Rc)/10]
   maxT=[max(t,m)for t,m in zip(T,maxT)]
   clock+=dt
   if clock>=mark:
    trend.append([name,round(clock,2),*map(lambda v:round(v,4),T),70]);mark+=30
   if exceed is None and (T[0]>=55 or max(T[1:])>=70):exceed=clock
  cases.append([name,Tamb,Ra,Rc,coil,ratio,hz,8,*np.round(maxT,3),'' if exceed is None else round(exceed,2),'模型内' if exceed is None else '需锁停'])
 save(prefix+'thermal24.csv',cases);save(prefix+'thermal-trace.csv',trend)
 if prefix:return cases
 airflow=[['环境℃','通过率','装机CFM','空气热阻K每W','换热折损K每W','有效热阻K每W','持续热源W','平衡机内℃','板座℃','条件']]
 # Simple air energy balance. 13.7 CFM is free-air catalog flow, NOT installed airflow.
 for amb,r,diss,hz in product([25,35,40,45],[.08,.12,.18,.22,.25,.30,.35,.45], [.12,.28],[0,8]):
  cfm=13.7*r
  k=1/(1.12*1005*cfm*.000471947)
  watts=14.6+hz*nominal
  T=amb+(k+diss)*watts
  B=T+1.7*nominal*hz
  airflow.append([amb,r,f(cfm,3),f(k,4),diss,f(k+diss,4),f(watts,4),f(T,3),f(B,3),'限用'if T>=55 or B>=70 else '假设内'])
 save('airflow.csv',airflow)
 # Keep duty and coil ripple explicit. 17 s on / 10 s off is a deliberately harsh separate case.
 heat=[['环境℃','热阻K每W','吸合W','保持W','通电s','间隔s','峰温℃','状态']]
 for amb,rth,hold,seconds,pause in product([35,40],[14,19,24],[1.4,2.3,3.4,6.25],[13.1,17],[5,10,18]):
  def rise(temp,p,s):
   end=amb+p*rth
   return end+(temp-end)*math.exp(-s/(rth*10))
  q=amb
  for _ in range(320):
   q=rise(rise(rise(q,0,pause),19.044,.06),hold,seconds-.06)
  heat.append([amb,rth,19.044,hold,seconds,pause,f(q,4),'锁停'if q>=70 else '热筛查内'])
 save('coil.csv',heat)
 # Failure sensitivity with the real behavioral pulse/fault power, not a fuse curve.
 watts=float(next(r['电阻峰W']for r in table('spice/test') if r['场景']=='short'))
 hot=[['环境℃','电阻热容J每K','持续功率W','切断ms','热量J','绝热估温℃','状态']]
 for amb,C,delay in product([35,50,65],[8,16,24],[15,30,100,500,1500,5000,15000,60000]):
  E=watts*delay/1000;temp=amb+E/C
  hot.append([amb,C,watts,delay,f(E,5),f(temp,5),'超温' if temp>=70 else '仍须锁停'])
 save('shunt-short.csv',hot)
 print('Thermal',[(a[0],a[-1]) for a in cases[1:]])
if __name__=='__main__':
 logs=readlog('--preview'in sys.argv)
 temperatures(endurance(logs))
