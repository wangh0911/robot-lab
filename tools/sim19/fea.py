"""STEP -> linear tet geometry, quadratic displacement, isotropic small strain."""
import sys,csv,json,os
from pathlib import Path
import gmsh,numpy as np
from skfem import MeshTet,Basis,FacetBasis,ElementTetP2,ElementVector,asm,condense,solve,LinearForm
from skfem.models.elasticity import linear_elasticity,lame_parameters
from scipy.sparse.linalg import spsolve
root=Path(__file__).resolve().parents[2]
out=root/'docs/SIM19'
site=root/'web/sim19'
# N, mm, MPa. Prescribed design loads, not measurements.
settings={'A01':(69000,.33,[0,-10,0],[7,4.5,3]),'G01':(69000,.33,[0,0,8],[5,3.2,2.2]),'T06':(200000,.30,[65,0,0],[3,1.4,1.05])}
def read(k,h):
 gmsh.clear()
 gmsh.model.add(k)
 gmsh.model.occ.importShapes(str(out/'parts'/(k+'.step')))
 gmsh.model.occ.synchronize()
 for n,v in [('Mesh.MeshSizeMax',h),('Mesh.MeshSizeMin',h*.45),('Mesh.MeshSizeFromCurvature',12),('Mesh.Optimize',1),('Mesh.Algorithm3D',1)]:
  gmsh.option.setNumber(n,v)
 gmsh.model.mesh.generate(3)
 tags,xyz,_=gmsh.model.mesh.getNodes()
 conn=gmsh.model.mesh.getElementsByType(4)[1]
 index=np.zeros(int(tags.max())+1,dtype=np.int64);index[tags]=np.arange(len(tags))
 return MeshTet(xyz.reshape(-1,3).T.copy(),index[conn].reshape(-1,4).T.copy())
def vtk(k,m,u,vm):
 def arr(a,kind='Float64',name='',dim=1):
  return f'<DataArray type="{kind}" Name="{name}" NumberOfComponents="{dim}" format="ascii">'+' '.join(map(str,a.ravel()))+'</DataArray>'
 n=m.nelements
 text=f'<VTKFile type="UnstructuredGrid" version="0.1" byte_order="LittleEndian"><UnstructuredGrid><Piece NumberOfPoints="{m.nvertices}" NumberOfCells="{n}"><Points>'+arr(m.p.T,dim=3)+'</Points><Cells>'+arr(m.t.T,'Int32','connectivity')+arr(np.arange(1,n+1)*4,'Int32','offsets')+arr(np.full(n,10),'UInt8','types')+'</Cells><PointData Vectors="u_mm">'+arr(u.T,name='u_mm',dim=3)+'</PointData><CellData Scalars="vonMises_MPa">'+arr(vm,name='vonMises_MPa')+'</CellData></Piece></UnstructuredGrid></VTKFile>'
 (out/(k+'.vtu')).write_text(text,encoding='utf8')
def run(k,h,last):
 E,nu,force,_=settings[k]
 m=read(k,h)
 fa=m.boundary_facets()
 x,y,z=m.p[:,m.facets[:,fa]]
 def bore(cx,cy,r):return np.all(np.abs(np.hypot(x-cx,y-cy)-r)<1e-4,axis=0)
 if k=='A01':
  side=lambda s:np.any([bore(s*i,j,1.7)for i in (136,152)for j in (-8,8)],axis=0)
  fix=side(-1);loaded=side(1)
 elif k=='G01':
  fix=bore(-35,9,1.7)|bore(-35,-9,1.7)
  loaded=np.all(abs(z-3)<1e-5,axis=0)&(abs(x.mean(0)-8)<30)&(abs(y.mean(0))<18)
 else:
  fix=(np.all(abs(np.hypot(x,y)-3.5)<.001,axis=0))&(abs(z.mean(0)+47)<2)
  loaded=np.all(abs(np.hypot(x,y)-3.5)<.001,axis=0)&(abs(z.mean(0)-6)<6)
 assert fix.any() and loaded.any() and not (fix&loaded).any()
 element=ElementVector(ElementTetP2())
 b=Basis(m,element,intorder=2)
 fb=FacetBasis(m,element,facets=fa[loaded],intorder=3)
 D=b.get_dofs(facets=fa[fix]).all()
 print('solve',k,h,m.nelements,b.N,flush=True)
 la,mu=lame_parameters(E,nu)
 K=asm(linear_elasticity(la,mu),b)
 @LinearForm
 def rhs(v,w):return sum(v[i]*f for i,f in enumerate(force))
 F=asm(rhs,fb)/fb.dx.sum()
 U=solve(*condense(K,F,D=D))
 assert np.all(np.isfinite(U))
 reactions=K@U-F
 equilibrium=np.linalg.norm(reactions.reshape(-1,3).sum(0)+force)
 assert equilibrium<1e-4
 grad=b.interpolate(U).grad
 eps=(grad+grad.swapaxes(0,1))*.5
 sigma=2*mu*eps+la*np.eye(3)[:,:,None,None]*np.trace(eps,axis1=0,axis2=1)
 dev=sigma-np.eye(3)[:,:,None,None]*np.trace(sigma,axis1=0,axis2=1)/3
 vm=np.sqrt(1.5*(dev**2).sum((0,1))).mean(axis=1)
 disp=U[b.nodal_dofs]
 maxU=np.linalg.norm(U.reshape(-1,3),axis=1).max()
 idx=np.argsort(vm);vol=b.dx.sum(1)
 p99=vm[idx][np.searchsorted(np.cumsum(vol[idx]),vol.sum()*.99)]
 row=[k,h,m.nvertices,m.nelements,b.N,len(D),round(fb.dx.sum(),4),round(maxU,8),round(vm.max(),5),round(p99,5),float('%.3g'%equilibrium)]
 print(row,flush=True)
 if last:
  vtk(k,m,disp,vm)
  faces=m.facets[:,fa].T
  points,remap=np.unique(faces,return_inverse=True)
  data=dict(pos=m.p[:,points].T.round(5).ravel().tolist(),u=disp[:,points].T.round(9).ravel().tolist(),ix=remap.ravel().tolist(),vm=vm[m.f2t[0,fa]].round(5).tolist(),fix=fix.astype(int).tolist(),load=loaded.astype(int).tolist())
  (site/(k+'.json')).write_text(json.dumps(data,separators=(',',':')))
 return row
if __name__=='__main__':
 gmsh.initialize()
 gmsh.option.setNumber('General.Terminal',0)
 results=[]
 if '--axle' in sys.argv:
  with (out/'FEM.csv').open(encoding='utf-8-sig') as f:
   results=[[r[0],*[float(t) for t in r[1:]]]for r in list(csv.reader(f))[1:] if r[0]!='T06']
  assert len(results)==6
  settings={'T06':settings['T06']}
 for k,(E,nu,f,levels) in settings.items():
  for h in levels:results.append(run(k,h,h==levels[-1]))
 gmsh.finalize()
 with (out/'FEM.csv').open('w',encoding='utf-8-sig',newline='') as file:
  w=csv.writer(file);w.writerow('图号,最大网格mm,角点数,四面体,自由度,约束自由度,载荷面积mm2,最大位移mm,单元平均应力峰值MPa,体积P99应力MPa,反力平衡残差N'.split(','));w.writerows(results)
 (site/'results.json').write_text(json.dumps(results,default=lambda x:x.item()))
