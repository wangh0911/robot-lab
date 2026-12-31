"""W35 research cartridge. Axisymmetric static finite element solver for a solenoid.
Unknown u=r*A_phi. Piecewise-linear triangular elements, SI units. Force from the
central difference of magnetic coenergy at constant ampere-turns. No vendor B/H data.
"""
from balance import *
from dataclasses import dataclass,replace
import numpy as np
from math import pi,sqrt,ceil,exp
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
MU=4*pi*1.e-7
@dataclass(frozen=True)
class Layout:
    H:float=11.0       # yoke length
    outer:float=7.75
    wall:float=.95
    p:float=3.70       # pole radius
    bore:float=1.6     # space for a return spring
    length:float=3.5   # armature
    ledge:float=1.65   # radial closure at front
    radial:float=.09
    cap:float=1.36
    setback:float=.18  # armature protrusion at closed end
    rem:float=.105
    stroke:float=1.10
    @property
    def tip(self):return self.length-self.setback+self.rem
    @property
    def coil(self):return self.p+.26,self.outer-self.wall-.14,self.ledge+.16,self.H-self.cap-.16
    @property
    def slot(self):
        x,X,z,Z=self.coil
        return (X-x)*(Z-z)
    @property
    def circumference(self):
        x,X,_,_=self.coil
        return pi*(X+x)
    def volume(self):
        ann=lambda a,b,z:pi*(a*a-b*b)*z
        return dict(yoke=ann(self.outer,self.outer-self.wall,self.H-self.cap)+ann(self.outer,self.bore,self.cap),
           lip=ann(self.outer-self.wall,self.p+self.radial,self.ledge),
           core=ann(self.p,self.bore,self.H-self.cap-self.tip),
           armature=ann(self.p,self.bore,self.length),
           winding=self.slot*self.circumference)
def grid(points,ds,N):
    out=[]
    for (a,b)in zip(points[:-1],points[1:]):
        if abs(a-b)<1e-6:continue
        n=ceil((b-a)/ds)
        if b-a<.23:n=max(n,N)
        out.extend(np.linspace(a,b,n,endpoint=False))
    return np.r_[out,points[-1]]
def mesh(cfg,gap,ds,far,nominal=None):
    x,X,z,Z=cfg.coil
    # Keep mesh topology fixed for both virtual displacements. Nodes morph with gap.
    f=cfg.tip-gap-cfg.length;b=cfg.tip-gap;cut=cfg.H-cfg.cap
    n=max(2,round(.46/ds))
    Rs=grid(sorted(set([0,cfg.bore,cfg.p,cfg.p+cfg.radial,x,X,cfg.outer-cfg.wall,cfg.outer])),ds,n)
    radius=np.r_[Rs,cfg.outer+np.geomspace(ds,far,round(5/ds))]
    points=[f,0,cfg.ledge,z,b,cfg.tip,Z,cut,cfg.H]
    assert all(l<r for l,r in zip(points,points[1:])),points
    reference=points.copy()
    if nominal is not None:
        for k in [0,4]:reference[k]+=gap-nominal
    axial=[]
    for i,(l,r) in enumerate(zip(points,points[1:])):
        n1=max(1,ceil((round(reference[i+1]-reference[i],8))/ds-.5))
        if i==4:n1=max(n,n1)
        axial.extend(np.linspace(l,r,n1,endpoint=False))
    outer=np.geomspace(ds,far,round(5/ds))
    heights=np.r_[f-outer[::-1],axial,cfg.H,cfg.H+outer]
    rr,zz=np.meshgrid(radius,heights)
    nr=len(radius)
    a=np.arange(rr.size,dtype=np.int32).reshape(rr.shape)[:-1,:-1].ravel()
    tri=np.vstack([np.stack([a,a+1,a+nr],1),np.stack([a+nr+1,a+nr,a+1],1)])
    border=np.ones(rr.shape,bool);border[1:-1,1:-1]=False
    free=np.where(~border.ravel())[0]
    R=rr.ravel()[tri];Zs=zz.ravel()[tri]
    r=R.mean(1);s=Zs.mean(1)
    winding=(r>x)&(r<X)&(s>z)&(s<Z)
    iron=((r>cfg.bore)&(r<cfg.p)&(((s>f)&(s<b))|((s>cfg.tip)&(s<cfg.H))))|(
          (r<cfg.outer)&(( (r>cfg.outer-cfg.wall)&(s>0)&(s<cfg.H))|
           ((r>cfg.bore)&(s>cut)&(s<cfg.H))|((r>cfg.p+cfg.radial)&(s>0)&(s<cfg.ledge))))
    assert not (iron&winding).any()
    R*=.001;Zs*=.001;r*=.001
    det=(R[:,1]-R[:,0])*(Zs[:,2]-Zs[:,0])-(R[:,2]-R[:,0])*(Zs[:,1]-Zs[:,0])
    assert np.all(det>0)
    area=det/2
    assert abs(area[winding].sum()*1e6-cfg.slot)<1e-4
    B=np.stack([R[:,[1,2,0]]-R[:,[2,0,1]],Zs[:,[1,2,0]]-Zs[:,[2,0,1]]],1)/(r*det)[:,None,None]
    # B_r=-1/r du/dz, B_z=1/r du/dr
    return rr,zz,tri,free,winding,iron,B,area,r
