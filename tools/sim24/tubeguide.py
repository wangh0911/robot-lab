"""P3 tubular gripper guides. Linear bending lines, 2D ring proof proxy,
wear and motion. Screening targets only, no unmeasured material acceptance.
N, mm, MPa. Reproducible offline with the SIM19 Python environment.
"""
from brgate import read,write,fp,r
from math import pi,tan,radians,cos,sin,sqrt,ceil,atan
from itertools import product
import numpy as np
def sheet(k,h,rows):write('damper/tube-'+k,h,rows)
def bending(D,t,E,gap,arm,share,width,middle,sign,sub=4):
    # A single rail, opposed end blocks at -91/+91. A unilateral centre
    # contact is included only after the specified radial clearance closes.
    d=max(0,D-2*t)
    J=pi*(D**4-d**4)/64
    a=gap/2+15
    key=[-91,-a-width/2,-a+width/2,0,a-width/2,a+width/2,91]
    X=np.r_[np.array([np.linspace(i,j,sub,endpoint=False)for i,j in zip(key,key[1:])]).ravel(),91.]
    N=len(X)
    K=np.zeros((N*2,N*2));F=np.zeros(2*N)
    for j,l in enumerate(np.diff(X)):
        z=slice(j*2,j*2+4)
        K[z,z]+=E*J/l**3*np.array([[12.,6*l,-12.,6*l],[6*l,4*l*l,-6*l,2*l*l],
                                   [-12.,-6*l,12.,-6*l],[6*l,2*l*l,-6*l,4*l*l]])
    # Grip 5 N, tangential reaction capped at 2.25 N per jaw. Add eccentric
    # moment of the pad (15 mm) and 0.5 N adverse slider weight projection.
    M=share*(5.*arm+2.25*15);q=share*2.75
    for s,j in [(-1,sub),(1,4*sub)]:
        F[2*j]+=sign*q/2-s*M/width
        F[2*(j+sub)]+=sign*q/2+s*M/width
    fixed=[0,2*N-2]
    u=np.zeros_like(F)
    def solve():
        free=np.setdiff1d(np.arange(len(u)),fixed)
        u[free]=np.linalg.solve(K[np.ix_(free,free)],(F-K[:,fixed]@u[fixed])[free])
    solve()
    c=6*sub
    if middle>=0 and abs(u[c])>middle:
        fixed.append(c)
        u[c]=np.copysign(middle,u[c])
        solve()
    R=K@u-F
    assert abs(R[::2].sum()+2*sign*q)<2e-5
    # Curvature at each element end. No distributed load, so stress extrema
    # occur at nodes and the relative displacement of the two contact lines
    # gives a better pad tilt than a single tangent.
    vec=u.reshape(-1,2)
    h=np.diff(X)
    t0=vec[:-1,1];t1=vec[1:,1];slope=np.diff(vec[:,0])/h
    k=np.r_[(6*slope-4*t0-2*t1)/h,(2*t0+4*t1-6*slope)/h]
    alpha=abs((u[10*sub]-u[8*sub])/width)
    # Cubic Hermite extrema for deflection, sampled at 17 points/interval.
    tt=np.linspace(0,1,17)[:,None]
    displacement=vec[:-1,0]+h*(tt*t0+tt**2*(3*slope-2*t0-t1)+tt**3*(t0+t1-2*slope))
    return np.array([J,abs(F).max(),abs(R[::2]).max(),abs(R[c]),abs(displacement).max(),
          abs(k).max()*E*D/2,alpha*1e3,arm*alpha])
def beams():
    rows=[];peaks=[];raw={}
    for name,D,t,E in [('原实心',5.,2.5,200000),('名义管',5.,.8,195000),('下差管',4.995,.72,190000)]:
        for gap,arm,share,width,middle,sign in product((66,76,86,96,106,116,128),(36,66,96),(.5,.75,1.),(8.,10.),(-1.,.024,0.),(-1,1)):
            z=bending(D,t,E,gap,arm,share,width,middle,sign)
            rows.append([name,D,t,E,gap,arm,share,width,middle,sign,*fp(z)])
            if gap in (66,128)and arm==96 and share==1 and width==8:
                z2=bending(D,t,E,gap,arm,share,width,middle,sign,8)
                assert np.max(abs(z2[[5,6,7]]-z[[5,6,7]]))<1.e-5
        for share in (.5,.75,1.):
            for typ in ('双跨','漏支承'):
                sub=[v for v in rows if v[0]==name and v[6]==share and (v[8]<0)==(typ=='漏支承')]
                peak=np.max(np.array([v[10:]for v in sub]),axis=0)
                peaks.append([name,share,typ,len(sub),*fp(peak)])
                raw[name,share,typ]=peak
    fields='惯性矩mm4,端部接触N,峰支反力N,中座反力N,峰挠度mm,弯应力MPa,指倾角mrad,指端偏移mm'
    sheet('beam','配置,外径mm,壁mm,E,开度mm,力臂mm,单杆分担,接触跨mm,中座径隙mm,横载方向,'+fields,rows)
    sheet('bend','配置,分担,支承,组合,'+fields,peaks)
    print('beam',len(rows),peaks[-2:],flush=True)
    return raw
