"""Software duty spectrum → service and no-service sensitivities. Not a life rating."""
from balance import *
import numpy as np
from math import pi,hypot,ceil,floor,sqrt,radians
from itertools import product
from collections import Counter
import sys
def table(name):return list(csv.DictReader((out/(name+'.csv')).open(encoding='utf-8-sig')))
def values(r,*names):return [float(r[n])for n in names]
def f(x,n=7):return round(float(x),n)
modes=[('beam24_0',24,'跨房礼让'),('beam48_2',48,'反复盒子'),('beam12_1',12,'杯子往返'),('beam12_3',12,'双物礼让')]
def spectrum(preview=False):
 rows=[['序列','类型','序号','物品','秒','米','转向rad','单带上界m','肩角程deg','腕程mm','爪总程mm','持物s','礼让s','图像帧','接触','间隙mm','落点mm','退爪次数']]
 sums=[['序列','类型','要求单','完成单','杯子','盒子','总秒','总路程m','图像帧','礼让次数','接触','最小间隙mm','最大偏差mm','P95偏差mm','均值mm','单带行程上界m']]
 for tag,qty,label in modes:
  if not (out/('run'+tag+'.csv')).exists() and preview:continue
  rr=table('run'+tag)
  tele=table('telemetry'+tag)
  if not preview:assert len(rr)==qty,(tag,len(rr))
  if not rr and preview:continue
  errors=[];travel=0
  for r in rr:
   j=r['单号']
   assert '完成' in r['结果'] and int(r['接触'])==0 and float(r['落点mm'])<20,(tag,r)
   bucket=np.asarray([values(a,'dt','m','rad','armDeg','wristMm','gapMm','holdingSec','yieldSec')for a in tele if a['order']==j])
   t,m,rot,angle,wrist,gap,hold,yld=bucket.sum(axis=0)
   assert abs(t-float(r['用时秒']))<.03 and abs(m-float(r['行程m']))<.002 and angle<.0001
   assert wrist>700 and 5<gap<170
   tr=m+.19*rot;travel+=tr;errors.append(float(r['落点mm']))
   # Bins are 1 s. Cycles are separated by grasp/release or in-transit intervals.
   on=[float(b['releaseS'])>0 for b in tele if b['order']==j]
   pulses=sum(b and not a for a,b in zip([False]+on,on))
   assert pulses>=2,(tag,j)
   rows.append([tag,label,int(j),r['指令'][3],*map(f,[t,m,rot,tr,angle,wrist,gap,hold,yld]),int(r['图像帧']),int(r['接触']),float(r['间距mm']),errors[-1],pulses])
  def sm(n):return sum(float(x[n])for x in rr)
  cups=sum('杯' in x['指令']for x in rr)
  sums.append([tag,label,qty,len(rr),cups,len(rr)-cups,f(sm('用时秒'),2),f(sm('行程m'),3),int(sm('图像帧')),int(sm('礼让')),int(sm('接触')),min(float(r['间距mm'])for r in rr),max(errors),f(np.percentile(errors,95),3),f(np.mean(errors),3),f(travel,4)])
 save('spectrum.csv',rows);save('missions.csv',sums)
 print('Software cycles',len(rows)-1)
 return np.asarray([r[4:]for r in rows[1:]],float)
