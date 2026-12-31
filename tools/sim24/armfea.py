"""In-plane A01 pair FE and flexibility at the wrist. Four fitted bolt holes fixed
at shoulder. A rigid wrist links the MEAN planar translations and rotation of
the two four-hole groups. Contact at the inboard plate only. No joint bending.
"""
from torsion import *
from lightFE import MeshTri,ElementTriP2,solver
from math import hypot
from scipy.sparse.linalg import splu
folder=br/"rest/arms"
def generate(h,ver):
    gmsh.clear()
    g=gmsh.model;g.add('A01')
    A=g.occ
    if ver=="original":name,vol=br/'parts/A01.step',16999.99
    else:
        name=folder/(ver+".step")
        with (folder/'versions.csv').open(encoding='utf-8-sig')as f:vol=float(next(r for r in csv.reader(f) if r[0]==ver)[2])
    (dim,tag),=A.importShapes(str(name))
    A.synchronize()
    assert dim==3 and abs(A.getMass(dim,tag)-vol)<.02
    face,=[j for i,j in g.getEntities(2) if g.getType(i,j)=='Plane'and A.getMass(i,j)>5000 and A.getCenterOfMass(i,j)[2]>.1]
    for n,v in [('General.NumThreads',1),('Mesh.MeshSizeMax',h),('Mesh.MeshSizeMin',.25*h),
                ('Mesh.MeshSizeFromPoints',0),('Mesh.MeshSizeFromCurvature',20),
                ('Mesh.MeshSizeExtendFromBoundary',0),('Mesh.MeshOnlyVisible',1)]:
        gmsh.option.setNumber(n,v)
    g.setVisibility(g.getEntities(),0,True)
    g.setVisibility([(2,face)],1,True);g.mesh.generate(2)
    tags,pts,_=g.mesh.getNodes()
    conn=g.mesh.getElementsByType(2,face)[1]
    idx=np.zeros(int(max(tags))+1,dtype=np.int64);idx[tags]=np.arange(len(tags))
    selected,remap=np.unique(idx[conn],return_inverse=True)
    return MeshTri(pts.reshape(-1,3)[selected,:2].T.copy(),remap.reshape(-1,3).T.copy())

