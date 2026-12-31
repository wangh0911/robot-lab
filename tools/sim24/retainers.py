"""BR12 alternate axial retention and collision evidence.
All retaining rings are maximum cylindrical space claims, not deformed hardware.
The thread core is displayed inside an assumed pilot hole. No tapped hole strength claim.
"""
from brparts import *
from pockets import lighten

X=(109.1,118.9,155.4,190.6,196.9,239.1)
ears=[(round(14.1*sin(a),6),round(14.1*cos(a),6)) for a in (0,2*pi/3,4*pi/3)]
def ring(OD,ID,t,u=0,v=0,z=0):
    return cut(cyl(OD,t,u,v,z),cyl(ID,t+2,u,v,z))
def fuse(a,b):
    op=BRepAlgoAPI_Fuse(a,b)
    assert op.IsDone()
    return op.Shape()
def keepers():
    # S02 outer locating ledge and removable retainer. S01 outer ring can move .20 each way.
    ret=ring(26.4,21.6,1.1)
    for x,y in ears:
        ret=fuse(ret,cyl(4.6,1.1,x,y))
        ret=cut(ret,cyl(2.2,3,x,y))
    recess=cut(ret,cyl(24.40,1.,0,0,.85))
    # In local coords, +z is away from the head; nominal 4.90 mm of engagement.
    m2=fuse(fuse(cyl(3.98,2,z=-1.55),cyl(2,1.10)),cyl(1.50,4.90,z=3.0))
    return dict(RB1=recess,RB2=ret,RM2=m2,RC1=ring(19,11.52,1),
                RW1=ring(15,12.10,.30),RW2=ring(14.2,12.08,1.02),
                RW3=ring(14.2,12.08,3.98),RW4=ring(16,12.10,1))
def stations():
    # name, x centre from centreplane, y offset, z offset, direction of local +z towards centre
    for x in X:yield 'RC1',x,0,0,1
    for key,ii in [('RW1',[109.8,118.2]),('RW2',[156.45,189.55]),('RW3',[165,181]),('RW4',[197.95,238.05])]:
        for x in ii:yield key,x,0,0,1
    for key,x,sign in [('RB1',163.55,1),('RB2',182.45,-1)]:
        yield key,x,0,0,sign
        for u,v in ears:yield 'RM2',x,v,u,sign

def versions(spec,pieces,write=False):
    base=read('spec.json')['parts']
    # Preserve all original key coordinates relative to the shoulder. Add 1.5 mm at the brake end only.
    d=spec['S04']
    d['keyways'][0][4]=6.70
    spec['K01']=k1=deepcopy(base['K01'])
    k1['size'][2]=6.60
    pieces['K01']=part_shape(k1)
    blank=ring(11.99,6,139.5,z=.75)
    for x in X:blank=cut(blank,ring(16,11.50,1.10,z=178-x))
    assert min(x-107.5-.55 for x in X)>=.8
    d['shape']=blank
    pieces['S04']=keys.machine('S04',d)
    # Cap seats are kept clear of the earlier shoulder plate relief pockets.
    spec['P09']=q=deepcopy(base['P09'])
    assert q['holes'][4][2]==14
    q['holes'][4][2]=21.6
    q['shape']=part_shape(q)
    for z in [-13,26]:q['shape']=cut(q['shape'],move(cyl(3.3,14),(z,21,0),'y')[0])
    q['shape']=lighten('P09',q,cut,box,cyl)
    # x = 157 is the outboard face of P09 on either arm, local z = -5.
    pieces['P09']=cut(q['shape'],cyl(24.40,1,13,0,-5.30))
    for key in ('S01','S02'):
        q=spec[key]
        for u,v in ears:
            q['holes'].append([13+u,v,1.60])
            pieces[key]=cut(pieces[key],cyl(1.60,9,u+13,v))
    # Integral lip at outer face of the locating bearing. Through hole remains Ø24 for 6 mm.
    pieces['S02']=fuse(pieces['S02'],ring(26,21.6,1,13,0,-3.50))
    if write:
        for key in ('P09','S01','S02','S04','K01'):
            s=pieces[key]
            back=export(prt/(key+'-G.step'),s,1)
            assert abs(volume(s)-volume(back))<1e-3
            detail(key,spec[key])
        for k,s in keepers().items():
            export(prt/(k+'.step'),s,1)
        save('BR/stations.csv',[['代号','距中面mm','y偏移mm','z偏移mm','正向朝内'],*[list(v) for v in stations()]])
        save('BR/grooves.csv',[['序号','距中面mm','轴左端起mm','局部z','槽径','槽宽','轴端余长','距最近键槽mm'],
             *[[i+1,x,R(x-107.5),R(178-x),11.50,1.10,R(min(x-107.5,247-x)-.55),
               R(min(abs(x-(178-z))-l/2-.55 for k,w,b,z,l in d['keyways']))]for i,x in enumerate(X)]])
