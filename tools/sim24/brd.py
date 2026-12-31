"""BR-12D damper study on the complete RS. Nominal assembly envelopes.
No vendor CAD. Measured axial shoulder datum, handedness, runout and radii are open.
The 12T pinion drives a shifted 15T idealised gear. It does not drive the latch.
"""
import rest as R
import brinstall as B
from rest import *
from brpinion import outline,span
from brstock import BRepGProp,GProp_GProps
import loom
from math import sqrt
D=br/'damper'
D.mkdir(exist_ok=True)
Z=sqrt(288**2-84**2)+8
Y=378.
# Local u -> global z, v -> global y. Fasteners and nuts are radial keep-outs.
feet=[(-7.,11.75),(-10.7,-8.25)]
def axle(d,h,x=0,y=0,z=0):
    return move(cyl(d,h),(x,y,z),'x')[0]
def solid(a,b):return fuse(a,b)
def parts(high):
    # Front plane at x236.50. Nominal x257 outer plane. Provisional flange position.
    top=cyl(28,11.5,span,0,-16.75)
    top=fuse(top,cyl(25,5.0,span,0,-9.))
    for sign in (-1,1):
        top=fuse(top,box(7,7,2,span,sign*14.5,-11))
        top=fuse(top,cyl(7,2,span,sign*18,-11))
        top=cut(top,cyl(3.1,4,span,sign*18,-11))
    top=fuse(top,cyl(5,1.5,span,0,-6.75))
    # Work corridor in the sweep has guaranteed radial overlap only for the mating gears.
    # Substitute separate pitch circles there; certify ideal flank locations independently.
    def gear(n):
        return section(outline(n,10),4) if high else cyl(2*span*n/27-.025,4)
    driven=move(gear(15),(span,0,-4))[0]
    pinion=cut(gear(12),cyl(5.015,6))
    pinion=cut(pinion,axle(1.5,22))
    # Bracket x242.5..244.5, with ±18 mm ears.
    plate=section([(-14.5,-15),(-14.5,15),(6,21.75),(18,21.75),(30,10),(30,-10),(18,-21.75),(6,-21.75)],2)
    plate=cut(plate,cyl(25.3,5,span,0))
    for u,v in feet:plate=cut(plate,cyl(2.65,5,u,v))
    for y in (-18,18):plate=cut(plate,cyl(3.15,5,span,y))
    # Shoulder Ø25 passes the support, flange contacts its outside face.
    # D09/D10 contain only screw clearance claims. Threaded engagement is open.
    bolt=fuse(cyl(2.45,14),cyl(4.5,2.5,z=-8.25))
    screw=fuse(cyl(2.95,8),cyl(5.5,3,z=5.5))
    return dict(D01=pinion,D02=driven,D03=top,D04=plate,D05=ring(5,2.6,8),
                D06=bolt,D07=ring(5.7,2.55,2.3),D08=cyl(1.49,9.50),D09=screw,
                D10=ring(6.4,3.05,2.4),D11=cyl(1.49,13.8))

def build_d(world,high=False):
    pack=parts(high)
    changed=set()
    # Shapes used in the installed positions. Register a common local origin for Web views.
    entries=[]
    def swap(j,e,obj):
        world[j]=(e,obj);changed.add(e['tag'])
    for j,(e,o) in enumerate(world):
        k=e['id'];s=e['side']
        if k=='W34':
            # D11 bridges W41 to W34. D08 bridges W34 to the 12-tooth gear.
            p=axle(4.99,40.45,220.225*s,Y,Z)
            for x in ((209 if s==1 else -227),s*238.5):
                p=cut(p,cyl(1.5,18,x,Y,Z))
            swap(j,e,p)
        elif k=='W41':
            swap(j,e,cut(o,cyl(1.5,18,e['mat'][3],Y,Z)))
        elif k=='W31'and abs(e['mat'][3])>230:
            for u,v in feet:o=cut(o,axle(2.65,3,s*233.75,Y+v,Z+u))
            swap(j,e,o)
    for s in (-1,1):
        ref=next(e for e,o in world if e['id']=='W34'and e['side']==s)
        def ad(k,x,u=0,v=0,i=0,ax='x'):
            _,mt=move(pack[k],(s*x,Y+v,Z+u),ax)
            if ax=='x':mt[2]*=s
            tag=k+'-'+('L'if s==1 else 'R')+str(i+1)
            entries.append((dict(ref,id=k,tag=tag,mat=mt),B.xform(pack[k],mt)))
            changed.add(tag)
        ad('D01',238.5)
        ad('D02',234.5)
        ad('D03',234.5)
        ad('D04',243.5)
        ad('D08',238.5,ax='z')
        ad('D11',209 if s==1 else 227,ax='z')
        for i,(u,v)in enumerate(feet):
            ad('D05',238.5,u,v,i)
            ad('D06',237.5,u,v,i)
            ad('D07',231.85,u,v,i)
            ad('D09',246.5,span,(-18,18)[i],i)
            ad('D10',247.7,span,(-18,18)[i],i)
    world.extend(entries)
    return changed,pack

def base():
    world,ch,main=B.install()
    pack=hardware()
    for k,q in paired().items():pack[k]=axial(k,q)
    extra=attach(world,ch,pack)
    return world
def changed_pose(e,obj,a,d,g,p,t):
    k=e['id']
    if k in ('D01','D08','D11','W34','D02') and d:
        pivot=Z+span if k=='D02' else Z
        obj=spin(obj,(0,Y,pivot),(1,0,0),(-1 if k!='D02' else .8)*degrees(d/8))
        return spin(obj,(0,382,0),(1,0,0),-a),('damper',a,d)
    return pose(e,obj,a,d,g,p,t)
def mass(world,changed):
    prior={q[0]:q for q in B.rows('BR/rest/inventory')}
    density=dict(W31=.0027,W34=.00785,W41=.0027,D01=.0027,D02=0,D03=0,D04=.0027,D05=.0027,D06=.00785,
                 D07=.00785,D08=.00785,D09=.00785,D10=.00785,D11=.00785)
    data=[]
    for e,o in world:
        tag=e['tag']
        if tag not in changed:continue
        k=e['id']
        p=GProp_GProps();BRepGProp.VolumeProperties_s(o,p)
        v=p.Mass()
        old=float(prior[tag][2])if tag in prior else 0
        g={'D02':1.,'D03':14.}.get(k,v*density[k])
        data.append([tag,k,e['side'],old,g,g-old,*p.CentreOfMass().Coord(),v])
    return data
def inspect(world,ch,states):
    # Every earlier RS clearance remains applicable to unchanged obstacles.
    original=loom.pose
    try:
        loom.pose=changed_pose
        c,err,w=B.checks(world,ch,states)
    finally:loom.pose=original
    prev={r[0]:float(r[4])for r in B.rows('BR/rest/routes')}
    for q in w:q[4]=min(prev[q[0]],q[4])
    if err:
        print('reject',err[:8],flush=True)
        raise ValueError(len(err))
    return c,w
def demo():
    world=base()
    for detail in (False,True):
        work=list(world);ch,kit=build_d(work,detail)
        print('mass',sum(q[5] for q in mass(work,ch)),len(ch),flush=True)
        if not detail:inspect(work,ch,[cases()[i] for i in [0,23,49,147,432]])
        else:
            # Direct home geometry contact, including both involute outlines.
            for j,(e,s) in enumerate(work):
                if e['id']!='D01':continue
                other=next(o for h,o in work if h['id']=='D02' and h['side']==e['side'])
                assert intersection(s,other)<1.e-6
if __name__=='__main__' and '--demo'in sys.argv:demo()
