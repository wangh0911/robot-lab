"""Model stroke-dependent guide reactions / shimming, wear limits and cost sensitivity.
Keep the constant 18 N screen intact. The variable load estimate is a second scenario.
"""
from balance import *
from life import table,modes
import numpy as np
from math import pi,ceil,sqrt,floor,log
from itertools import product
def model():
 w=list(csv.reader((out/'weights.csv').open(encoding='utf-8-sig')))[1:]
 z0=math.sqrt(288**2-84**2)
 wrist=[r for r in w if r[6]=='1'and r[7]in('hand','finger1','finger-1')]
 # Reference force couple from measured CAD moment at the base of each slide.
 Nm=9.81*sum(float(r[2])*abs(float(r[5])-z0)*.001 for r in wrist)
 def dN(mm,g):
  return 1.5*(1000*Nm+9.81*g*.001*(350-z0))/(87.5-mm/3)
 F=[['伸出mm','约束力臂mm','裸手N','杯75g_N','盒90g_N','额定150g_N']]
 for x in [0,50,100,150,189,200,218]:
  F.append([x,round(87.5-x/3,4),*[round(dN(x,g),5) for g in [0,75,90,150]]])
 save('reaction-guide.csv',F)
 X=table('spectrum')
 q=np.random.default_rng(240650)
 source=q.integers(0,len(X),200000)
 L=np.array([float(r['腕程mm'])/4 for r in X])
 m=np.array([75 if r['物品']=='杯' else 90 for r in X])
 # Two empty and two laden sweeps per order. Integral of F dx (N mm) divided by three
 # for each of three stages. Include a 1 N guide preload at all times.
 def energy(payload):
  return (1.50*(1000*Nm+9.81*payload*.001*(350-z0))*np.log(87.5/(87.5-L/3)))+L/3
 k=2e-5;H=50;A=15.8*9
 raw=(2*energy(0)+2*energy(m))*k/H/A
 loaded=(2*energy(0)+2*energy(150))*k/H/A
 steady=L*4/3*18*k/H/A
 # Initially 0.040. After each stack choice, unit out-of-plane budget ±0.018.
 # Restore prior clearance with a calibrated .015 foil once measured loss reaches .015.
 # No more than six compensations. Minimum live liner thickness .16 mm.
 rows=[['载荷模型','磨耗倍率','策略','订单','每单等效力N','累计磨耗mm','换条批次','加垫次数','峰值间隙mm','最薄剩余mm','停用单数','策略判定']]
 ev=[['序号','策略','累积订单','动作','本批磨耗mm','测前估算间隙mm','调整量mm','调整后估算间隙mm','剩余厚度mm']]
 for scenario,arr in [('恒18N',steady),('分段额定',loaded),('分段仿真',raw)]:
  nforce=np.mean(arr*H*A/k/(4*L/3))
  for factor in (1,3,10):
   depth=np.cumsum(arr[source]*factor)
   # Every order is assessed in software. Physical intervals must be shortened to allow
   # measurement margins and uncertain contamination before extrapolating.
   for choice in ['无维护','直接换条','量测补偿']:
    for n in (100000,200000):
     count=shims=steps=stop=0;last=0;adj=0.;start=0;maxgap=.058;thickness=.26
     while last<n:
      threshold=.015 if choice!='无维护' else .018
      target=start+min(.1,adj+threshold)
      j=int(np.searchsorted(depth,target,side='left'))
      gap=.058+depth[min(j,n-1)]-start-adj
      maxgap=max(maxgap,gap);thickness=min(thickness,.26+start-depth[min(j,n-1)])
      if j>=n:break
      # Retire before 0.100 is reached, no re-use of backed material.
      if choice=='无维护':stop=j+1;break
      replace=choice=='直接换条' or adj>=.089 or depth[j]-start>.090
      used=depth[j]-start
      if replace:
       count+=1;start=depth[j];adj=0.
      else:
       adj+=.015;shims+=1
      last=j+1;steps+=1
      if scenario=='分段仿真' and factor==1 and n==100000 and choice=='量测补偿':
       ev.append([steps,scenario,j+1,'两条同换' if replace else '换厚背衬',round(used,6),round(gap,6),0 if replace else .015,round(.058+depth[j]-start-adj,6),round(.26+start-depth[j],6)])
     rows.append([scenario,factor,choice,n,round(nforce,3),round(depth[n-1],5),count,shims,round(maxgap,6),round(thickness,6),stop or '','早停' if stop else '超界' if maxgap>.076 or thickness<.16 else '估算可维持'])
 save('guide-care.csv',rows);save('shims.csv',ev)
 print('guide',F[-1],*[r for r in rows if r[0]=='分段仿真'and r[1]==1 and r[3]==100000])
 # Vary preload/contamination in a blind policy to test why the inspection cannot be waived.
 test=[['相对基准k','检查间隔单','10万单超界次数','最早超界','最大单段磨耗mm','处置']]
 for ratio in [1,3,10]:
  for period in [30,100,300,1000,3000,10000]:
   x=steady[source[:100000]]*ratio
   groups=np.add.reduceat(x,np.arange(0,len(x),period))
   bad=np.nonzero(groups>.018)[0]
   test.append([ratio,period,len(bad),int(bad[0]*period+1) if len(bad) else '',round(max(groups),6),'间隔过长'if len(bad) else '仍需测量'])
 save('missed-inspection.csv',test)
 # Combined wear – backlash, pad pressure and ground margin. Dimensional worst case
 # uses measured acceptance readings, not the CAD gaps. Units N, mm.
 from arrest import bound,wrist,MIN_DRAG
 guard=[['退化比例','回差mm','单面磨耗mm','压紧N','阻矩Nm','极限肩落mm','极限腕动总mm','满伸离地mm','失电后净距mm','处置']]
 dog=max(float(r['连续上界mm'])for r in table('W35-catch')if r['载荷g']=='150'and r['结论'] in ('设计范围内','边界停用'))
 extra=dog-bound(150,218,0)[2]
 # Ground allowance 15 minus height error, roller deflection, belt loss and measured play.
 FE=max(float(r['最大位移mm']) for r in table('FE') if r['工况']=='单臂取物')
 for q0 in [0,.25,.5,.75,.9,1,1.1,1.5,2,3,5,8]:
  lash=.058+.012*q0;loss=.024*q0
  force=33.35-2*18*loss-.386*q0
  drag=2*force*.23*.00875*.92
  ds=bound(150,0,1,lash,drag)[2]+.45
  total=bound(150,218,0,lash,drag)[2]+extra
  gap=15-.35-FE-.90*q0
  safe=(lash<=.0700001 and force>=32 and ds<=10 and total<=10 and gap>=11.5 and q0<1)
  guard.append([q0,*[round(v,5)for v in (lash,loss,force,drag,ds,total,gap,gap-total)],'复检预警' if safe and (lash>=.06 or q0>=.7) else '继续' if safe else '锁止更换'])
 save('aged-fall.csv',guard)
if __name__=='__main__':model()
