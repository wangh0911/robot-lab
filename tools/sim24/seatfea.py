"""Linear 3-D comparison on the actual RS1 STEP. Independent support assumptions,
two pressures on the pocket, no explicit bolt preload or plasticity.
The square internal edges are mathematical singularities. Never accept by the
element peak; retain it as a warning and report average, percentile and reactions.
"""
from torsion import *
import sys
from skfem import Functional, LinearForm
from scipy.sparse import eye,csr_matrix,kron,vstack
from scipy.sparse.linalg import LinearOperator,cg
S=br/'rest'
sn=84/288
cs=math.sqrt(1-sn*sn)
holes=[(26*cs-y*sn,26*sn+y*cs) for y in (-20,20)]
def part(h):
    gmsh.clear()
    g=gmsh.model;g.add('RS1')
    A=g.occ
    (dim,tag),=A.importShapes(str(S/'RS1.step'))
    A.synchronize()
    assert dim==3
    vol=A.getMass(dim,tag)
    for name,v in [('General.NumThreads',1),('Mesh.MeshSizeMax',h),('Mesh.MeshSizeMin',h*.36),
                   ('Mesh.MeshSizeFromCurvature',18),('Mesh.MeshSizeExtendFromBoundary',0),
                   ('Mesh.MeshSizeFromPoints',0),('Mesh.Algorithm3D',1),('Mesh.RandomSeed',41)]:
        gmsh.option.setNumber(name,v)
    g.mesh.generate(3)
    tags,pts,_=g.mesh.getNodes()
    conn=g.mesh.getElementsByType(4,tag)[1]
    idx=np.zeros(int(max(tags))+1,dtype=np.int64);idx[tags]=np.arange(len(tags))
    selected,remap=np.unique(idx[conn],return_inverse=True)
    m=MeshTet(pts.reshape(-1,3)[selected].T.copy(),remap.reshape(-1,4).T.copy())
    return m,vol

def group(basis,mode):
    # Positive local z is the inboard face. Both constraints are idealisations.
    mesh=basis.mesh
    bd=mesh.boundary_facets();u,v,w=mesh.p[:,mesh.facets[:,bd]]
    if mode=='全背贴合':
        key=np.all(abs(w-2.125)<1e-6,axis=0)
    else:
        key=np.zeros(len(bd),dtype=bool)
        for a,b in holes:key|=np.all(abs(np.hypot(u-a,v-b)-2.25)<1e-6,axis=0)
    assert key.sum()>20
    return basis.get_dofs(facets=bd[key]).all()

def solve_many(mesh,coords,K,D,loads):
    N=K.shape[0]
    I=np.setdiff1d(np.arange(N),D)
    nv=mesh.nvertices
    E=mesh.edges.T;nl=len(E)
    assert len(coords)==nv+nl and np.max(abs(coords[nv:]-coords[E].mean(axis=1)))<1e-7
    mid=csr_matrix((np.full(2*nl,.5),E.ravel(),np.arange(0,2*nl+1,2)),shape=(nl,nv))
    J=np.setdiff1d(np.arange(3*nv),D)
    P=kron(vstack([eye(nv,format='csr'),mid]),eye(3),format='csr')[I][:,J]
    fine=K[I][:,I].tocsr()
    PT=P.T.tocsr()
    lv0=coarse_lu(PT@fine@P,np.repeat(coords[:nv],3,axis=0)[J])
    inv=1/fine.diagonal()
    def precond(x):return inv*x+P@lv0(PT@x)
    M=LinearOperator(fine.shape,matvec=precond)
    for F,meta in loads:
        v,flag=cg(fine,F[I],rtol=3e-10,atol=5e-10,M=M,maxiter=700)
        assert flag==0,flag
        u=np.zeros(N);u[I]=v
        yield F,u,meta
def linear(h,record=False):
    m,vol=part(h)
    el=ElementVector(ElementTetP2())
    basis=Basis(m,el,intorder=2)
    print('RS',h,m.nelements,basis.N,'vol',vol,basis.dx.sum(),flush=True)
    E=69000.;nu=.33;G=E/(2*(1+nu))
    K=asm(linear_elasticity(2*G*nu/(1-2*nu),G),basis).tocsr()
    pts=basis.doflocs[:,::3].T
    bd=m.boundary_facets()
    bed=bd[np.all(abs(m.p[1,m.facets[:,bd]]+16.04)<1e-6,axis=0)]
    fb=FacetBasis(m,el,facets=bed,intorder=5)
    loads=[]
    P=650.
    for lever in (60.,54.,66.):
        @LinearForm
        def weight(v,w):
            L=10. if lever==60 else 4.
            shape=np.maximum(0.,1-((w.x[0]-lever)/L)**2)*np.maximum(0.,1-((w.x[2]+8.875)/2.4)**2)
            return -shape*v[1]
        F=asm(weight,fb);F*=P/-F.sum()
        x=-pts[:,0]@F[1::3]/P
        z=-pts[:,2]@F[1::3]/P
        assert abs(x-lever)<.25 and abs(z+8.875)<.2
        loads.append((F,(lever,x,z)))
    volume=basis.dx.sum(axis=1)
    outrows=[]
    for mode in ('双孔固定','全背贴合'):
        D=group(basis,mode)
        for F,u,(lever,x,z) in solve_many(m,pts,K,D,loads):
            react=K@u-F
            err=np.linalg.norm((F+react).reshape(-1,3).sum(axis=0))
            M=np.linalg.norm(np.cross(pts,(F+react).reshape(-1,3)).sum(axis=0))
            assert err<1e-5 and M<.0005
            grad=basis.interpolate(u).grad
            eps=(grad+grad.swapaxes(0,1))/2
            dev=eps-np.eye(3)[:,:,None,None]*np.trace(eps,axis1=0,axis2=1)[None,None,:,:]/3
            vm=np.sqrt(6*G**2*(dev**2).sum((0,1))).mean(axis=1)
            idx=np.argsort(vm)
            cdf=np.cumsum(volume[idx]);cdf/=cdf[-1]
            p99,p999=np.interp([.99,.999],cdf,vm[idx])
            disp=F@u/P
            q=np.argmax(vm)
            peak=m.p[:,m.t[:,q]].mean(axis=1)
            print(mode,lever,'d',round(disp,4),'k',round(P/disp),'vm',round(p99),round(p999),round(vm[q]),flush=True)
            outrows.append([mode,h,m.nelements,basis.N,P,lever,x,z,disp,P/disp,p99,p999,vm[q],*peak,err,M,vol,volume.sum()])
            if record and mode=='双孔固定' and lever==60:
                np.savez_compressed(S/'seat.npz',xyz=m.p,conn=m.t,vm=vm,disp=u[:m.nvertices*3].reshape(-1,3))
    return outrows

def test(preview):
    gmsh.initialize()
    gmsh.option.setNumber('General.Terminal',0)
    rows=[['支承','网格mm','单元','自由度','法向载荷N','作用臂mm','实际中心u','实际中心w','等效位移mm','刚度N每mm',
           '体积P99_MPa','体积P999_MPa','单元峰MPa','峰u','峰v','峰w','力残差N','矩残差Nmm','实体mm3','网格mm3']]
    for h in ([2.8] if preview else [2.8,2.0,1.55,1.2]):
        for r in linear(h,h==1.2):
            rows.append([q if isinstance(q,(str,int)) else round(float(q),9)for q in r])
        if not preview:save('BR/rest/seat.csv',rows)
    gmsh.finalize()
if __name__=='__main__':test('--preview' in sys.argv)
