"""BR-12S. Arm-side rest engages only at the wrist-working shoulder pose.
Geometry uses the two existing through-hole centres on each fixed support.
The pad assembly, nut and screw are envelopes. No clamping strength is credited here.
"""
import brinstall as B
from brinstall import *
from math import asin,degrees
from retainers import fuse,ring
S=br/"rest"
S.mkdir(exist_ok=True)
# u is along A01 towards the wrist, v its upward normal, w points inboard.
s=84/288
c=sqrt(1-s*s)
A=-degrees(asin(s))
loc=191.125
uv=lambda Y,Z:(Z*c-Y*s,Z*s+Y*c)
bolts=[uv(v,26) for v in (-20,20)]
edge=[(13.5,32.5),(25,32.5),(72,-12),(72,-24.54),(26,-24.54),(14,-3)]
def hardware():
    plate=section(edge,4.25)
    for u,v in bolts:plate=cut(plate,cyl(4.5,7,u,v))
    # Radiused backing to be studied separately. Projecting toe above the service bolts.
    plate=fuse(plate,box(24,9,11.75,60,-20.04,loc-(193.25+205)/2))
    # Seat accepts a replaceable 20 × 6 × 2 pad in a shallow pocket, retention unproven.
    plate=cut(plate,box(20.2,2,6.2,60,-15.04,loc-200))
    pad=box(20,2,6,60,-15.04,loc-200)
    # DIN912 M4x55. Shank from x138.25 to 193.25. Nut approximated by a cylindrical space claim.
    bolt=fuse(cyl(4,55),cyl(7.22,4,z=-29.5))
    nut=ring(8.35,4.05,5)
    return dict(RS1=plate,RS2=pad,RS3=bolt,RS4=nut)
def paired():
    from armforms import plate_alt
    ps=definitions()
    ps['A01']=plate_alt('bridged')
    src=read('spec.json')['parts']
    # Unloaded CAD flank values. Acceptance is measured at the drive output, not by this nominal fit.
    for key,h in (('K02',3.60),('K03',3.00)):
        q=deepcopy(src[key]);q['size'][:2]=[2.9995,h];ps[key]=q
    ps['K08']=deepcopy(src['K08']);ps['K08']['size'][0]=2.998
    ps['S06']=deepcopy(src['S06'])
    for k in ('S06','S10'):
        for pin in ps[k]['splitPins']:pin[2]=3.000
    for k,z in (('S10',7.935),('A02',7.335)):
        # keys.machine offsets each keyseat width by +0.012 mm
        ps[k]['keyseat'][1]=2.989
        ps[k]['keyseat'][3]=z
    return {k:ps[k] for k in ('K02','K03','K08','S10','A02','A01','S06')}
def write():
    kit=hardware()
    p=paired()
    note={'RS1':'BR-12S REST / FIGURE ONLY','RS2':'REST PAD / GRADE OPEN'}
    for k,q in p.items():
        kit[k]=axial(k,q)
        dxf(k,q,*q['size'],S,'BR12S '+k+' MATCHED / INSPECTION ONLY')
    for k,obj in kit.items():
        f=S/(k+'.step')
        assert abs(volume(export(f,obj,1))-volume(obj))<.005
    doc=ezdxf.new('R2010');doc.units=4;m=doc.modelspace()
    for name,num in [('PAD_POCKET',5),('MOUNT',4),('SIDE',3),('TEXT',1)]:doc.layers.add(name,color=num)
    m.add_lwpolyline(edge,close=True)
    for x,y in bolts:m.add_circle((x,y),2.25,dxfattribs={'layer':'MOUNT'})
    def poly(pts,name):m.add_lwpolyline(pts,close=True,dxfattribs={'layer':name})
    poly([(48,-24.54),(72,-24.54),(72,-15.54),(48,-15.54)],'SIDE')
    poly([(48,-32),(72,-32),(72,-43.75),(48,-43.75)],'SIDE')
    poly([(49.9,-35.65),(70.1,-35.65),(70.1,-41.85),(49.9,-41.85)],'PAD_POCKET')
    for j,t in enumerate(['BR-12S   RS1 / SOFTWARE REVIEW ONLY / MM / UV LOCAL',
             'WEB 4.25    2 X D4.50 / THROUGH    TOE PROJECTION 11.75',
             'PAD POCKET 20.20 X 6.20 DP0.50 / ROOT RADII AND FASTENER CHECK OPEN']):
        m.add_text(t,height=1.32,dxfattribs={'layer':'TEXT'}).set_placement((11,46-j*4))
    doc.saveas(S/'RS1.dxf')
    assert not ezdxf.readfile(S/'RS1.dxf').audit().has_errors
    print('rest',[(k,R(volume(o)))for k,o in kit.items()],flush=True)
    return kit

