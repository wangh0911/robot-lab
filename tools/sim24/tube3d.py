"""P3 guide three-dimensional linear elasticity via circumferential harmonics.
Coordinates (axis x, radius r, theta). Half-length with x=0 mirror. Isotropic
thin-wall stock, no initial ovality, nodes connected across the whole tube.
Q1 tensor elements integrated at 2x2 Gauss points. Supports are mean n=1
constraints. Free x end, no contact stress rating of end caps or centre seat.
Run --preview for the coarsest grid. Units N, mm.
"""
from brgate import write,r,fp
import sys,time
from math import pi,cos,sin
from itertools import product
import numpy as np
from scipy import sparse as sp
from scipy.sparse.linalg import splu
def sheet(key,h,rows):write('damper/tube-'+key,h,rows)
R=4.995/2
E=190000.;nu=.3
mu=E/(2+2*nu);lam=nu*E/((1.+nu)*(1.-2*nu))
def axis(x):
    n=len(x)-1
    u=np.arange(n*2);i=np.repeat(u,2);j=np.repeat(np.arange(n),4)+np.tile([0,1],2*n)
    a=np.array([(1-1/np.sqrt(3))/2,(1+1/np.sqrt(3))/2])
    P=sp.csr_matrix((np.tile([1-a[0],a[0],1-a[1],a[1]],n),(i,j)),shape=(2*n,n+1))
    D=sp.csr_matrix((np.tile([-1,1],2*n)/np.repeat(np.diff(x),4),(i,j)),shape=P.shape)
    return P,D,np.repeat(np.diff(x)/2,2)
def setup(h,nr):
    # Quarter-mm or finer where shoes can touch. Include the supports exactly.
    x=np.unique(np.r_[np.linspace(0.,40.,int(40/(4*h))+1),
                       np.linspace(40,91,int(51/h)+1),92.75])
    radial=np.linspace(R-.72,R,nr+1)
    Px,Dx,Wx=axis(x);Pr,Dr,Wr=axis(radial)
    xyz=np.kron(Px@x,np.ones(len(Wr)));rad=np.tile(Pr@radial,len(Wx))
    weight=(np.kron(Wx,Wr)*rad)
    I=sp.kron(Px,Pr,format='csr')
    X=sp.kron(Dx,Pr,format='csr')
    Y=sp.kron(Px,Dr,format='csr')
    Q=sp.diags(1/rad)@I
    null=sp.csr_matrix(I.shape)
    g=lambda a,b,c:sp.hstack((a,b,c),format='csr')
    # Variables in each mode are radial cosine p, azimuthal sine q, axial
    # cosine w. Engineering shear in rt, tx, rx order, theta independent k.
    basis=[g(Y,null,null),g(Q,null,null),g(null,null,X),g(null,Y-Q,null),g(null,X,null),g(X,null,Y)]
    slope=[None,g(null,Q,null),None,g(-Q,null,null),g(null,null,-Q),None]
    def gram(A,B):return A.T@(sp.diags(weight)@B)
    K0=sp.csr_matrix((3*I.shape[1],)*2);K1=K0.copy();K2=K0.copy()
    for M,N,c in zip([*basis,sum(basis[:3])],[*slope,slope[1]],[2*mu]*3+[mu]*3+[lam]):
        K0+=gram(M,M)*c
        if N is not None:
            v=gram(N,M)
            K1+=(v+v.T)*c
            K2+=gram(N,N)*c
    N=len(x)*(nr+1)
    assert N==I.shape[1]
    # At x=0 axially fixed by reflection, n=1 transverse support average
    # integrates (p*cos^2 - q*sin^2) around the ring, applied at the OD.
    def control(xx):
        i=np.argmin(abs(x-xx))*(nr+1)+nr
        return sp.csr_matrix(([.5,-.5],([0,0],[i,i+N])),(1,3*N))
    return x,Px,Wx,K0,K1,K2,basis,slope,xyz,rad,control
def arc(n,degrees):
    # Pressure normal to the OD. Normalized by the transverse resultant.
    a,w=np.polynomial.legendre.leggauss(48)
    t=np.radians(degrees)*a
    v=w*(1-a**2)**2
    return (v@np.cos(n*t))/(v@np.cos(t))
def case_load(x,Px,Wx,nr,gap,width,direction,arm=96.):
    # Projection normal to each contact band. 12 mm block with the outside
    # edge of each band at +/-6. Moment as in tubeguide. The net force
    # includes an adverse tangential load. Both signs are tested.
    axis=gap/2+15
    pitch=12-width
    moment=arm*5+2.25*15
    p=[];N=len(x)*(nr+1)
    for s in (-1,1):
        center=axis+s*pitch/2
        q=Wx*np.clip(1-((Px@x-center)/(width/2))**2,0.,1.)**2
        assert q.sum()>0.
        z=np.zeros(N);z[nr::nr+1]=Px.T@q/q.sum()
        f=direction*2.75/2+s*moment/pitch
        assert abs(np.sum(z[nr::nr+1]*x)-center)<.002
        p.append(f*z)
    return p
