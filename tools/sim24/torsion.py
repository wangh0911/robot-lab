"""Independent torsional compliance check of the brake paths in D24.10.
Cut the CURRENT S04 STEP at the assumed planes of torque transfer. The distribution
over the physical key faces is unknown. Sweep sections near each end and through
the key centres. A pair of balanced, opposite end couples allows warping.
Units N, mm, MPa. No gear, hub, key contact, spring, bearing or housing stiffness.
"""
from balance import *
from math import pi, hypot
import numpy as np
import gmsh
from skfem import MeshTet, Basis, FacetBasis, ElementTetP1, ElementTetP2, ElementVector, asm, LinearForm
from skfem.models.elasticity import linear_elasticity
from scipy.sparse.linalg import splu
from pathlib import Path
import sys

br=out/"BR"
slotted='--grooved' in sys.argv
alt=slotted or '--BR12' in sys.argv
shaft=(br/'parts/S04-G.step' if slotted else br/'parts/S04.step') if alt else out/'parts/S04.step'
od,inner=(11.99,6) if alt else (9.99,0)
resultName='BR/torsion-G.csv' if slotted else 'BR/torsion12.csv' if alt else 'BR/torsion.csv'
G=77000.
nu=.30
T=1000.
def shape(span,h):
    gmsh.clear()
    g=gmsh.model
    g.add("S04")
    A=g.occ
    a,b=intervals[span]
    if span=="光轴":
        tag=A.addCylinder(0.,0.,a,0.,0.,b-a,od/2)
        if inner:
            void=A.addCylinder(0.,0.,a-1,0.,0.,b-a+2,inner/2)
            (_,tag),=A.cut([(3,tag)],[(3,void)])[0]
    else:
        p,=A.importShapes(str(shaft))
        assert abs(A.getMass(*p)-(11524.37039 if slotted else 11450.83 if alt else spec["vol"]))<0.02
        base=A.addBox(-7,-7,a,14,14,b-a)
        (V,tag),=A.intersect([p],[(3,base)])[0]
        assert V==3
    A.synchronize()
    vol=A.getMass(3,tag)
    # Independent end face topology check
    faces=[(j,A.getCenterOfMass(2,j)[2]) for i,j in g.getEntities(2) if g.getType(i,j)=="Plane"]
    assert all(sum(abs(z-y)<1e-7 for _,z in faces)==1 for y in (a,b))
    for n,v in [("General.NumThreads",1),("Mesh.MeshSizeMax",h),("Mesh.MeshSizeMin",.5*h),
                ("Mesh.MeshSizeFromPoints",0),("Mesh.MeshSizeExtendFromBoundary",0),
                ("Mesh.MeshSizeFromCurvature",round(42/h)),("Mesh.Algorithm3D",1),("Mesh.RandomSeed",41)]:
        gmsh.option.setNumber(n,v)
    g.mesh.generate(3)
    tags,pts,_=g.mesh.getNodes()
    conn=g.mesh.getElementsByType(4,tag)[1]
    idx=np.zeros(int(max(tags))+1,dtype=np.int64)
    idx[tags]=np.arange(len(tags))
    selected,remap=np.unique(idx[conn],return_inverse=True)
    m=MeshTet(pts.reshape(-1,3)[selected].T.copy(),remap.reshape(-1,4).T.copy())
    return m,vol

def coarse_lu(A,x):
    """Spatial nested dissection of the P1 graph, same linear solve as SuperLU.
    Put the vertices that separate adjacent subdomains last in each subproblem."""
    A=A.tocsr()
    labels=np.arange(A.shape[0])
    def nd(order):
        if len(order)<160:return order
        cloud=x[order]
        j=int(np.argmax(np.ptp(cloud,axis=0)))
        c=np.median(cloud[:,j])
        l=order[cloud[:,j]<c];r=order[cloud[:,j]>=c]
        if min(len(l),len(r))<10:return order
        graph=A[l][:,r]
        rl=np.diff(graph.indptr)>0
        rr=np.diff(graph.tocsc().indptr)>0
        if np.sum(rl)<np.sum(rr):
            cut=l[rl];l=l[~rl]
        else:
            cut=r[rr];r=r[~rr]
        if min(len(l),len(r))<6:return order
        return np.concatenate((nd(l),nd(r),cut))
    idx=nd(labels)
    rev=np.argsort(idx)
    lu=splu(A[idx][:,idx].tocsc(),permc_spec="NATURAL",diag_pivot_thresh=0,options=dict(SymmetricMode=True))
    return lambda f:lu.solve(f[idx])[rev]

def galerkin_solver(mesh,coords,K,I,fixed,F):
    """Two-level PCG. The P1 space lies in P2 exactly on these affine tets."""
    from scipy.sparse import eye,csr_matrix,kron,vstack
    from scipy.sparse.linalg import LinearOperator,cg
    nv=mesh.nvertices
    edges=mesh.edges.T
    ne=len(edges)
    assert len(coords)==nv+ne and np.max(abs(coords[nv:]-coords[edges].mean(axis=1)))<1e-7
    mid=csr_matrix((np.full(2*ne,.5),edges.ravel(),np.arange(0,2*ne+1,2)),shape=(ne,nv))
    J=np.setdiff1d(np.arange(3*nv),fixed)
    P=kron(vstack([eye(nv,format='csr'),mid]),eye(3),format='csr')[I][:,J]
    fine=K[I][:,I].tocsr()
    PT=P.T.tocsr()
    lv0=coarse_lu(PT@fine@P,np.repeat(coords[:nv],3,axis=0)[J])
    D=1/fine.diagonal()
    def precond(x):return D*x+P@lv0(PT@x)
    v,flag=cg(fine,F[I],rtol=2e-10,atol=1e-10,M=LinearOperator(fine.shape,matvec=precond),maxiter=650)
    assert flag==0,flag
    return v

