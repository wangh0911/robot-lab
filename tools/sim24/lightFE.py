"""Two independent checks of the material removed from the STEP solid faces.
T01: P2 plane stress. P05: Kirchhoff thin plate with Morley triangles.
All dimensions mm, forces N. These are comparison cases, not material ratings.
"""
from balance import *
import numpy as np
import gmsh
from math import pi,sqrt
from skfem import MeshTri, Basis, FacetBasis, ElementTriP2, ElementTriMorley, ElementVector, asm, BilinearForm, LinearForm
from skfem.helpers import dd, ddot, trace
from skfem.models.elasticity import linear_elasticity
from scipy.sparse.linalg import splu
S=read('spec.json')['parts']
def mesh(key,h,full=True):
 gmsh.clear();gmsh.model.add(key)
 g=gmsh.model;A=g.occ
 if full:
  A.importShapes(str(out/'parts'/(key+'.step')))
  A.synchronize()
  face,=[j for i,j in g.getEntities(2)if g.getType(i,j)=='Plane'and A.getMass(i,j)>2500 and A.getCenterOfMass(i,j)[2]>.1]
 elif key=='T01':
  shell=A.addDisk(0,0,0,53.22,53.22);bore=A.addDisk(0,0,0,11,11)
  face=A.cut([(2,shell)],[(2,bore)])[0][0][1]
 else:
  blank=A.addRectangle(-125,-106,0,250,212)
  holes=[]
  for x,y,d,*m in S[key]['holes'][:21]:
   r=d/2;l=m[0]if m else 0
   f=A.addDisk(x-l/2,y,0,r,r)
   if l:
    f=A.fuse([(2,f)],[(2,A.addRectangle(x-l/2,y-r,0,l,d)),(2,A.addDisk(x+l/2,y,0,r,r))])[0][0][1]
   holes.append((2,f))
  face=A.cut([(2,blank)],holes)[0][0][1]
 A.synchronize()
 area=A.getMass(2,face)
 if full:
  target=(pi*(53.22**2-11**2-6*11**2)if key=='T01'else S[key]['vol']/2)
  assert abs(target-area)<.03,(key,target,area)
 for n,v in [('Mesh.MeshSizeMax',h),('Mesh.MeshSizeMin',min(.55,h)),('Mesh.MeshSizeFromPoints',0),('Mesh.MeshSizeExtendFromBoundary',0),('Mesh.MeshSizeFromCurvature',28),('Mesh.Optimize',1),('Mesh.MeshOnlyVisible',1)]:
  gmsh.option.setNumber(n,v)
 g.setVisibility(g.getEntities(),0,True)
 g.setVisibility([(2,face)],1,True);g.mesh.generate(2)
 tags,pts,_=g.mesh.getNodes()
 conn=g.mesh.getElementsByType(2,face)[1]
 index=np.zeros(int(max(tags))+1,dtype=np.int64);index[tags]=np.arange(len(tags))
 selected,remap=np.unique(index[conn],return_inverse=True)
 p=pts.reshape(-1,3)[selected,:2].T.copy()
 m=MeshTri(p,remap.reshape(-1,3).T.copy())
 print(key,full,h,m.nelements,flush=True)
 return m,area

def solver(K,D):
 free=np.setdiff1d(np.arange(K.shape[0]),D)
 lu=splu(K[free][:,free].tocsc(),permc_spec='MMD_AT_PLUS_A')
 def apply(F):
  U=np.zeros_like(F);U[free]=lu.solve(F[free])
  return U,K@U-F
 return apply

def rim(h,full,store=False):
 m,area=mesh('T01',h,full);fa=m.boundary_facets()
 radii=np.linalg.norm(m.p[:,m.facets[:,fa]],axis=0)
 el=ElementVector(ElementTriP2());b=Basis(m,el,intorder=3)
 outer=fa[np.all(abs(radii-53.22)<1e-4,axis=0)]
 inner=fa[np.all(abs(radii-11)<1e-4,axis=0)]
 assert len(outer)>20 and len(inner)>10
 fb=FacetBasis(m,el,facets=outer,intorder=5)
 t=5;E=2200;nu=.36
 mu=E/(2*(1+nu));la=nu*E/(1-nu**2)
 K=t*asm(linear_elasticity(la,mu),b)
 solve=solver(K,b.get_dofs(facets=inner).all())
 # 60 degree rim segment with cosine taper. Normalize force and moment exactly.
 for ang in range(0,60,5):
  phase=ang*pi/180;c,s=math.cos(phase),math.sin(phase)
  @LinearForm
  def window(v,w):
   phi=np.arctan2(-w.x[0]*s+w.x[1]*c,w.x[0]*c+w.x[1]*s)
   return v[0]*np.maximum(0,1-(6*phi/pi)**2)**2
  load=asm(window,fb)[::2]
  load/=load.sum()
  X,Y=b.doflocs[:,::2];R=X*c+Y*s;T=Y*c-X*s
  for N,M in [(150,880),(300,880),(300,3727)]:
   q=(M-N*T@load)/(R@load)
   F=np.stack([load*(-N*c-q*s),load*(-N*s+q*c)],axis=1).ravel()
   U,reaction=solve(F)
   err=np.linalg.norm((F+reaction).reshape(-1,2).sum(0))
   rot=abs(X@reaction[1::2]-Y@reaction[::2]+M)
   assert err<1.e-5 and rot<1.e-3 and abs(X@F[1::2]-Y@F[::2]-M)<1.e-4
   grad=b.interpolate(U).grad;eps=(grad+grad.swapaxes(0,1))*.5
   sig=2*mu*eps+la*np.eye(2)[:,:,None,None]*np.trace(eps,axis1=0,axis2=1)
   vm=np.sqrt(np.maximum(0,1.5*(sig**2).sum((0,1))-.5*np.trace(sig,axis1=0,axis2=1)**2)).max(axis=1)
   disp=np.linalg.norm(U.reshape(-1,2),axis=1).max()
   case='正常对照'if N==150 else'峰载灵敏度'if M<900 else'近堵转反例'
   if store and N==300 and M==880 and ang==0:np.savez_compressed(out/'T01-field.npz',p=m.p,t=m.t,vm=vm,u=U[b.nodal_dofs])
   yield ['六孔' if full else '原腹板',h,m.nelements,b.N,round(area,4),ang,N,M,round(disp,7),round(vm.max(),5),float('%.3g'%err),float('%.3g'%rot),case]

