"""Lighter H05/H06 concept: sheet-built ABS body with PC lens flat, rebates,
front rails, face supports and replaceable pivot inserts. Review-only geometry."""
from brd import *
def skin(t=.8,pc=1.2):
    # x ±124, y ±44, back z -53, front flange +53. Nominal z of display 58.
    wall=cut(box(248,88,106),box(248-2*t,88-2*t,106-2*t))
    # Leave a continuous 14 x 10 outer front rebate, perforated centre for camera loom.
    for x,w in ((-82,54),(-32,40),(32,40),(82,54)):
        wall=cut(wall,box(w,63,4,x,0,53))
    for x in (-51,0,51):wall=cut(wall,cyl(10,4,x,0,53))
    # Through openings for separate flanged bearing inserts.
    wall=cut(wall,axle(18.10,260))
    proj=5-pc
    for y in (-34,34):wall=fuse(wall,box(224,2.4,proj,0,y,53+proj/2))
    for x in (-111,-54,54,111):wall=fuse(wall,box(1.6,65.6,proj,x,0,53+proj/2))
    wall=fuse(wall,ring(16,12,proj,0,0,53+proj/2))
    # End supports independent and accounted separately. All interfaces still need detailing.
    boss=fuse(ring(18,12.1,t),ring(22,12.1,5.2,z=t/2+2.6))
    screen=cut(box(230,76,pc),cyl(10.5,pc+3))
    # The pivot enters the sleeve by 5.0. Joint retention is not implied.
    pin=cyl(12,26)
    return dict(H05=wall,H06=screen,H04=pin,HL1=boss)
def face(world):
    kit=skin()
    changed=set()
    for j,(e,o) in enumerate(world):
        k=e['id']
        if k not in ('H04','H05','H06'):continue
        q=e['mat'].copy()
        changed.add(e['tag'])
        if k=='H04':q[3]-=2.5*(1 if q[3]>0 else -1)
        if k=='H06':q[11]=57.4
        world[j]=(dict(e,mat=q),B.xform(kit[k],q))
        if k=='H05':
            for s in (1,-1):
                _,p=move(kit['HL1'],(123.6*s,535,0),'x')
                p[2]*=s
                tag='HL1-'+('L' if s==1 else 'R')
                world.append((dict(e,id='HL1',tag=tag,mat=p),B.xform(kit['HL1'],p)))
                changed.add(tag)
    return changed,kit
def skin_mass(world,changed):
    prior={q[0]:q for q in B.rows('BR/rest/inventory')}
    q=[]
    for e,o in world:
        k=e['id'];tag=e['tag']
        if tag not in changed:continue
        prop=GProp_GProps();BRepGProp.VolumeProperties_s(o,prop)
        v=prop.Mass()
        old=float(prior[tag][2])if tag in prior else 0
        g=dict(H04=.00785,H05=.00105,H06=.00120,HL1=.00142)[k]*v
        q.append([tag,k,e['side'],old,g,g-old,*prop.CentreOfMass().Coord(),v])
    q.append(['HL2-1','HL2',0,0.,8.,8.,0.,535.,0.,0.])
    return q
if __name__=='__main__':
    for k,o in skin().items():
        print(k,volume(o),bounds(o),flush=True)
        export(D/(k+'.step'),o,1)