def run(h,nr,H,degree,quick=False):
    t=time.time()
    x,Px,Wx,K0,K1,K2,base,slope,xi,rr,control=setup(h,nr)
    N=K0.shape[0]//3
    cases=list(product((66,96,128)if not quick else(66,128), (1.,2.,3.,4.),(-1,1)))
    edges=np.stack([case_load(x,Px,Wx,nr,*q)for q in cases])
    ncase=len(cases)
    force=edges.sum(axis=1).T
    comp=-abs(edges).sum(axis=1).T
    # Angular decomposition and symmetry. Solve all load vectors using
    # one sparse factorisation per harmonic. Average-centre support cases
    # follow from a unit reaction solved on the same geometry.
    tables={};saved={};xshift=[];reactions=[]
    for n in range(H+1):
        rhs=np.zeros((N*3,ncase))
        rhs[:N]=(force if n%2 else comp)*(arc(n,degree)/(pi if n else 2*pi))
        K=(K0+K1*n+K2*(n*n)).tocsc()
        keep=np.ones(N*3,bool);keep[2*N:2*N+nr+1]=False
        if n==0:keep[N:2*N]=False
        T=K[keep][:,keep]
        if n==1:
            G=sp.vstack((control(91),control(0))).tocsr()
            reactions0=[]
            # First find the free centre motion. No radial benefit if the
            # bush never closes. Then impose its actual displacement.
            for s in [1,2]:
                A=G[:s,keep]
                L=sp.bmat([[T,A.T],[A,None]],format='csc')
                U=np.zeros((3*N,ncase));constraints=np.zeros((s,ncase))
                if s==2:constraints[1]=np.clip(free,-.024,.024)
                Q=splu(L).solve(np.vstack([rhs[keep],constraints]))
                U[keep]=Q[:-s]
                if s==1:free=(G@U)[1];unguided=U.copy()
                else:
                    reactions=Q[-2:]*pi
                    assert np.max(abs(reactions.sum(0)-force.sum(0)))<2e-4
                    centre=(U[nr:N:nr+1]-U[N+nr:2*N:nr+1])/2
                    xshift=centre
                    omitted=(unguided[nr:N:nr+1]-unguided[N+nr:2*N:nr+1])/2
        else:
            U=np.zeros((N*3,ncase));U[keep]=splu(T.tocsc()).solve(rhs[keep])
        # Store only neighbourhoods of the moving blocks, eliminate
        # artificial point support peaks and irrelevant far fields.
        S=[q@U if v is None else (q+n*v)@U for q,v in zip(base,slope)]
        volumetric=lam*sum(S[:3])
        T6=np.stack([*(2*mu*a+volumetric for a in S[:3]),*(mu*a for a in S[3:])])
        for j,(gap,b,sign)in enumerate(cases):
            ids=np.flatnonzero(abs(xi-gap/2-15)<8.)
            if n==0:
                tables[j]=np.zeros((6,H+1,len(ids)))
                saved[j]=ids
            tables[j][:,n,:]=T6[:,ids,j]
    theta=np.linspace(0,pi,2*H+1)
    C=np.cos(theta[:,None]*np.arange(H+1))
    S=np.sin(theta[:,None]*np.arange(H+1))
    rows=[]
    for j,(gap,b,sign)in enumerate(cases):
        T=tables.pop(j)
        sx,sy,sz,a,b1,c=[(S if k in (3,4)else C)@T[k]for k in range(6)]
        vm=np.sqrt(((sx-sy)**2+(sy-sz)**2+(sz-sx)**2)*.5+3*(a*a+b1*b1+c*c))
        i,u=np.unravel_index(vm.argmax(),vm.shape);tag=saved[j][u]
        axis=gap/2+15;d=6-b/2
        def tilt(dis):
            return abs((np.interp(axis+d,x,dis)-np.interp(axis-d,x,dis))*.5/d)
        vals=[reactions[0,j],reactions[1,j],abs(xshift[:,j]).max(),tilt(xshift[:,j])*96,
              abs(omitted[:,j]).max(),tilt(omitted[:,j])*96,vm[i,u],np.percentile(vm,99.9),xi[tag],rr[tag],np.degrees(theta[i])]
        rows.append([h,nr,H,N*3,degree,gap,b,sign,*fp(vals)])
    print('guide 3D',h,nr,H,degree,'seconds',round(time.time()-t,1),'peak',max(q[14]for q in rows),flush=True)
    return rows
def main():
    quick='--preview'in sys.argv
    settings=[(.25,3,16,15)] if quick else [(.25,3,16,15),(.125,5,32,15),(.125,5,48,15),(.0625,7,48,15),(.125,5,48,10),(.125,5,48,25)]
    data=[]
    for step in settings:
        cells=run(*step,quick);data.extend(cells)
        if not quick:
            sheet('3d','轴向步长mm,壁厚分层,谐波阶数,每阶自由度,接触半角,开度,带宽,载荷符号,端反力N,中座半反力N,挠曲mm,指偏mm,失中座挠曲mm,失中座指偏mm,接触区峰值MPa,接触区P999,轴位置,半径,圆周角',data)
        print([(b,round(max(q[14]for q in cells if q[6]==b),2))for b in (1,2,3,4)],flush=True)
    if quick:return
    sums=[]
    for instance in settings:
        t=[q for q in data if [*q[:3],q[4]]==list(instance)]
        for w in (1,2,3,4):
            a=[q for q in t if q[6]==w]
            maxs=np.max([q[10:16] for q in a],axis=0)
            sums.append([*instance,w,len(a),*fp(maxs),r(min(1,130/maxs[4]))])
    sheet('3d-max','步长mm,分层,阶数,半角,接触带mm,组,挠曲mm,指偏mm,漏支承挠曲mm,漏支承指偏mm,应力MPa,单组合最高P999,按应力分担上限',sums)
if __name__=='__main__':main()