def plate(h,full,store=False):
 m,area=mesh('P05',h,full);b=Basis(m,ElementTriMorley(),intorder=3)
 el=b.elem
 t=2.;E=69000.;nu=.33
 D=E*t**3/(12*(1-nu**2))
 @BilinearForm
 def bend(u,v,w):
  return D*((1-nu)*ddot(dd(u),dd(v))+nu*trace(dd(u))*trace(dd(v)))
 K=asm(bend,b);p=m.p
 ma=area*t*2.7e-6
 holes=S['P05']['holes']
 # All electronics, including upper levels, are charged once. Mass shares are a screening allocation.
 shares=[.31,.30,.245]
 @LinearForm
 def own(v,w):return v
 F=asm(own,b)
 vert=b.nodal_dofs[0]
 F*=ma*9.81/F[vert].sum()
 def rim_ids(j):
  x,y,d=holes[j][:3];radius=np.hypot(p[0]-x,p[1]-y)
  ids=np.where(abs(radius-d/2)<1.e-4)[0]
  assert len(ids)>4
  return ids
 for j in range(4,16):
  ids=rim_ids(j);F[vert[ids]]+=9.81*shares[(j-4)//4]/(4*len(ids))
 assert abs(F[vert].sum()-9.81*(ma+sum(shares)))<1.e-5
 for omit in [-1,0,1,2,3]:
  ns=4 if omit<0 else 3
  fix=np.concatenate([vert[rim_ids(j)] for j in range(4)if j!=omit])
  solve=solver(K,fix)
  for acc in [1,3]:
   U,react=solve(F*acc)
   err=abs((react+F*acc)[vert].sum())
   assert err<1.e-5
   H=b.interpolate(U).hess
   sig=(E*t/(2*(1-nu**2)))*((1-nu)*H+nu*np.eye(2)[:,:,None,None]*np.trace(H,axis1=0,axis2=1))
   vm=np.sqrt(np.maximum(0,1.5*(sig**2).sum((0,1))-.5*np.trace(sig,axis1=0,axis2=1)**2)).mean(axis=1)
   center=p[:,m.t].mean(axis=1)
   mask=np.min([np.hypot(center[0]-a,center[1]-v)for a,v,*_ in holes[:16]],axis=0)>6
   disp=abs(U[vert]).max()
   if store and ns==4 and acc==3:np.savez_compressed(out/'P05-field.npz',p=p,t=m.t,vm=vm,u=U[vert])
   yield ['新开孔'if full else '原板',h,m.nelements,b.N,round(ma*1000,3),ns,acc,round(disp,6),round(vm.max(),4),round(vm[mask].max(),4),float('%.3g'%err),('缺件禁止使用' if ns==3 else '挠度小于0.5'if disp<.5 else '需复核净空'),'无'if omit<0 else 'x%d y%d'%tuple(holes[omit][:2])]
def main():
 gmsh.initialize();gmsh.option.setNumber('General.Terminal',0);gmsh.option.setNumber('General.NumThreads',1)
 try:
  rr=[['结构','面网格mm','单元','自由度','腹板面积mm2','相位deg','径向合力N','轮毂力矩Nmm','峰值位移mm','峰值等效MPa','力残差N','力矩残差Nmm','工况']]
  pp=[['结构','面网格mm','单元','自由度','托板质量g','支点','等效g','峰值位移mm','孔边峰值MPa','距紧固点6mm外MPa','残差N','筛查','缺支点位置']]
  for full,h in [(False,1.25),(True,2),(True,1.25),(True,.85)]:
   rr.extend(rim(h,full,full and h==.85))
  save('T01-FE.csv',rr)
  for full,h in [(False,3),(True,4),(True,3),(True,2.25)]:
   pp.extend(plate(h,full,full and h==2.25))
  save('P05-FE.csv',pp)
  print(max((r for r in rr[1:] if r[1]==.85 and r[7]==880), key=lambda a:a[9]))
  print(pp[-9],max(pp[-8:],key=lambda row:row[7]))
 finally:gmsh.finalize()
if __name__=='__main__':main()
