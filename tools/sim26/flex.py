"""Flat-plate sensitivity only. Local thickness, no composite-axis credit. Units N, mm."""
import numpy as np,csv
from skfem import MeshTri, Basis, ElementTriMorley, BilinearForm, LinearForm, asm,condense,solve
from skfem.helpers import dd,ddot,trace
from pathlib import Path
D=Path(__file__).resolve().parents[2]/'docs/SIM26'
def grid(landmarks,step):
 return np.unique(np.concatenate([np.linspace(a,b,int(np.ceil((b-a)/step))+1)for a,b in zip(landmarks,landmarks[1:])]))
def model(t,ribs,split,h,half):
 side=6 if not split else 4.8
 x=grid([-149,-149+side,-58.9,-57.7,-4.7,-3.5,9,18,27,149-side,149],h)
 y=grid([-78,-78+side,-54,-24.6,-23.4,23.4,24.6,78-side,78],h)
 if half=='A':x=x[x<=18]
 if half=='B':x=x[x>=18]
 m=MeshTri.init_tensor(x,y)
 m=m.remove_elements(m.elements_satisfying(lambda p:(p[0]>-57.7)&(p[0]<-4.7)&(p[1]>-54)))
 b=Basis(m,ElementTriMorley(),intorder=3)
 # Both edges along the notch are free; outer lines simply supported (vertical DOFs only).
 support=np.where((abs(m.p[0])>=148.999)|(abs(m.p[1])>=77.999))[0]
 @BilinearForm
 def shear(u,v,w):
  x,y=w.x
  v0=.35
  thickness=t+np.zeros_like(x)
  if split:thickness=np.where(abs(x-18)<9,1.6,thickness)
  if ribs:thickness=np.where(abs(abs(y)-24)<.6,2.4,thickness)
  if ribs==4:thickness=np.where((abs(abs(x+31.2)-27.1)<.6)&(y>-54),2.4,thickness)
  thickness=np.where((abs(x)>149-side)|(abs(y)>78-side),4.,thickness)
  return 1500*thickness**3/(12*(1-v0*v0))*((1-v0)*ddot(dd(u),dd(v))+v0*trace(dd(u))*trace(dd(v)))
 @LinearForm
 def pressure(v,w):return 1.e-5*v
 u=solve(*condense(asm(shear,b),asm(pressure,b),D=b.nodal_dofs[0,support]))
 a=abs(u[b.nodal_dofs[0]])
 return m.nelements,float(a.max()),*m.p[:,np.argmax(a)]
out=[]
for h in (6,3):
 for name,t,ribs,split in [('P4',1,False,False),('P5-0',.8,False,True),('P5-2',.8,True,True),('P5-厚',1,True,True),('P5-4',.8,4,True)]:
  for part in (['A','B']if split else ['AB']):
   n,a,x,y=model(t,ribs,split,h,part)
   out.append([name,part,t,4 if ribs==4 else int(ribs)*2,h,n,round(a,6),round(x,3),round(y,3),round(a*1.5,6),round(a*.75,6)])
   print(*out[-1],flush=True)
with (D/'flex.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow('方案,半片,厚度mm,筋数,网格上限mm,三角单元,1500MPa峰挠度mm,Umm,Vmm,1000MPa峰挠度mm,2000MPa峰挠度mm'.split(','));w.writerows(out)
