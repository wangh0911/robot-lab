"""R6 matched hardware and floating transmission slots over BR-12D.
Replays D checks without modifying D or replacing the calibrated mobility profile.
Both shafts must keep their positive lock path. D03 represents an interface only.
"""
import brd as d
import brskin as skin
import brplay as p
from brd import *
from OCP.gp import gp_Vec
import csv,sys
from pathlib import Path
PATH=D/'r6'
PATH.mkdir(exist_ok=True)
def floatslot(x,y,z):
    # 2.000 tangential x 2.120 radial in a 2.000 drilled hole. Pin axis is global X.
    # Cut through the one part only.
    a=box(28,.12,2,x,y,z)
    for offset in (-.06,.06):a=fuse(a,axle(2.,28,x,y+offset,z))
    return a
def prepare(detail):
    world=base()
    face,_=skin.face(world)
    dampers,pack=build_d(world,detail)
    original=dict((e['tag'],o)for e,o in world)
    # The 15T gear, body and two fasteners take up .042 of the mounting freedom.
    # The bracket remains at 14.19. Axial running clearance on D01 is increased.
    g=section(outline(12,10),3.50) if detail else cyl(2*p.centre*12/27-.025,3.50)
    custom={'D01':cut(cut(g,cyl(4.995,7)),axle(1.5,22)),
            'D08':cyl(1.4985,9.50),'D11':cyl(1.4985,13.8),'W37':cyl(1.995,21)}
    if not detail:custom['D02']=move(cyl(2*p.centre*15/27-.025,4),(p.g.span,0,-4))[0]
    moved=set()
    for j,(e,o)in enumerate(world):
        k=e['id']
        mat=list(e['mat'])
        if k in ('D02','D03','D09','D10'):
            mat[11]+=p.shift
            tr=gp_Trsf();tr.SetTranslation(gp_Vec(0,0,p.shift))
            o=BRepBuilderAPI_Transform(o,tr,True).Shape()
        elif k in ('W41','W32'):
            for h in (-5.12,5.12):
                o=cut(o,floatslot(mat[3],Y+h,Z))
            assert volume(original[e['tag']])-volume(o)>.20
        elif k not in custom:continue
        if k in custom:o=B.xform(custom[k],mat)
        if k in ('D08','D11','W37','D01','W32','W41'):
            assert max(abs(v-u)for v,u in zip(bounds(o),bounds(original[e['tag']])))<.26,e
        moved.add(e['tag'])
        world[j]=(dict(e,mat=mat),o)
    assert len(moved)==26,len(moved)
    return world,original,moved,custom
def clearance(smoke=False):
    world,original,moved,custom=prepare(False)
    prev=d.span
    try:
        d.span=p.centre
        run,w=inspect(world,moved,cases()[:2] if smoke else cases())
    finally:d.span=prev
    assert min(q[4]for q in w)>=1
    if smoke:return
    old={q[0]:float(q[4])for q in B.rows('BR/damper/routes')}
    for q in w:q[4]=min(q[4],old[q[0]])
    p.csv('r6-wire','线,原下界mm,距变更件mm,最近体,累积保守下界mm',w)
    p.csv('r6-contact','序号,肩角,腕伸,开度,偏航,俯仰,精查,交叠',run)
def build():
    from OCP.BRepExtrema import BRepExtrema_DistShapeShape
    world,original,moved,custom=prepare(True)
    near=[]
    for s in (-1,1):
        g={e['id']:o for e,o in world if e['side']==s}
        for a,b in [('D01','D02'),('D01','D03'),('D01','W34'),('D01','D08'),('D02','D04'),('D09','D04'),('D11','W41'),('W37','W32')]:
            vol=intersection(g[a],g[b]);gap=BRepExtrema_DistShapeShape(g[a],g[b]).Value()
            assert vol<1e-5,(s,a,b,vol)
            if (a,b)==('D01','D03'):assert gap>.245
            near.append([s,a,b,*p.fp([vol,gap])])
    p.csv('r6-home','侧,零件,相邻,交叠mm3,最近距离mm',near)
    for k,o in custom.items():
        v=export(PATH/(k+'.step'),o,1)
        assert abs(volume(o)-volume(v))<.002
    changed=[]
    with (D/'inventory.csv').open(encoding='utf-8-sig')as f:
        hd,*stock=csv.reader(f)
    catalog={v[0]:v for v in stock}
    shown={};new=[];base=sum(float(x[2])for x in stock)
    for e,o in world:
        tag=e['tag'];k=e['id']
        if tag not in moved:continue
        ref=catalog[tag];old=float(ref[2]);v=volume(o)
        assert abs(float(ref[9])-volume(original[tag]))<.001,(tag,v,ref)
        prop=GProp_GProps();BRepGProp.VolumeProperties_s(o,prop)
        pos=prop.CentreOfMass().Coord()
        grams=v*old/volume(original[tag])
        ref[2]=grams;ref[3:6]=list(pos);ref[9]=v
        changed.append([tag,k,e['side'],*p.fp([old,grams,grams-old,*pos,v])])
        tr=gp_Trsf();tr.SetValues(*e['mat'])
        loc=BRepBuilderAPI_Transform(o,tr.Inverted(),True).Shape()
        if k in ('W32','W41'):export(PATH/(tag+'.step'),loc,1)
        key='r6_'+(k if k in custom else tag)
        rec=dict(e,geo=key)
        if k in ('D02','D03','D09','D10'):rec.pop('geo')
        elif key not in shown:shown[key]=mesh(loc)
        new.append(rec)
    p.csv('r6-diff','实例,图号,侧,改前g,改后g,净差g,X,Y,Z,实体mm3',changed)
    save('BR/damper/r6-inventory.csv',[hd,*stock])
    js('cadR6',dict(parts=shown,instances=new))
    n=sum(float(q[2])for q in stock)
    print('assembly mass',n,n-base,flush=True)
    assert -1<n-base<0
    module=combined([o for e,o in world if e['side']==1 and e['id'].startswith(('W3','W4','D0','D1'))])
    num=sum(e['side']==1 and e['id'].startswith(('W3','W4','D0','D1')) for e,o in world)
    export(PATH/'R6-drive.step',module,num)
    allp=[o for _,o in world]+[sheath(c,c['d'])for c in lines().values()]
    obj=combined(allp)
    assert len(allp)==544
    chk=export(D/'XL650-24D-R6.step',obj,len(allp))
    assert abs(volume(obj)-volume(chk))<.05
    b=bounds(chk)
    assert abs((b[4]-b[1])-650)<.001
    p.csv('r6-envelope','版本,实体,变更实例,重量g,差g,minX,minY,minZ,maxX,maxY,maxZ,宽,高,深',
          [['24D-R6',len(allp),len(moved),*p.fp([n,n-base,*b,*[b[j+3]-b[j]for j in range(3)]])]])
    print('24D-R6 verified',len(allp),b,flush=True)
if __name__=='__main__':
    if '--check'in sys.argv:clearance('--smoke'in sys.argv)
    else:build()
