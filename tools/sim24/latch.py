"""Clearance, deployment phase and positive-drive load screens.
Conservative unbraked fall. Credited contact starts only at .42 mm insertion.
A missed trailing flank is charged to the next full tooth pitch. No rebound model.
"""
from arrest import *
import json,csv
from itertools import product
from pathlib import Path
from math import asin,acos
from balance import root
import sys
sys.path.append(str(root/'tools/sim19'))
from keys import keys
from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
from solid import *
def clear():
 from OCP.BRepExtrema import BRepExtrema_DistShapeShape
 from OCP.gp import gp_Ax1
 from design import build,entries,solids
 build()
 ref={e['tag']:s for e,s in zip(entries,solids)}
 z=sqrt(288**2-84**2)+8
 wheel=ref['W33-1'];pawl=ref['W38-1'];case=ref['W35-1']
 rows=[['退爪mm','转角deg','轮舌mm','锁舌导座mm','相交mm3']]
 for off in [0,.1,.3,.5,.6,.75,1,1.1]:
  tr=gp_Trsf();tr.SetTranslation(gp_Vec(0,0,off))
  p=BRepBuilderAPI_Transform(pawl,tr,False).Shape()
  g=BRepExtrema_DistShapeShape(p,case).Value()
  for a in ([0] if off<.75 else [7.5*i/24 for i in range(25)]):
   t=gp_Trsf();t.SetRotation(gp_Ax1(gp_Pnt(0,378,z),gp_Dir(1,0,0)),radians(a))
   w=BRepBuilderAPI_Transform(wheel,t,False).Shape()
   gap=BRepExtrema_DistShapeShape(p,w).Value()
   vol=intersection(p,w)
   rows.append([off,round(a,5),round(gap,5),round(g,5),round(vol,7)])
   assert g>0 and vol<1e-5
 save('dog-clearance.csv',rows)
 print('dog clearance samples',len(rows)-1,rows[1],min(r[2] for r in rows[1:] if r[0]==1.1))
def phase(theta,vel,delay,radius,w,slot,offset,preload,massG,pitchVar):
 # mm and seconds. The reserve before tooth engagement is 0.42 mm beyond crest.
 g=9810.;v=vel;rad=radius
 pitch=2*pi/48+pitchVar
 tgap=sqrt(2*.55*massG/1e6/preload)
 tt=sqrt(2*.42*massG/1e6/preload)
 def tpos(q):return (-v+sqrt(v*v+2*g*q))/g
 t=delay*.001+tgap
 s=v*t+.5*g*t*t
 window=slot-asin((.5*w+offset)/10.25)
 if window<=0:return None
 # Full pitch sweep. A slot, including a partially traversed slot at first release,
 # is valid only if enough insertion time remains before the closing flank.
 for j in range(5):
  mid=(j+theta)*pitch*rad+s
  op=max(t,tpos(max(0,mid-window*rad)));cl=tpos(mid+window*rad)
  if op+tt<=cl:
   d=mid+window*rad+.22
   return d,cl*1e3,tt*1e3,(cl-op-tt)*1e3,j
 return None
def dynamic():
 rows=[['情景','载荷g','释放ms','初速mm每秒','相位数','未锁数','最大合计mm','最迟挡止ms','入槽ms','安全绳N','单指N','最长齿距数','结论']]
 traces=[['相位','自由落体mm','挡止ms','入槽时间ms','窗口余裕ms','跨齿数','指端合计mm']]
 worst=0
 for label,r,w,slot,e,F,m,dp in [
  ('名义',8,.540,.039,.007,2.7,.72,0),
  ('选配下限',8.2,.55,.0385,.015,2.30,.86,.0008),
  ('偏置超界',8.2,.56,.037,.06,2.30,.86,.001),
  ('回位簧失效对照',8.2,.55,.0385,.015,.35,1.20,.0008)]:
  for grams,delay,velocity in product([0,90,150,250],[8,10,12,16,20],[0,16.756]):
   n=512
   samples=[phase(i/n,velocity,delay,r,w,slot,e,F,m,dp) for i in range(n)]
   ok=[x for x in samples if x]
   ds=bound(grams,218,0)[2]
   if not ok:
    rows.append([label,grams,delay,velocity,n,n,'','','','','','','不能保证入槽']);continue
   d,ms,ins,extra,_=max(ok)
   peak=G+1.45*((velocity/1000)**2+2*G*d*.001)/(.002*2.10)
   force=(1.10*(B['wrist']+.100)+grams/1000)*peak
   finger=grams/1000*peak/.90
   total=ds+d+2.4
   if label=='选配下限'and grams==150 and delay==12 and velocity:
    for i,o in enumerate(samples):
     traces.append([i,*[round(x,6)for x in o],round(ds+o[0]+2.4,5)] if o else [i,'','','','','',''])
   allowed=grams<=150 and delay<=12 and label in ('名义','选配下限')
   passed=total<=10 and force*2<=100 and finger<=5 and len(ok)==n
   if allowed:
    worst=max(worst,total)
    assert passed,(label,grams,delay,velocity,n-len(ok),total,force,finger)
   rows.append([label,grams,delay,velocity,n,n-len(ok),*map(finite,[total,ms,ins,force,finger]),max(o[-1] for o in ok),'许可窗口' if passed and allowed else '对照拒绝'])
 save('dog-phase.csv',rows);save('dog-trace.csv',traces)
 print('dynamic worst',worst,len(rows)-1)
def transfer():
 rows=[['零件','连接','扭矩Nm','载荷N','剪切MPa','承压MPa','剪切筛查MPa','承压筛查MPa','最小比值','结论']]
 def push(k,name,t,f,tau,p,h,s):
  a=min(h/tau,s/p)
  rows.append([k,name,t,*map(finite,[f,tau,p,h,s,a]),'满足假设' if a>=1 else '需重选'])
 for k,sh,h,l,w,b,z,x,t,s in keys:
  r=(4.995 if w==3 else 3.995)
  if k=='K07':r=5.
  f=t*1000/r
  push(k,sh+' → '+h,t,f,f/((w-.006)*l),f/((w+b-r-.05)*l),135,s)
 # Do not assume equal contact of all keys or dowels.
 f=5300/19.495
 push('K08','单销承载 / S06 → S10',5.3,f,f/(pi*2.49**2/4),f/(1.2*11.8),135,100)
 f=2*22*.0082/.00512
 push('W37','单销承载 / W32 → W33',.3608,f,f/(pi*1.99**2/4),f/(1.99*14),135,12)
 f=2*22*.0082/.01025
 push('W38','锁舌 / 槽根·弯曲与承压',.3608,f,6*f*.75/(2.8*.54**2),f/(.42*2.8),245,220)
 f=2*.255/.014
 push('S27','抗转接点·单螺钉',.51,f,4*f/(pi*1.60**2),f/(1.99*3),115,90)
 save('drive-joints.csv',rows);print('min screening',min(rows[1:],key=lambda r:r[-2]))
if __name__=='__main__':
 transfer();dynamic()
 if '--fast' not in sys.argv:clear()
