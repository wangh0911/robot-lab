"""Elastic local stress on the actual filleted W38-C STEP.
2D plane stress quadratic scan on end profile and independent full 3D quadratic tets.
Fixed guide cheeks. Distributed engagement load multiplied by 2 in catchcheck.
This is not a nonlinear impact or line-contact solution.
"""
from balance import *
import gmsh,sys
import numpy as np
from skfem import MeshTet,MeshTri,Basis,FacetBasis,ElementTetP2,ElementTriP2,ElementVector,asm,condense,solve,LinearForm
from skfem.models.elasticity import linear_elasticity,lame_parameters
from scipy.sparse.linalg import splu
def geometry(d,h):
 gmsh.clear();gmsh.model.add('nose')
 g=gmsh.model
 g.occ.importShapes(str(out/'W35-C/W38-C.step'))
 g.occ.synchronize()
 face=[i for k,i in g.getEntities(2) if abs(g.occ.getCenterOfMass(k,i)[0]-3.6)<.00001]
 assert len(face)==1
 for name,v in [('Mesh.MeshSizeMax',.5 if d==2 else 1),('Mesh.MeshSizeMin',h*.8),('Mesh.MeshSizeFromPoints',0),('Mesh.MeshSizeExtendFromBoundary',0),('Mesh.Optimize',1),('Mesh.Algorithm3D',1)]:
  gmsh.option.setNumber(name,v)
 def size(dim,tag,x,y,z,lc):
  dist=np.hypot(abs(y)-.23,z+.70)
  return min(h+max(0,dist-.17)*.34,1.6*h+max(0,abs(z+1.4)-.25)*.35 if abs(y)<.25 else 2)
 g.mesh.setSizeCallback(size)
 g.mesh.generate(d);g.mesh.removeSizeCallback()
 tags,xyz,_=g.mesh.getNodes()
 conn=g.mesh.getElementsByType(2 if d==2 else 4,face[0]if d==2 else -1)[1]
 index=np.zeros(int(tags.max())+1,dtype=np.int64);index[tags]=np.arange(len(tags))
 u,remap=np.unique(index[conn],return_inverse=True)
 p=xyz.reshape(-1,3)[u][:,-d:].T.copy()
 p[-1]+=1.6
 m=(MeshTri if d==2 else MeshTet)(p,remap.reshape(-1,d+1).T.copy())
 return m
def half_thickness(h,layers):
 # Symmetric extrusion with graded layers, dense at free face.
 a=geometry(2,h);n=a.nvertices
 x=1.4*(1-(1-np.linspace(0,1,layers+1))**1.6)
 p=np.vstack([np.repeat(x,n),np.tile(a.p,layers+1)])
 rows=[]
 for j in range(layers):
  u,v,w=np.sort(a.t,axis=0)+n*j
  rows.extend([np.array([u,v,w,w+n]),np.array([u,v,v+n,w+n]),np.array([u,u+n,v+n,w+n])])
 return MeshTet(p,np.hstack(rows))
def elastic(d,h,force,layers=0):
 m=half_thickness(h,layers) if layers else geometry(d,h);fa=m.boundary_facets()
 y,z=m.p[-2:,m.facets[:,fa]]
 fix=np.all(abs(abs(y)-2)<1e-5,axis=0)&np.all(z>1.945,axis=0)
 loaded=np.all(abs(y-.23)<1e-5,axis=0)&np.all(z<.90,axis=0)
 assert fix.any() and loaded.any()
 el=ElementVector(ElementTriP2() if d==2 else ElementTetP2())
 b=Basis(m,el,intorder=2)
 fb=FacetBasis(m,el,facets=fa[loaded],intorder=5)
 D=b.get_dofs(facets=fa[fix]).all()
 if layers:
  cut=fa[np.all(abs(m.p[0,m.facets[:,fa]])<.000001,axis=0)]
  D=np.union1d(D,b.get_dofs(facets=cut).all(['u^1']))
 free=np.setdiff1d(np.arange(b.N),D)
 print('run',d,h,m.nelements,b.N,flush=True)
 if b.N>135000:raise MemoryError('mesh larger than planned')
 E,nu=206000.,.30
 la,mu=lame_parameters(E,nu)
 if d==2:la=2*mu*la/(2*mu+la)
 K=asm(linear_elasticity(la,mu),b)
 lu=splu(K[free,:][:,free].tocsc(),permc_spec='MMD_AT_PLUS_A')
 for width in [.42,.20,.10]:
  @LinearForm
  def rhs(v,w):
   t=np.clip(w.x[-1]/width,0,1)
   return -v[d-2]*6*t*(1-t)
  F=asm(rhs,fb)
  t=2.8 if d==2 else 2 if layers else 1
  F*=force/(abs(F.sum())*t)
  U=np.zeros_like(F)
  U[free]=lu.solve(F[free])
  react=K@U-F
  err=t*np.linalg.norm((react+F).reshape(-1,d).sum(0))
  assert err<.0001
  grad=b.interpolate(U).grad;eps=(grad+grad.swapaxes(0,1))*.5
  s=2*mu*eps+la*np.eye(d)[:,:,None,None]*np.trace(eps,axis1=0,axis2=1)
  vm=np.sqrt(np.maximum(0,1.5*(s**2).sum((0,1))-.5*np.trace(s,axis1=0,axis2=1)**2)).mean(axis=1)
  um=np.linalg.norm(U.reshape(-1,d),axis=1).max()
  p=m.p[:,m.t].mean(axis=1)
  fillet=(p[-1]>.60)&(p[-1]<1.12)&(abs(p[-2])<.63)
  fmax=vm[fillet].max()
  limit=785
  stress=vm.max()*(.46/.45)**2*(2.8/2.77)
  note='材料与冲击待验证'if stress<=limit/1.4 else '达不到筛查余量'
  row=[d,h,width,round(force,5),m.nelements,b.N,round(um,8),round(fmax,4),round(vm.max(),4),round(stress,4),round(limit/stress,4),float('%.3g'%err),note]+([layers]if layers else[])
  print(row,flush=True)
  if d==2 and width==.42:
   np.savez_compressed(out/'W35-stress.npz',p=m.p,t=m.t,vm=vm,u=U[b.nodal_dofs])
  yield row
def main():
 with (out/'W35-budget.csv').open(encoding='utf-8-sig')as fi:force=next(float(r[2])for r in csv.reader(fi)if r[0]=='锁舌切向设计力')
 gmsh.initialize();gmsh.option.setNumber('General.Terminal',0);gmsh.option.setNumber('General.NumThreads',1)
 try:
  data=[['维数','圆角网格mm','受压宽mm','切向力N','单元','自由度','最大位移mm','圆角峰MPa','全域峰MPa','薄端折算MPa','要求屈服785比值','平衡残差N','判定']]
  if '--symmetric' in sys.argv:
   data[0].append('半厚层数')
   for h,layers in [(.060,3),(.043,4),(.031,5),(.024,6)]:
    if (geometry(2,h).nvertices*4*(2*layers+1)*3)>125000:continue
    data.extend(elastic(3,h,force,layers))
    save('W35-refine.csv',data)
   return
  for d,levels in [(2,[.05,.025,.0125,.00625]),(3,[.19,.135,.105])]:
   for h in levels:
    data.extend(elastic(d,h,force))
    save('W35-strength.csv',data)
 finally:gmsh.finalize()
if __name__=='__main__':main()