def solve(span,h,order=1,hold=False):
    mesh,vol=shape(span,h)
    a,b=intervals[span]
    el=ElementVector(ElementTetP2() if order==2 else ElementTetP1())
    basis=Basis(mesh,el,intorder=2)
    N=basis.N
    vmesh=float(basis.dx.sum())
    print(span,h,order,N,mesh.nelements,"volume bias",round(1-vmesh/vol,6),flush=True)
    K=asm(linear_elasticity(2*G*nu/(1-2*nu),G),basis).tocsr()
    fa=mesh.boundary_facets()
    x,y,z=basis.doflocs[:,::3]
    assert np.max(abs(basis.doflocs[:,1::3]-basis.doflocs[:,::3]))<1.e-10
    F=np.zeros(N)
    moments=[]
    ends=[]
    for sgn,Y in ((-1,a),(1,b)):
        face=fa[np.all(abs(mesh.p[2,mesh.facets[:,fa]]-Y)<1e-7,axis=0)]
        assert len(face)>10
        e=FacetBasis(mesh,el,facets=face,intorder=4)
        xx,yy,_=e.global_coordinates()
        X=np.average(xx,weights=e.dx);Z=np.average(yy,weights=e.dx)
        polar=(((xx-X)**2+(yy-Z)**2)*e.dx).sum()
        @LinearForm
        def couple(v,w):
            return ((w.x[0]-X)*v[1]-(w.x[1]-Z)*v[0])*sgn*T/polar
        vec=asm(couple,e)
        assert np.linalg.norm(vec.reshape(-1,3).sum(0))<1.e-8
        assert abs(x@vec[1::3]-y@vec[::3]-sgn*T)<1.e-7
        F+=vec
        ends.append(polar)
        moments.append(vec)
    coords=basis.doflocs[:,::3].T
    assert np.linalg.norm(np.cross(coords,F.reshape(-1,3)).sum(0))<1.e-7
    # Remove rigid modes only. The six reactions must all be zero.
    def nearest(pt):return 3*np.argmin(np.linalg.norm(coords[:mesh.nvertices]-pt,axis=1))
    i=nearest((0,-inner/2,a));j=nearest((0,-inner/2,b));l=nearest((od/2,0,a))
    fixed=np.array([i,i+1,i+2,j,j+1,l+1])
    I=np.setdiff1d(np.arange(N),fixed)
    u=np.zeros(N)
    if order==2 and "--direct" not in sys.argv:
        u[I]=galerkin_solver(mesh,coords,K,I,fixed,F)
    else:
        lu=coarse_lu(K[I][:,I],basis.doflocs[:,I].T)
        u[I]=lu(F[I])
    residual=np.max(np.abs(K@u-F))
    assert residual<1e-5, residual
    twist=F@u/T
    assert twist>0 and abs(twist-u@K@u/T)<1.e-9
    # Smooth reference concerns the same span, shear modulus and diameter.
    ref=T*(b-a)/(G*pi*(od**4-inner**4)/32)
    grad=basis.interpolate(u).grad
    eps=(grad+grad.swapaxes(0,1))/2
    dev=eps-np.eye(3)[:,:,None,None]*np.trace(eps,axis1=0,axis2=1)[None,None,:,:]/3
    vm=np.sqrt(6*G**2*(dev**2).sum((0,1))).mean(axis=1)
    # Keep the actual unscaled corner displacements and element-averaged values.
    if hold:
        np.savez_compressed(br/("torsion-G.npz" if slotted else "torsion12.npz" if alt else "torsion.npz"),xyz=mesh.p,conn=mesh.t,corner_disp=u[:mesh.nvertices*3].reshape(-1,3),
                            mrad=np.array([twist*1000]),von_mises_MPa=vm)
    print("twist",twist*1000,"smooth",ref*1000,"ratio",twist/ref,flush=True)
    return [span,a,b,b-a,h,order,mesh.nelements,N,vol,vmesh,100*(vmesh/vol-1),min(ends),residual,
            1000*twist,1000*ref,twist/ref,1/twist,np.percentile(vm,95),vm.max()]

spec=read("spec.json")["parts"]["S04"]
keys={r[0]:r[3:] for r in spec["keyways"]}
assert keys["K03"]==[-40,24.1] and keys["K02"]==[5,11.9]
intervals={"光轴":(-40.,5.),"内缘":(-28.05,-.85),"键中":(-40.,5.),"外缘":(-51.95,10.85),"闸侧":(-40.,64.)}

def main(preview):
    br.mkdir(exist_ok=True)
    gmsh.initialize()
    gmsh.option.setNumber("General.Terminal",0)
    data=[["截段","始z","终z","跨距mm","网格mm","阶次","四面体","自由度","实体mm3","网格mm3","体积偏差%","端截面极惯量mm4",
           "固定反力界N","扭转mrad每Nm","圆轴解析mrad每Nm","比值","刚度Nm每rad","单元等权P95_MPa","单元最大MPa"]]
    for span in ("键中","光轴","内缘","外缘","闸侧"):
        if slotted and span=="光轴":continue
        if alt and not slotted and span not in ("光轴","键中"):continue
        if preview and span not in ("光轴","键中"):continue
        for h,k in ([(2.,1),(1.8,2)] if preview else [(2.,1),(1.25,1),(1.8,2),(1.4,2),(1.1,2)]):
            result=solve(span,h,k,not preview and span=="键中" and h==1.1)
            data.append([v if isinstance(v,str) else int(v) if isinstance(v,(int,np.integer)) else round(float(v),10) for v in result])
            if not preview:save(resultName,data)
    gmsh.finalize()

if __name__=="__main__":main("--preview" in sys.argv)