def crush(D,t,n,E=190000.,nu=.30):
    """2D diametric proof screen, unit N on a 1 mm strip. Two symmetry
    planes. Smooth projected traction over a +/-15 degree contact arc.
    Independent of the beam. Ignore axial load diffusion, ovality and seam.
    """
    from skfem import MeshTri,Basis,FacetBasis,ElementVector,ElementTriP2,asm,LinearForm,solve,condense
    from skfem.models.elasticity import linear_elasticity
    rr=D/2
    a=MeshTri.init_tensor(np.linspace(rr-t,rr,n//6+1),np.linspace(0,pi/2,n+1))
    radius,angle=a.p
    m=MeshTri(np.ascontiguousarray([radius*np.cos(angle),radius*np.sin(angle)]),a.t)
    elem=ElementVector(ElementTriP2())
    b=Basis(m,elem,intorder=4)
    la=nu*E/(1.-nu**2);mu=E/(2+2*nu)
    K=asm(linear_elasticity(la,mu),b)
    wall=m.boundary_facets()
    w=wall[(abs(radius[m.facets[:,wall]]-rr)<1e-7).all(axis=0)]
    assert len(w)==n
    @LinearForm
    def load(v,c):
        f=np.clip(1-(c.x[0]/rr/sin(pi/12))**2,0,1)**2
        return -v[1]*f
    q=asm(load,FacetBasis(m,elem,facets=w,intorder=6))
    q/=(-2*q[1::2].sum())
    fixed=np.r_[np.where(abs(b.doflocs[0,::2])<1e-7)[0]*2,np.where(abs(b.doflocs[1,1::2])<1e-7)[0]*2+1]
    z=solve(*condense(K,q,D=fixed))
    assert abs((K@z-q)[1::2].sum()-.5)<1e-6
    g=b.interpolate(z).grad
    ex=g[0,0];ey=g[1,1];xy=mu*(g[1,0]+g[0,1])
    sx=2*mu*ex+la*(ex+ey);sy=2*mu*ey+la*(ex+ey)
    vm=np.sqrt(sx**2-sx*sy+sy**2+3*xy**2)
    return [n,len(m.t.T)*4,b.N*4,float(vm.max()),float(-2*z[1::2].min())]
def rings(raw):
    fe=[];combined=[]
    for label,D,t in [('名义管',5.,.8),('下差管',4.995,.72)]:
        for n in [24,48,96,192]:
            result=crush(D,t,n)
            fe.append([label,t,*fp(result)])
        for j in (5,6):
            assert abs(fe[-1][j]/fe[-2][j]-1)<.015
        stress,dy=fe[-1][-2:]
        for share,typ,b in product((.5,.75,1.),('双跨','漏支承'),(.5,1.,1.5,2.,3.,4.)):
            _,F,_,_,disp,sb,_,dx=raw[label,share,typ]
            bound=stress*F/b+sb
            pan=dy*F/b
            reasons=[]
            if bound>130:reasons.append('强度')
            if pan>.025:reasons.append('椭圆化')
            if disp>.10:reasons.append('挠曲')
            if dx>.25:reasons.append('偏移')
            combined.append([label,share,typ,b,*fp([F,sb,stress*F/b,bound,pan,dx,disp]),'/'.join(reasons) or '筛查内'])
    sheet('ring','规格,壁厚,四分之一圆分段,全环等效单元,四倍自由度,单位MPa,单位直径变形mm',fe)
    sheet('crush','规格,分担,支承,轴向接触宽mm,接触N,梁弯应力,压环等效MPa,相加MPa,压扁mm,指偏mm,挠曲mm,筛查',combined)
    print('crush',fe[-1],combined[-12:-6],flush=True)
    return combined
if __name__=='__main__':
    raw=beams()
    ringdata=rings(raw)

