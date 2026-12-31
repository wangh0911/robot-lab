"""Spatial frame FE idealisation, N mm MPa. Six DOF per node.
Assembly masses and eccentric moments applied by rigid offsets. No nodal springs.
"""
import numpy as np
from balance import *
pts=[];bars=[];feet=[]
def node(x,y,z):
 p=(x,y,z)
 if p not in pts:pts.append(p)
 return pts.index(p)
def link(a,b,name,w,h,t=0,roundbar=False):
 if roundbar:
  A=np.pi*w**2/4;Iy=Iz=np.pi*w**4/64;J=2*Iy;E=200000.
 else:
  wi,hi=(w-2*t,h-2*t) if t else (0,0)
  A=w*h-wi*hi;Iz=(h*w**3-hi*wi**3)/12;Iy=(w*h**3-wi*hi**3)/12
  H,B=max(w,h),min(w,h)
  J=2*t*(w-t)**2*(h-t)**2/(w+h-2*t) if t else H*B**3*(1/3-.21*B/H*(1-B**4/(12*H**4)))
  E=3500. if name in ('H09','H12') else 4500. if name=='H02等效' else 69000.
 bars.append((a,b,name,A,Iy,Iz,J,E,w/2,h/2,roundbar))
# Load paths, including both side frames, track axles, battery, head and wrists.
zlist=[-165,-135,-45,0,50,105,135,209]
for side in [-1,1]:
 x=side*137
 for z0,z1 in zip(zlist,zlist[1:]):
  link(node(x,76,z0),node(x,76,z1),'P03',3,54)
 for z in (-45,50,105):
  link(node(x,76,z),node(x,30,z),'P03末端',3,40)
  end=node(side*190,30,z)
  link(node(x,30,z),end,'T06',7,7,roundbar=True)
  feet.append(end)
 for z in (-135,135):
  a=node(x,76,z);b=node(side*144,171,z);c=node(side*144,411,z)
  link(a,b,'P08',1.5,75)
  link(a,node(0,43,z),'P02',68,2)
  link(b,node(0,171,z),'P01',86,2)
  link(b,c,'P07',18,18,1.2)
  link(c,node(side*144,411,0),'P04边',10,35)
  link(node(x,76,z),node(x,76,0),'P08纵',1.5,88)
 link(node(side*144,411,0),node(0,411,0),'P04',42,4)
 link(node(side*144,411,0),node(side*160,382,0),'S01',6,43)
 link(node(side*160,382,0),node(side*218,382,0),'S04',10,10,roundbar=True)
 shoulder=node(side*218,382,0);tip=node(side*218,298,275.478)
 for q in [-18,18]:
  a=node(side*218+q,382,0);b=node(side*218+q,298,275.478)
  link(shoulder,a,'A02',20,20);link(a,b,'A01',3,20);link(b,tip,'A03',3,24)
 link(tip,node(side*218,247,284),'W01',20,16,1.3)
 link(node(side*218,247,284),node(side*218,247,350),'G01合并',12,20)
for h,name,w,t in [(43,'P02',88,2),(171,'P01',80,2)]:
 link(node(0,h,-135),node(0,h,135),name,w,t)
link(node(0,411,0),node(0,535,0),'H02等效',22,36,3)
for side in [-1,1]:
 link(node(side*144,411,-135),node(0,413.5,-135),'H13',12,9)
