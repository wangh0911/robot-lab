"""24D-R6/P test fit only. Independent 48-pocket arrest path is retained.
OTLP6-500A outer envelope, axial dogs and pin seat inferred from catalogue.
No internal spring model, supplier CAD, final fastening or torque certification.
All units mm. Axial distances measured from the robot's mid-plane.
"""
import brbuild6 as r6
from brbuild6 import *
from brplay import gear,fp
import brd
from math import pi,sqrt
import brgate
A=D/'pilotP'
A.mkdir(exist_ok=True)
travel=16.75
def ann(lo,hi,dia,inside=0):
    v=cyl(dia,hi-lo,z=(hi+lo)/2)
    return cut(v,cyl(inside,hi-lo+1,z=(hi+lo)/2)) if inside else v
def layout(detail,s):
    # First stage is a single machined shaft. The Ø4.99 passes the original ears.
    # Insert it from outside, before the cross pins. Do not pass Ø6 through Ø5.
    shaft=ann(200,235.95,4.99)
    shaft=fuse(shaft,ann(235.95,237,8))
    shaft=fuse(shaft,ann(237,255.45,5.990))
    x=209 if s==1 else 227
    shaft=cut(shaft,axle(1.5,18,0,0,x))
    shaft=cut(shaft,axle(2.001,14,0,0,239.0))
    shaft=cut(shaft,ann(249.57,250.01,6.4,5.6))
    shaft=cut(shaft,ann(249.95,255.8,2.02))
    # Pin envelope. No assumption that a default issue pin fills the slot.
    pin=axle(2.,10.,0,0,239.)
    # Input slot parameters and output flats are assumed selected dimensions.
    clutch=ann(237.40,249.40,14,6.10)
    clutch=cut(clutch,box(10.60,2.003,3.4,0,0,238.8))
    for sign in (-1,1):clutch=fuse(clutch,box(2.55,2.9,2.4,5.425*sign,0,250.60))
    # Two tabs of the clutch case engage the pinion. A plain bore provides
    # pilot support, not torque. Independent mechanical latch remains upstream.
    coupling=ann(250.15,253.10,14.36)
    for sign in (-1,1):coupling=cut(coupling,box(4.,2.904,2.7,6.05*sign,0,250.90))
    coupling=fuse(coupling,ann(252.9,253.9,9.80))
    head=move(section(outline(12,10),3.5),(0,0,255.25))[0] if detail else ann(253.50,257.,2*p.centre*12/27-.025)
    gearwheel=fuse(coupling,head)
    gearwheel=cut(gearwheel,ann(249.5,257.20,5.996))
    gearwheel=cut(gearwheel,ann(255.20,257.20,8.10))
    clip=ann(249.59,249.99,7.7,5.62)
    clip=cut(clip,box(2,8,2,0,4,249.79))
    # Standard M2 threads are represented by coaxial gauges. Both the
    # retention of the ring and available tool path remain open tests.
    washer=ann(255.45,255.85,7.8,2.10)
    bolt=fuse(ann(250.85,255.85,1.98),ann(255.85,256.95,4.0))
    return {'W34':shaft,'D08':pin,'D01':gearwheel,'LC1':clutch,'LC2':clip,'LC3':washer,'LC4':bolt}
def assemble(detail):
    w,_,_,_=r6.prepare(detail);rec=[];diff=set()
    original={e['tag']:v for e,v in w};more=[]
    for s in (-1,1):
        kit=layout(detail,s)
        xmat=[0,0,s,0,0,1,0,Y,1,0,0,Z]
        ref=next(e for e,o in w if e['side']==s and e['id']=='W34')
        for k in ('LC1','LC2','LC3','LC4'):
            tag=k+('-L1'if s==1 else '-R1')
            more.append((dict(ref,id=k,tag=tag,mat=xmat.copy()),B.xform(kit[k],xmat)))
            diff.add(tag)
        for j,(e,o)in enumerate(w):
            if e['side']!=s:continue
            k=e['id'];mt=list(e['mat'])
            if k in ('W34','D08','D01'):
                mt=xmat.copy();o=B.xform(kit[k],mt)
            elif k in ('D02','D03','D04','D09','D10'):
                tr=gp_Trsf();tr.SetTranslation(gp_Vec(s*travel,0,0))
                mt[3]+=s*travel
                o=BRepBuilderAPI_Transform(o,tr,True).Shape()
            elif k in ('D05','D06'):
                # Original spacer x234.5..242.5. Extend it and evaluate the
                # unsupported span; M2.5 rod passes the existing 2.65 mm holes.
                mt=[0,0,s,0,0,1,0,mt[7],1,0,0,mt[11]]
                if k=='D05':piece=ann(234.5,259.25,5,2.6)
                else:piece=fuse(ann(230.25,261.25,2.45),ann(261.25,263.75,4.5))
                o=B.xform(piece,mt)
            else:continue
            diff.add(e['tag']);w[j]=(dict(e,mat=mt),o)
    w.extend(more)
    assert len(w)==532
    return w,diff,original
