from base import *
import gmsh
from skfem import MeshTri,Basis,ElementTriMorley,BilinearForm,LinearForm,asm
from skfem.helpers import dd,ddot,trace
from scipy.sparse.linalg import splu
def plate(k,h,new):
 gmsh.clear();g=gmsh.model;g.add(k);a=g.occ
 f=(D if new else D.parent/'SIM24/parts')/(k+'.step')
 a.importShapes(str(f));a.synchronize()
 w,l,t=spec[k]['size']
 if new and k=='P02':l=296
 face=max([i for _,i in g.getEntities(2)if abs(a.getCenterOfMass(2,i)[2]+t/2)<1e-4],key=lambda i:a.getMass(2,i))
 for n,v in [('Mesh.MeshSizeMax',h),('Mesh.MeshSizeMin',.8),('Mesh.MeshSizeFromPoints',0),('Mesh.MeshSizeExtendFromBoundary',0),('Mesh.MeshSizeFromCurvature',16),('Mesh.MeshOnlyVisible',1)]:gmsh.option.setNumber(n,v)
 g.setVisibility(g.getEntities(),0,True);g.setVisibility([(2,face)],1,True);g.mesh.generate(2)
 tags,pts,_=g.mesh.getNodes()
 conn=g.mesh.getElementsByType(2,face)[1]
 index=np.zeros(int(max(tags))+1,dtype=np.int64);index[tags]=np.arange(len(tags))
 sel,remap=np.unique(index[conn],return_inverse=True)
 m=MeshTri(pts.reshape(-1,3)[sel,:2].T.copy(),remap.reshape(-1,3).T.copy())
 b=Basis(m,ElementTriMorley(),intorder=3)
 x,y=b.global_coordinates();holes=spec[k]['holes']
 def field(rim,margin,allholes=False):
  p=(np.abs(x)<w/2-rim)&(np.abs(y)<l/2-rim)
  for u,v,d,*_ in holes:
   if allholes or d<=5.5:p&=(x-u)**2+(y-v)**2>((d+margin)/2)**2
  return p
 thick=np.full_like(x,float(t))
 if k=='P01':thick[field(8,8,True)]=2
 if new:
  p=field(dict(P01=10,P02=7,P04=7,P05=6)[k],9)
  if k=='P04':p&=(x*x+y*y>19**2)&(np.abs(np.abs(y)-35)>=9)&(np.abs(x)<=112)
  if k=='P02':p&=((np.abs(np.abs(x)-103)>=25)|(np.abs(y)>=112))&((np.abs(np.abs(x)-118)>=8)|(np.abs(y)>=120))&(np.abs(np.abs(y)-70)>=6.5)
  if k=='P05':
   for z in [-76,19]:p&=(x+22.5)**2+(y-z-10)**2>=25
  thick[p]=dict(P01=1.64,P02=1.15,P04=2.95,P05=1.18)[k]
 mass=np.sum(thick*b.dx)*.0027
 actual=a.getMass(3,g.getEntities(3)[0][1])*.0027
 assert abs(mass/actual-1)<.025,(mass,actual)
 nu=.33;E=69000
 @BilinearForm
 def K(u,v,W):return E*thick**3/(12*(1-nu**2))*((1-nu)*ddot(dd(u),dd(v))+nu*trace(dd(u))*trace(dd(v)))
 # Each mass is distributed among all the indicated attachment pads.
 support,loads={'P01':(holes[:4],[(holes[4:8],4.2),(holes[8:12],1.1)]),
 'P02':(holes[:4],[(holes[4:8],.74)]),
 'P04':([q for q in holes if abs(q[0])==152],[(holes[-4:],.95),(holes[4:8],1.8)]),
 'P05':(holes[:4],[(holes[4:8],.32),(holes[8:12],.35),(holes[12:16],.21)])}[k]
 def pads(p,r):
  return [np.where((m.p[0]-u)**2+(m.p[1]-v)**2<r*r)[0]for u,v,*_ in p]
 @LinearForm
 def weight(v,W):return 9.81*3*thick*2.7e-6*v
 F=asm(weight,b)
 for points,kg in loads:
  for j in pads(points,5.5):
   assert len(j)>0
   F[b.nodal_dofs[0,j]]+=3*9.81*kg/len(points)/len(j)
 S=asm(K,b);D0=b.nodal_dofs[0,np.unique(np.concatenate(pads(support,5)))]
 free=np.setdiff1d(np.arange(len(F)),D0);U=np.zeros_like(F)
 U[free]=splu(S[free][:,free].tocsc(),permc_spec='MMD_AT_PLUS_A').solve(F[free])
 H=dd(b.interpolate(U));c=E*thick/2/(1-nu*nu)
 a1=c*(H[0,0]+nu*H[1,1]);a2=c*(H[1,1]+nu*H[0,0]);tau=c*(1-nu)*H[0,1]
 stress=np.sqrt(a1*a1+a2*a2-a1*a2+3*tau*tau)
 delta=np.max(np.abs(U[b.nodal_dofs[0]]));v=float(stress.max())
 return [k,'P6'if new else 'P5',h,m.nelements,round(actual,3),round(mass,3),round(F.sum(),3),round(delta,5),round(v,3),round(float(np.percentile(stress,99)),3),'复核' if v>95 or delta>.5 else '初筛内']
gmsh.initialize();gmsh.option.setNumber('General.Terminal',0);gmsh.option.setNumber('General.NumThreads',1)
rows=[]
for h in (4,2.8):
 for k in sys.argv[1:]or ['P01','P02','P04','P05']:
  for new in [True,False]:
   rows.append(plate(k,h,new));print(rows[-1],flush=True)
gmsh.finalize()
save('fea','图号,版本,面网格mm,三角形,CAD克,网格克,3g合力N,峰位移mm,峰应力MPa,99分位MPa,情景',rows)