def cal(S):
 # One reproducible 200k-order sequence sampled from the full measured software mix.
 # No reset at 10/50/100k. One arm may take ALL orders; no service-life credit for alternation.
 rng=np.random.default_rng(240650)
 N=200000
 t,m,rot,tr,deg,wrist,gap,hold,yld,frames,contacts,dist,err,pulses=S[rng.integers(0,len(S),N)].T
 swing=(np.arange(1,N+1)%100==0)*radians(130)
 slide=wrist*.001
 F=read('balance.json')['total'][0]*9.81/2+1.5
 annulus=pi*(12**2-6**2)
 # k, normal force, MPa hardness, area mm², service threshold mm, sliding metres per order
 # Track running length is bounded, straight and turning scrub are not motor-shaft travel.
 items={
  'T14':('覆层与带芯',1.5e-4,F,7,1088*50*.49,.90,.08*m+.25*.19*rot,'磨低0.90或脱胶，左右整带配对换'),
  'W11':('腕导带',2e-5,18,50,15.8*9,.018,slide/3,'任一面磨去0.018或侧隙0.076，换该级两条并重配'),
  'C02':('止跌器铜导套',1.e-5,.8,850,2.77*3.3,.002,pulses*.00224,'任一面磨0.002、侧隙0.024或偏置0.040即停，锁舌与铜套配对复核'),
  'G11':('左右旋丝母',5e-6,10,45,55,.15,gap*.0005*hypot(1,pi*7/2),'反向空程或磨深到限，一对同换，复测夹宽'),
  'S18':('常压摩擦环',1e-5,35,80,annulus,.024,swing*60*.009,'任一面到限、油污或力矩越界，两面同换且测预压'),
  'S06':('蜗轮与蜗杆',1e-6,220,900,60*8*.8,.010,swing*60*.0072,'总回差先到0.060预警，0.070锁止，成副研配'),
 }
 horizons=(10000,50000,100000,200000)
 wear=[['编号','部位','订单','倍率','累计滑移m','系数k','法向N','硬度MPa','面积mm2','磨深mm','限值mm','消耗比','不检修结论','十万单允许k']]
 maint=[['编号','部位','倍率','到限单数估值','建议首检单数','最迟预约换件单数','十万单换件批次','二十万单换件批次','实耗触发','每批数量口径']]
 history=[['编号','部位','倍率','累计单数','不维护mm','维护后mm','维护峰值mm','已换批次','上限mm']]
 events=[['编号','倍率','更换序号','订单','该批使用单数','到期磨深mm','限值mm','处置']]
 branch=[['编号','部位','场景','十万单磨深mm','限值mm','说明']]
 for k,(name,coef,force,H,A,lim,length,method) in items.items():
  unit=coef*force*1000/H/A
  for factor in (1,3,10):
   per=length*unit*factor
   cumulative=np.cumsum(per);tot=np.cumsum(length)
   for n in horizons:
    mm=cumulative[n-1]
    wear.append([k,name,n,factor,f(tot[n-1],3),coef*factor,f(force,3),H,f(A,3),f(mm),lim,f(mm/lim,4),'需维护' if mm>=lim else '未到限',f(coef*lim/(tot[99999]*unit),12)])
   cap=lim/per.mean()
   # Service clocks are independent. Before consuming each order's predicted stroke,
   # replace at 80% utilization. Do not infer a field interval from cumulative average alone.
   seq=0;prev=0;first=0;peak=0;used=0;counts={}
   for n,v in enumerate(per,1):
    if used+v>=.80*lim:
     seq+=1
     if not first:first=n
     if seq<=30 or seq%50==0:events.append([k,factor,seq,n,n-1-prev,f(used),lim,'停机更换/复标'])
     used=0;prev=n-1
    used+=v;peak=max(peak,used)
    if n%1000==0:
     history.append([k,name,factor,n,f(cumulative[n-1]),f(used),f(peak),seq,lim])
     counts[n]=seq
   assert peak<lim
   # Conservative inspection limit regardless of specific sequence, based on maximum
   # one-order exposure. Manual swing budget is scheduled every 100 orders.
   mult=100 if k in ('S18','S06')else 1
   inspect=max(1,floor(.30*lim/max(per)*mult))
   due=max(1,floor(.70*lim/max(per)*mult))
   maint.append([k,name,factor,int(cap),inspect,due,counts[100000],seq,method,
                 {'T14':'2条','W11':'2条/受载级','G11':'1对','S18':'1对','S06':'1副','C02':'1套/受载侧'}[k]])
  if k in ('S18','S06'):
   for step in (1,10,100):
    branch.append([k,name,'每'+str(step)+'单转肩往复一次',f(100000//step*max(length)*unit),lim,'单次130°，日志中配送本身未转肩'])
  elif k=='C02':
   for side in (.4,.8,2.0,5.0):
    branch.append([k,name,'导套侧压力'+str(side)+'N',f(unit*length[:100000].sum()*side/.8),lim,'假设偏载，回位总阻力若超过0.25N立即停用'])
  elif k=='T14':
   for scrub in (.08,.15,.25):
    branch.append([k,name,'全程等效滑移率'+str(int(scrub*100))+'%',f(unit*scrub*tr[:100000].sum()),lim,'仅作滑移敏感度，不代表材料实测'])
  elif k=='W11':
   branch.append([k,name,'一处承担全部行程',f(unit*slide[:100000].sum()),lim,'端部不同步时停用，不能用平均分段掩盖异常'])
 # C12 envelope: compare against required fully reversed torsional endurance.
 # Material inputs here are sensitivity bounds only, not catalog ratings or a life guarantee.
 spr=[['部位','订单数','升降循环','剪切强度假设MPa','扭转耐久假设MPa','应力幅倍率','最小剪应力MPa','最大剪应力MPa','Goodman利用率','达到1.2所需耐久MPa','判定']]
 wahl=(4*6-1)/(4*6-4)+.615/6
 low=wahl*8*2.78*2.4/(pi*.4**3)
 high=wahl*8*(2.92+1.14*1.12)*2.4/(pi*.4**3)
 for n,ultimate,endurance,impact in product(horizons,[850,1050,1250],[180,240,320],[1,1.35,2]):
  mean=(high+low)/2;alt=(high-low)*impact/2
  util=alt/endurance+mean/ultimate
  need=alt/(1/1.2-mean/ultimate)
  spr.append(['W35.C12',n,int(pulses[:n].sum()),ultimate,endurance,impact,f(low,3),f(high,3),f(util),f(need,2),'材料与实测待核'if util<=1/1.2 else '不足1.2余量'])
 save('W35-spring.csv',spr)
 for key,data in zip(['wear','maintenance','service','service-events','duty'],[wear,maint,history,events,branch]):save(key+'.csv',data)
 for r in maint[1:]:
  if r[2]==1:print('Maintenance',r[:8])
 flex=[['部位','订单','外径mm','单丝mm','弯曲比','半径mm','应变%','次数','参考寿命','损伤比','自由段mm','结论']]
 for name,D,d,cycles,stroke in [('肩外回环',3,.06,.02,65*pi/180*28),('腕线',3,.05,4,218),('头部回环',2,.05,6,190*pi/180*16),('肩频动对照',3,.06,2,65*pi/180*28)]:
  for n,rd in product(horizons,(4,6,8,10,12,15,18)):
   R=D*rd;strain=d/(2*R);life=1e6*(.001/strain)**3;count=int(cycles*n);Dmg=count/life
   flex.append([name,n,D,d,rd,R,f(100*strain,5),count,int(life),f(Dmg,6),ceil(stroke/2+pi*R+50),'未到0.5'if Dmg<.5 else '换束或增弯径'])
 save('flex.csv',flex)
 # Pulsating stress envelopes, no simultaneous addition of peaks.
 fe=table('sections')
 fat=[['部位','订单','载荷倍率','参考幅MPa','等效峰幅MPa','总循环','Miner损伤','结论']]
 detail=[['部位','订单','载荷倍率','事件','事件次数','等效幅MPa','寿命假设','损伤贡献']]
 for n in horizons:
  states=[('空载',ceil(tr[:n].sum()/(2*pi*.03)),.20),('单臂取物',2*n,.50),('侧向转弯',ceil(rot[:n].sum()/(pi/2)),.35),('双臂制动',2*n,.5),('垂向1.5g',2*n,.5),('左前轮悬空',ceil(.1*n),.5)]
  for part in ('T06','P03','P01','P04','S04','A01','W01','P08纵','G01合并'):
   ref,powr=(140,5) if part in ('T06','S04')else(55,4)
   for k in (1,1.5,2):
    Dmg=peak=0
    for label,count,fac in states:
     s=max(float(a['截面指标MPa'])for a in fe if a['工况']==label and a['构件']==part)
     stress=s*fac*1.6*k
     life=1e6*(ref/max(.001,stress))**powr
     Dmg+=count/life;peak=max(peak,stress)
     detail.append([part,n,k,label,count,f(stress,4),'%.5g'%life,f(count/life,12)])
    fat.append([part,n,k,ref,f(peak,3),sum(s[1]for s in states),f(Dmg,10),'未到0.5' if Dmg<.5 else '应力复核'])
 save('fatigue.csv',fat);save('miner.csv',detail)
 # The brake's friction work limits and the number of release cycles are distinct.
 cycles=[['载荷谱','订单','单次J','次数','总功J','单次上限J','累积参考J','结论']]
 E=max(float(r['独立闸功J']) for r in table('arrest') if r['情景'] in ('双路正常','衰减边界') and int(r['载荷g'])<=150)
 for n,rate in product(horizons,(.001,.01,1)):
  c=ceil(n*rate);cycles.append([str(rate*100)+'%动态接合',n,E,c,f(E*c,4),90,18000,'功未到限' if E<90 and E*c<18000 else '到限'])
 save('brake-energy.csv',cycles)
 print('Fatigue nominal',max((r for r in fat if r[1]==100000 and r[2]==1),key=lambda r:r[-2]))
if __name__=='__main__':cal(spectrum('--preview'in sys.argv))
