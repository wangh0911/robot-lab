"""BR-12 and the 40LE interface are a matched alternate. No vendor detail model.
The through-plate stack is a falsifiable assumption, not a drilling specification.
Use the original axial orientation for both arms, including the handed B04.
"""
from routing import *
from balance import read,save
from parts import dxf
from collections import Counter
from copy import deepcopy
import keys
br=out/'BR'
br.mkdir(exist_ok=True)
prt=br/'parts'
prt.mkdir(exist_ok=True)

def axial(k,d):
    shape=part_shape(d)
    if k=='B07':
        shape=BRepAlgoAPI_Common(shape,cyl(22.95,7)).Shape()
    d['shape']=shape
    return keys.machine(k,d)
def definitions():
    ps=read('spec.json')['parts']
    pick=['A01','S01','S02','S03','S04','S10','A02','B06','B04','B07','K05']
    new={k:deepcopy(ps[k])for k in pick}
    # 12x24x6 bearing. A01 only changes at the shoulder end.
    for k in ('S01','S02'):
        a=new[k]['holes'][4]
        assert a==[13,0,22]
        a[2]=24
    new['S03']['size']=[24,12,6]
    new['S04']['size']=[11.99,6,138]
    assert new['A01']['holes'][0]==[-144,0,10.05]
    new['A01']['holes'][0][2]=12.06
    for a in new['S04']['keyways']:a[2]+=1
    for k in ('S10','A02','B06'):
        new[k]['size'][1]=12.02
        for j in (2,3):new[k]['keyseat'][j]+=1
    # H is conservatively the depth from the rear face to the square recess.
    # K=14.50, H=10.0..10.2. Assume 4.10 active width with at least 0.10 nominal axial margin at Hmax.
    new['B04']['keyways'][1][3:]=[6.65,4.00]
    new['K05']['size'][2]=3.90
    new['B07']['size'][2]=4.10
    return new
def make(new,write=False):
    local={}
    for k,d in new.items():
        v=axial(k,d)
        assert BRepCheck_Analyzer(v).IsValid(),k
        local[k]=v
        if write:
            chk=export(prt/(k+'.step'),v,1)
            assert abs(volume(chk)-volume(v))<.001
            if k!='S03':
                note={'B07':'ADD D22.95 CORNER LIMIT','B06':'PITCH ONLY','S04':'THRU BORE D6', 'S10':'3X MATCH DRILL'}.get(k,'')
                dxf(k,d,*d['size'],prt,'BR12 '+k+' REF ONLY / '+note+' / T='+str(d['size'][2]))
    if write:
        # Chopped square is the intersection of a 22.95 disk and the 18.95 square.
        f=prt/'B07.dxf'
        doc=ezdxf.readfile(f);m=doc.modelspace()
        for item in list(m.query('LWPOLYLINE[layer=="0"]')):m.delete_entity(item)
        r=22.95/2;u=18.95/2;t=sqrt(r*r-u*u)
        for a in range(0,360,90):
            rot=lambda x,y:(x*cos(radians(a))-y*sin(radians(a)),x*sin(radians(a))+y*cos(radians(a)))
            m.add_line(rot(u,-t),rot(u,t))
            arc=degrees(atan2(t,u))
            m.add_arc((0,0),r,a+arc,a+90-arc)
        doc.saveas(f)
        assert not ezdxf.readfile(f).audit().has_errors
    return local

def series():
    # radial and axial keep-outs only. Do not machine the vendor brake.
    body=cut(cyl(56,14.5),cyl(16,20))
    # Local +z is towards the rear on the positive-x assembly.
    # Face at z=-7.25, bore to z=-2.95 i.e. H=10.20 from the rear.
    body=cut(body,cyl(28,6.3,0,0,-6.10))
    pos=[(round(25*sin(a),4),round(-25*cos(a),4)) for a in (0,2*pi/3,4*pi/3)]
    for u,v in pos:body=cut(body,cyl(3.4,20,u,v))
    rotor=cut(cyl(27.80,3.85),box(19,19,8))
    # Model the threaded portion as a pilot envelope. Heads and unthreaded part
    # use outer clearance and Ø3 respectively. No strength or thread claim.
    bolt=BRepAlgoAPI_Fuse(cyl(5.68,3,0,0,8.75),cyl(3,14.5)).Shape()
    bolt=BRepAlgoAPI_Fuse(bolt,cyl(2.40,3.5,0,0,-9)).Shape()
    return body,rotor,bolt,pos

if __name__=='__main__':
    new=definitions()
    local=make(new,True)
    body,rotor,bolt,pos=series()
    for k,s in [('B02-envelope',body),('rotor-envelope',rotor),('mount-envelope',bolt)]:
        export(prt/(k+'.step'),s,1)
    print('BR inspection references',[(k,round(volume(x),2)) for k,x in local.items()],flush=True)