def attach(world,changed,kit):
    oldm=Counter()
    newm=Counter()
    take=[]
    adjust=paired()
    def scale(k):
        return .0027 if k in ('RS1','S10','A02','A01') else .0012 if k=='RS2'else .00785
    for j,(e,o)in enumerate(world):
        k=e['id']
        if k=='F04' and abs(e['mat'][11]-26)<.001:
            take.append(j);oldm['RS3']+=volume(o)*scale('F04')
        if k not in adjust:continue
        oldm[k]+=65 if k=='S06' else volume(o)*scale(k)
        Q=e['mat'].copy()
        if k=='K02':Q[7]+=.30
        obj=xform(kit[k],Q)
        newm[k]+=65 if k=='S06' else volume(obj)*scale(k)
        world[j]=(dict(e,mat=Q),obj)
        changed.add(e['tag'])
    assert len(take)==4
    for i in sorted(take,reverse=True):world.pop(i)
    def add(code,g,centre,a,i=0):
        _,mat=move(kit[code],centre,'x',a)
        mat[2]*=g
        tag=code+'-'+('L' if g==1 else 'R')+str(i+1)
        obj=xform(kit[code],mat)
        world.append((dict(id=code,tag=tag,mat=mat,joint='fixed',side=0),obj))
        newm[code]+=volume(obj)*scale(code)
        changed.add(tag)
    for sign in (-1,1):
        for k in ('RS1','RS2'):add(k,sign,(sign*loc,382,0),A)
        for i,y in enumerate((362,402)):
            add('RS3',sign,(165.75*sign,y,26),0,i)
            add('RS4',sign,(144.5*sign,y,26),0,i)
    assert len(world)==490
    return [[k,sum(e['id']==k for e,_ in world),R(oldm[k]),R(newm[k]),R(newm[k]-oldm[k]),'对换四根 F04'if k=='RS3'else '新计' if k.startswith('RS') else '原重占位' if k=='S06' else '替换'] for k in newm]

def gap(world):
    get=lambda k:next(o for e,o in world if e['tag']==k)
    data=[]
    for sign in (1,-1):
        suf='L'if sign==1 else'R'
        plate=get('RS1-'+suf+'1');pad=get('RS2-'+suf+'1')
        short=next(o for e,o in world if e['id']=='A01' and abs(e['mat'][3]-sign*200)<1e-5)
        for angle in [-.10,-.05,-.04,-.03,-.02,0,.01,.05,.1,.3,.8,1,3,10,30,45,65]:
            q=spin(short,(0,382,0),(1,0,0),-angle)
            dist=[]
            for item in (pad,plate):
                z=BRepExtrema_DistShapeShape(item,q);assert z.IsDone()
                dist.append(z.Value())
            crossing=intersection(pad,q)
            if angle>=0:assert min(dist)>.0399 and crossing<1.e-6
            if angle==-.1:assert crossing>0
            data.append([suf,angle,*map(R,dist),R(crossing),'虚拟压入' if crossing>1e-6 else '间隔'])
    return data
def saveassembly(world):
    allp=[o for e,o in world]+[sheath(c,c['d']) for c in lines().values()]
    obj=combined(allp)
    assert len(allp)==510
    loaded=export(S/'XL650-24RS.step',obj,len(allp))
    assert abs(volume(obj)-volume(loaded))<.025 and abs(bounds(loaded)[4]-bounds(loaded)[1]-650)<1e-3
    codes={x['id']for x in json.loads((site/'br12.mjs').read_text('utf8').removeprefix('export default '))['items']}
    codes.update(('RS1','RS2','RS3','RS4','F04','S09'))
    sel=[(e,o) for e,o in world if e['id'] in codes and e['mat'][3]>0]
    export(S/'BR12S.step',combined([o for _,o in sel]),len(sel))
    geometry={}
    for e,o in sel:
        if e['id'] in geometry:continue
        tr=gp_Trsf();tr.SetValues(*e['mat'])
        geometry[e['id']]=mesh(BRepBuilderAPI_Transform(o,tr.Inverted(),True).Shape())
    js('br12s',dict(parts=geometry,items=[dict(id=e['id'],tag=e['tag'],mat=e['mat']) for e,o in sel]))
    print('rest module',len(sel),flush=True)
def study(quick):
    kit=write()
    world,changed,main=B.install()
    extra=attach(world,changed,kit)
    if not quick:
        from brstock import inventory
        inventory(world,changed,main,extra,B.rows)
    distances=gap(world)
    print('added g',sum(x[4] for x in extra),'pairs',len(changed),distances[5],flush=True)
    a,b,w=B.checks(world,changed,cases()[:1] if quick else cases())
    if b:raise AssertionError(b[:4])
    assert min(r[4]for r in w)>=1.
    if quick:return
    for name,h,r in [
      ('rest/loads','代号,件数,改前g,改后g,净差g,说明',extra),
      ('rest/gap','侧,角度,到垫mm,到座mm,压入体积mm3,情形',distances),
      ('rest/contact','序号,肩角,腕伸,开度,偏航,俯仰,新精查对,有交叠记录',a),
      ('rest/routes','线,原下界mm,距变更件mm,最近体,保守下界mm',w)]:
        save('BR/'+name+'.csv',[h.split(','),*r])
    saveassembly(world)
if __name__=='__main__':
    if '--pieces'in sys.argv:write()
    else:study('--preview'in sys.argv)