def detail(k,d):
    if k!='S04':
        dxf(k,d,*d['size'],br,'BR12-G '+k+' REF ONLY / USE MATCHED SET')
        f=br/(k+'.dxf')
        doc=ezdxf.readfile(f)
        m=doc.modelspace()
        doc.layers.add("END_FACE_CHECK",color=6)
        L={'layer':'END_FACE_CHECK'}
        if k=='K01':caption='BR-12  /  K01 SHORTENED TO 6.60  /  MATCH S04-G'
        elif k=='P09':
            m.add_circle((13,0),12.20,dxfattribs=L)
            caption='OUTBOARD FACE RELIEF D24.40 DEPTH 0.20 AT (13,0)'
        else:
            caption='3 X D1.60 PILOT M2 REFERENCE ON D28.2'
            if k=='S02':
                for r in (10.8,13.):m.add_circle((13,0),r,dxfattribs=L)
                caption+=' / OUTBOARD LIP D26 D21.6 +1.0'
        m.add_text(caption,height=1.35,dxfattribs=L).set_placement((-47,-33))
        target=prt/(k+'-G.dxf')
        doc.saveas(target)
        f.unlink()
    else:
        target=prt/'S04-G.dxf'
        doc=ezdxf.new('R2010');doc.units=4
        m=doc.modelspace()
        for n,c in [('PROJ',7),('KEYS',4),('TEXT',3),('BORE',5),('GROOVES',6)]:doc.layers.add(n,color=c)
        def line(a,b,n='PROJ'):m.add_line(a,b,dxfattribs={'layer':n})
        def txt(x,y,string,h=1.5):m.add_text(string,height=h,dxfattribs={'layer':'TEXT'}).set_placement((x,y))
        def shape(c,z,u,v,n):
            m.add_lwpolyline([(c-u,z),(c+u,z),(c+u,v),(c-u,v)],close=True,dxfattribs={'layer':n})
        # Projection X from the brake end. The through-bore is a separate layer.
        edge=[(0,5.995)]
        for i,x in enumerate(X):
            c=x-107.5;u=.55
            edge.extend([(c-u,5.995),(c-u,5.75),(c+u,5.75),(c+u,5.995)])
            txt(c-1,8 if i%2==0 else 11,'G'+str(i+1))
        edge.append((139.5,5.995))
        m.add_lwpolyline(edge+[(x,-y) for x,y in reversed(edge)],close=True,dxfattribs={'layer':'PROJ'})
        for y in (-3,3):line((0,y),(139.5,y),'BORE')
        for k0,w,r,z,l in d['keyways']:
            c=178-z-107.5
            shape(c,r,l/2,5.995,'KEYS')
            txt(c-2,-10,k0)
        txt(0,23,'XL650 S04-G     /    BR-12    /    MM    /    REFERENCE - NO FABRICATION',2.4)
        txt(0,18,'D11.99 x L139.50  /  D6 THRU  /  6 GROOVES D11.50 x 1.10  /  DATUM BRAKE END',1.85)
        txt(0,-16,'GROOVE CENTRES    '+'    '.join('G%d  %.2f'%(j+1,x-107.5) for j,x in enumerate(X)))
        txt(0,-21,'KEYWAY CENTRES    '+'    '.join('%s  %.2f x %.2f'%(k0,178-z-107.5,l)for k0,w,r,z,l in d['keyways']))
        txt(0,-26,'SLOT WIDTH 3.00    FLOOR R4.195    FIT, RADII, COAXIALITY, HEAT TREATMENT AND LOAD OPEN')
        for r in (5.995,3):m.add_circle((152,0),r)
    doc.saveas(target)
    assert not ezdxf.readfile(target).audit().has_errors
if __name__=='__main__':
    spec=definitions()
    parts=make(spec)
    versions(spec,parts,True)
    print('shaft with grooves',round(volume(parts['S04']),6),flush=True)