link(node(0,413.5,-135),node(0,429,-173.5),'H12',20,10)
link(node(0,429,-173.5),node(0,612.7,-173.5),'H09',16,15)
link(node(0,612.7,-173.5),node(0,612.7,0),'H10',25,2.5)
P=np.array(pts,float);N=len(P);K=np.zeros((6*N,6*N));store=[]
for a,b,name,A,Iy,Iz,J,E,cy,cz,rd in bars:
 v=P[b]-P[a];L=np.linalg.norm(v);e=v/L
 ref=np.eye(3)[0] if abs(e[0])<.92 else np.eye(3)[2]
 f=ref-e*(e@ref);f/=np.linalg.norm(f)
 T=np.kron(np.eye(4),np.stack([e,f,np.cross(e,f)]))
 k=np.zeros((12,12))
 for i,z in [(0,E*A),(3,E*J/2.64)]:
  k[np.ix_([i,i+6],[i,i+6])]=z/L*np.array([[1,-1],[-1,1]])
 for I,sgn,j,l in [(Iz,1,1,5),(Iy,-1,2,4)]:
  idx=[j,l,j+6,l+6];h=sgn*6*L
  k[np.ix_(idx,idx)]=E*I/L**3*np.array([[12,h,-12,h],[h,4*L*L,-h,2*L*L],[-12,-h,12,-h],[h,2*L*L,-h,4*L*L]])
 ix=np.r_[a*6:a*6+6,b*6:b*6+6]
 K[np.ix_(ix,ix)]+=T.T@k@T
 store.append((ix,k@T))
weights=list(csv.reader((out/'weights.csv').open(encoding='utf-8-sig')))[1:]
cases=[];details=[];reactions=[]
for label,acc,load,lose in [('空载',(0,-9.81,0),0,None),('单臂取物',(0,-9.81,0),.25,None),('双臂制动',(0,-9.81,2.7),.5,None),('侧向转弯',(1.8,-9.81,0),.25,None),('垂向1.5g',(0,-14.715,0),.5,None),('左前轮悬空',(0,-9.81,0),.25,feet[-1])]:
 F=np.zeros((N,6))
 def mass(m,r):
  i=np.argmin(np.linalg.norm(P-r,axis=1))
  force=m*np.array(acc);F[i,:3]+=force;F[i,3:]+=np.cross(r-P[i],force)
 for row in weights:mass(float(row[2]),np.array(row[3:6],float))
 for j in range(round(load/.25)):mass(.25,np.array([218*(-1)**j,247,350]))
 fixed=[i for i in feet if i!=lose]
 free=np.setdiff1d(np.arange(6*N),[i*6+j for i in fixed for j in range(3)])
 u=np.zeros(N*6);u[free]=np.linalg.solve(K[np.ix_(free,free)],F.ravel()[free])
 R=(K@u-F.ravel()).reshape(N,6)
 residual=np.linalg.norm((R[fixed,:3].sum(axis=0)+F[:,:3].sum(axis=0)))
 assert residual<1e-5
 for i in fixed:reactions.append([label,*P[i],*R[i,:3].round(5)])
 values=[]
 for (ix,k),(a,b,name,A,Iy,Iz,J,E,cy,cz,rd) in zip(store,bars):
  ends=(k@u[ix]).reshape(2,6)
  def stress(r):
   n,vy,vz,t,my,mz=abs(r)
   sig=n/A+(math.hypot(my*cz/Iy,mz*cy/Iz)if rd else my*cz/Iy+mz*cy/Iz)
   return math.hypot(sig,math.sqrt(3)*t*cy/J) if rd else sig
  peak=max(map(stress,ends));values.append([a,b,name,round(peak,4)])
  details.append([label,name,a,b,round(peak,4)])
 disp=u.reshape(N,6)[:,:3];maxu=np.linalg.norm(disp,axis=1).max()
 crit=max(values,key=lambda r:r[-1])
 cases.append(dict(label=label,disp=disp.round(6).tolist(),bars=values,maxu=round(maxu,4),critical=crit[2],peak=crit[3],residual=residual,minRy=float(R[fixed,1].min()),maxRy=float(R[fixed,1].max())))
 print(label,crit,round(maxu,3),round(cases[-1]['minRy'],2),round(cases[-1]['maxRy'],2))
js('frame',dict(points=pts,cases=cases))
save('FE.csv',[['工况','最大位移mm','控制截面','指标MPa','反力残差N','最小竖反力N','最大竖反力N'],*[[c[k]for k in ('label','maxu','critical','peak','residual','minRy','maxRy')]for c in cases]])
save('sections.csv',[['工况','构件','起点','终点','截面指标MPa'],*details])
save('reactions.csv',[['工况','X','Y','Z','Rx','Ry','Rz'],*reactions])
save('nodes.csv',[['节点','X','Y','Z'],*[[i,*p]for i,p in enumerate(pts)]])