def solve(c,gap,NI,ds=.35,mur=800,sat=1.55,far=38,capture=False,nominal=None,source=None):
    rr,zz,tri,free,winding,iron,B,area,r=mesh(c,gap,ds,far,nominal)
    V=2*pi*r*area
    J=NI*1e6/c.slot
    rhs=np.bincount(tri.ravel(),weights=np.repeat((2*pi/3)*area*winding*J,3),minlength=rr.size)
    if source is not None:
        rhs=source(rr,zz,NI)
        assert abs(rhs.sum()/(2*pi)-NI)<1.e-6
    i=np.repeat(tri,3,axis=1).ravel();j=np.tile(tri,(1,3)).ravel()
    stiff=np.einsum('tij,tik,t->tjk',B,B,V/MU)
    inv=np.where(iron,1/mur,1.)
    u=np.zeros(rr.size)
    def energy(u):
        b=np.einsum('tij,tj->ti',B,u[tri])
        mag=np.sqrt((b*b).sum(axis=1))
        over=np.maximum(mag-sat,0)
        value=rhs@u-np.sum(V*(inv*mag**2+(1-inv)*over**2))/(2*MU)
        return b,mag,over,value
    # Active-set Newton with backtracking on total magnetic potential.
    b,m,o,co=energy(u)
    for k in range(40):
        alpha=inv+(1-inv)*o/np.maximum(m,1.e-20)
        prod=np.einsum('tij,ti->tj',B,b)
        forces=prod*(alpha*V/MU)[:,None]
        g=rhs-np.bincount(tri.ravel(),weights=forces.ravel(),minlength=rr.size)
        residual=np.linalg.norm(g[free])/np.linalg.norm(rhs[free])
        if residual<1.e-7:break
        entries=stiff*alpha[:,None,None]
        idx=np.flatnonzero((o>0)&iron)
        if len(idx):
            h=(1-1/mur)*sat*V[idx]/(MU*m[idx]**3)
            entries[idx]+=np.einsum('ti,tj,t->tij',prod[idx],prod[idx],h)
        K=coo_matrix((entries.ravel(),(i,j)),shape=(rr.size,rr.size)).tocsc()
        step=np.zeros_like(u)
        step[free]=spsolve(K[free,:][:,free],g[free])
        expect=g@step
        for it in range(32):
            v=u+step*2.**(-it)
            bb,mm,oo,energy2=energy(v)
            if energy2>=co+1.e-5*expect*2.**(-it)-1.e-14:
                u,b,m,o,co=v,bb,mm,oo,energy2;break
        else:raise ValueError(('line search',gap,NI,residual))
    else:raise ValueError(('nonconvergence',gap,NI,residual))
    v={'co':float(co),'flux':float(rhs@u/NI),'res':float(residual),'nodes':rr.size,'iterations':k,'induction':float(m[iron].max())}
    if capture:v.update(rr=rr,zz=zz,u=u.reshape(rr.shape),tri=tri,B=m,iron=iron,coil=winding)
    return v
def force(c,gap,NI,ds=.35,mur=800,sat=1.55,far=38,delta=.01,source=None):
    step=min(gap*.08,delta)
    kw=(ds,mur,sat,far)
    a=solve(c,gap-step,NI,*kw,nominal=gap,source=source);b=solve(c,gap+step,NI,*kw,nominal=gap,source=source)
    assert a['nodes']==b['nodes'],('change mesh',ds,gap,a['nodes'],b['nodes'])
    return dict(gap=gap,NI=NI,nodes=a['nodes'],force=(a['co']-b['co'])/(.002*step),
      flux=(a['flux']+b['flux'])*.5,peak=max(a['induction'],b['induction']),
      residual=max(a['res'],b['res']),iterations=max(a['iterations'],b['iterations']))
if __name__=='__main__':
 c=Layout()
 print('Volume',c.volume(),c.slot)
 for gap,NI in [(1.205,600),(.105,140),(.7,600),(1.205,750)]:print(force(c,gap,NI),flush=True)