def plate(h,ver):
    m=generate(h,ver)
    el=ElementVector(ElementTriP2())
    b=Basis(m,el,intorder=3)
    E=69000;nu=.33;t=3
    mu=E/(2*(1+nu));la=nu*E/(1-nu**2)
    K=t*asm(linear_elasticity(la,mu),b)
    edges=m.boundary_facets()
    u,v=m.p[:,m.facets[:,edges]]
    def holes(s):
        mask=np.zeros(len(edges),dtype=bool)
        for X in (136,152):
            for Y in (8,-8):
                on=np.all(abs(np.hypot(u-s*X,v-Y)-1.7)<1e-4,axis=0)
                assert sum(on)>=8
                mask|=on
        return edges[mask]
    S=solver(K,b.get_dofs(facets=holes(-1)).all())
    xy=b.doflocs[:,::2]
    def shape(facets,center=None):
        fb=FacetBasis(m,el,facets=facets,intorder=5)
        @LinearForm
        def width(z,w):
            if center is None:return z[0]
            half=10 if center==60 else 4
            return z[0]*np.maximum(0.,1-((w.x[0]+144-center)/half)**2)
        g=asm(width,fb)[::2]
        return g/g.sum()
    g=shape(holes(1))
    x,y=xy-(xy@g)[:,None]
    polar=(x*x+y*y)@g
    Q=np.zeros((b.N,3));Q[::2,0]=Q[1::2,1]=g
    Q[::2,2]=-y*g/polar;Q[1::2,2]=x*g/polar
    assert abs(x@Q[1::2,2]-y@Q[::2,2]-1)<1.e-6
    W=np.stack([S(f)[0] for f in Q.T],axis=1)
    C=Q.T@W
    assert np.max(abs(C-C.T))<1e-9 and np.min(np.linalg.eigvalsh(C))>0
    bottom=edges[np.all(abs(v+14)<1e-6,axis=0)]
    rows=[]
    for contact in (54,60,66):
        q=np.zeros(b.N)
        q[1::2]=shape(bottom,contact)
        u=(xy[0]+144)@q[1::2]
        assert abs(u-contact)<.12
        w,r=S(q)
        d=q@w;coupling=Q.T@w
        # Wrist end sees forces z and -z at equal mean displacements of the two plates.
        z=.5*np.linalg.solve(C,coupling)
        inner=w-W@z
        outer=W@z
        assert np.linalg.norm(Q.T@(inner-outer))<1.e-8
        hcc=q@inner
        assert 0<hcc<=d and abs(hcc-d+z@coupling)<1e-8
        f=K@inner-q+Q@z
        g=K@outer-Q@z
        err=np.linalg.norm((f+g+q).reshape(-1,2).sum(0))
        assert err<1.e-6
        # Elastic plate stress per unit static reaction; other simultaneous loads omitted.
        def stress(sol):
            grad=b.interpolate(sol).grad
            eps=(grad+grad.swapaxes(0,1))/2
            sig=2*mu*eps+la*np.eye(2)[:,:,None,None]*np.trace(eps,axis1=0,axis2=1)[None,None,:,:]
            vm=np.sqrt(np.maximum(0,1.5*(sig**2).sum((0,1))-.5*np.trace(sig,axis1=0,axis2=1)**2)).mean(axis=1)
            i=np.argsort(vm);area=np.abs(b.dx).sum(axis=1)[i]
            return np.interp(.99,np.cumsum(area)/area.sum(),vm[i]),max(vm)
        vi,pi1=stress(inner);vo,pi2=stress(outer)
        for slide in (0,109,218):
            a=84/288
            cc=math.sqrt(1-a*a)
            U=384*cc+(149+slide)*a
            V=384*a-(149+slide)*cc
            H=np.array([[1,0,-V],[0,1,U-288]])
            p=np.array([-V,U])
            Ctip=H@C@H.T/2
            cross=H@coupling/2
            # Shift from the root to the tangent at the point of support.
            G=Ctip-np.outer(cross,p/u)-np.outer(p/u,cross)+hcc*np.outer(p/u,p/u)
            assert np.min(np.linalg.eigvalsh(G))>0
            eig=lambda A:np.linalg.eigvalsh(A)[-1]
            ey=np.array([-a,cc])
            rows.append([h,m.nelements,b.N,contact,u,slide,2*eig(Ctip),eig(Ctip),d,hcc,*cross,eig(G),vi,pi1,vo,pi2,err,
                ey@Ctip@ey,ey@G@ey,Ctip[0,0],Ctip[0,1],Ctip[1,1],G[0,0],G[0,1],G[1,1]])
    print(h,m.nelements,max(r[7] for r in rows),max(r[12] for r in rows),max(r[14] for r in rows),flush=True)
    return rows
def main():
    gmsh.initialize()
    gmsh.option.setNumber('General.Terminal',0)
    data=[['网格mm','单片单元','单片自由度','接触中心mm','积分中心mm','伸腕mm','单片末端mm每N','双片末端mm每N','单片垫区mm每N','双片垫区mm每N',
           '垫力末端u','垫力末端v','双片相对托点mm每N','内片P99每N','内片峰值每N','外片P99每N','外片峰值每N','平衡残差N','双片竖向','托点相对竖向','C11','C12','C22','G11','G12','G22']]
    for ver in ('original','bridged','short','narrow','closed'):
        entries=data[:1]
        for h in (3.0,2.0,1.25,.85):
            for r in plate(h,ver):entries.append([v if isinstance(v,int) else round(float(v),10)for v in r])
        save('BR/rest/arm.csv' if ver=='original' else 'BR/rest/arms/'+ver+'.csv',entries)
    gmsh.finalize()
if __name__=='__main__':main()