def orbit(e,obj,a,distance,g,pan,tilt):
    if e['id']in ('LC1','LC2','LC3','LC4'):
        e=dict(e,id='D01')
    return brd.changed_pose(e,obj,a,distance,g,pan,tilt)
def checkp(smoke):
    w,diff,_=assemble(False)
    pp=loom.pose;prior=brd.span
    try:
        loom.pose=orbit;brd.span=p.centre
        seq=cases()
        c,reject,v=B.checks(w,diff,seq[:1]if smoke else seq)
    finally:
        loom.pose=pp;brd.span=prior
    assert not reject,reject[:2]
    if smoke:return
    old={q[0]:float(q[4])for q in B.rows('BR/damper/r6-wire')}
    for q in v:q[4]=min(q[4],old[q[0]])
    assert min(q[4]for q in v)>=1.
    p.csv('otl-pose','序号,肩角,腕伸,手爪,偏航,俯仰,精查,交叠',c)
    p.csv('otl-wires','线路,原下界,最近距离,邻接件,保守净空',v)
def makep():
    w,diff,old=assemble(True)
    hd,stock=None,None
    with (D/'r6-inventory.csv').open(encoding='utf-8-sig') as q:hd,*stock=csv.reader(q)
    library={r[0]:r for r in stock}
    parts={};view=[];values=[];instances=[]
    base=sum(float(q[2])for q in stock)
    for e,o in w:
        k=e['id'];s=e['side'];tag=e['tag']
        if s==1 and (k.startswith(('D0','D1','LC','W3','W4'))):view.append((e,o))
        if tag not in diff:continue
        v=volume(o);old_mass=float(library[tag][2]) if tag in library else 0.
        # Include the clutch envelope as a 5g what-if. Space for a 9g
        # alternative and a replacement marking must be checked separately.
        if k=='LC1':g=5.
        elif k in ('D01','D05'):g=.00270*v
        elif k in ('D08','D06','W34','LC2','LC3','LC4'):g=.00785*v
        else:g=old_mass
        pr=GProp_GProps();BRepGProp.VolumeProperties_s(o,pr)
        pos=pr.CentreOfMass().Coord()
        b=bounds(o)
        values.append([tag,k,s,*fp([old_mass,g,g-old_mass,*pos,*b])])
        library[tag]=[tag,k,g,*pos,s,'stage0','质量假设' if k in ('LC1','D02','D03')else'体积折重',v]
        if tag.startswith(('D01','W34','LC','D08','D05','D06')):
            key='p'+(tag if k=='W34' else k)
            tr=gp_Trsf();tr.SetValues(*e['mat'])
            local=BRepBuilderAPI_Transform(o,tr.Inverted(),True).Shape()
            if key not in parts:
                parts[key]=dict(mesh(local),color={'LC1':'d48738','LC2':'168a77','D01':'e4982e'}.get(k,'829fa9'))
                export(A/(key+'.step'),local,1)
            instances.append(dict(e,geo=key))
        else:instances.append(e)
    assert len(stock)+8==len(library)
    assert min(x[-4]for x in values)>=258 and max(x[-1]for x in values)<=385
    assert max(max(abs(row[-6]),abs(row[-3]))for row in values)<313.
    p.csv('otl-mount','实例,代号,侧,原重g,假设g,净差g,X,Y,Z,X低,Y低,Z低,X高,Y高,Z高',values)
    save('BR/damper/otl-inventory.csv',[hd,*library.values()])
    final=sum(float(row[2])for row in library.values())
    print('pilot case',base,final,final+150,len(values),len(view),flush=True)
    js('cadPilot',dict(parts=parts,instances=instances))
    # Full exact home-state check for the changed parts. No sharing with
    # the pitch-only sweep above.
    records=[];bs=[bounds(o)for e,o in w]
    for i,(e,o)in enumerate(w):
        if e['tag']not in diff:continue
        for j,(f,y)in enumerate(w):
            if i==j or j<i and f['tag']in diff:continue
            if not all(min(bs[i][k+3],bs[j][k+3])-max(bs[i][k],bs[j][k])>1e-5 for k in range(3)):continue
            q=intersection(o,y)
            if q>1e-4:print('hit',e['tag'],f['tag'],q,flush=True)
            records.append([e['tag'],f['tag'],round(q,8)])
    print('pairs',len(records),flush=True)
    assert all(v[2]<1e-4 for v in records)
    p.csv('otl-neutral','新件,相邻,交叠mm3',records)
    export(A/'OTLP6-arm.step',combined([o for e,o in view]),len(view))
    allp=[v for e,v in w]+[sheath(c,c['d'])for c in lines().values()]
    obj=combined(allp);assert len(allp)==552
    check=export(A/'XL650-24D-P.step',obj,552)
    assert abs(volume(check)-volume(obj))<.05
    p.csv('otl-envelope','候选,实体数,调整实例,基础g,试装g,含150g,单只限矩器假设g,最小X,最小Y,最小Z,最大X,最大Y,最大Z',
          [['独立试装 P',552,len(values),base,final,final+150,5.,*bounds(check)]])
if __name__=='__main__':
    if '--check'in sys.argv:checkp('--smoke'in sys.argv)
    else:makep()
