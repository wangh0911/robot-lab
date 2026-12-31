"""Journal insert J and separately supported OTLP experiment P2.
These are independent mechanical test fits, never silently replace R6.
Use --j for the two-journal-only rebuild and --check for a 437 pose sweep.
"""
import cassette6 as C
from cassette6 import *
from pathlib import Path
journal='--j'in sys.argv
lite='--lite'in sys.argv
assert not (journal and lite)
name='P3'if lite else 'J'if journal else'P2'
sub='tube'if lite else 'journal'if journal else'bridge'
folderP=D/sub
folderP.mkdir(exist_ok=True)
def cw(key,h,z):p.csv(sub+'-'+key,h,z)
def shaftset(detail,s):
    # Retain the signed local convention of P. Face of outer W31 at 234.50.
    shaft=ann(200,235.95,4.99)
    shaft=fuse(shaft,ann(235.95,237,8))
    shaft=fuse(shaft,ann(237,259.55,5.990))
    shaft=cut(shaft,axle(1.5,18,0,0,209 if s==1 else 227))
    shaft=cut(shaft,axle(2.001,14,0,0,239.0))
    shaft=cut(shaft,ann(249.57,250.01,6.4,5.6))
    shaft=cut(shaft,ann(254.08,259.9,2.02))
    # Primary pinion is registered to a dedicated bearing rather than a rigid
    # overhung Ø6 shaft. Running diameter is larger than the 14.8 tooth tips.
    gearwheel=ann(250.15,252.7,14.36)
    for sign in (-1,1):gearwheel=cut(gearwheel,box(4.,2.904,2.7,6.05*sign,0,250.90))
    gearwheel=fuse(gearwheel,ann(252.6,257.25,14.998))
    gearwheel=fuse(gearwheel,ann(257.,258.,9.80))
    head=move(section(outline(12,10),3.5),(0,0,259.35))[0] if detail else ann(257.60,261.1,2*p.centre*12/27-.025)
    gearwheel=fuse(gearwheel,head)
    gearwheel=cut(gearwheel,ann(249.5,261.5,6.30))
    gearwheel=cut(gearwheel,ann(259.30,261.50,8.10))
    # Catalogue external keepout, no inference of inner race or ball stiffness.
    bearing=ann(253.05,257.05,21.,15.)
    # Outer carrier flange is bolted between two pairs of spacers.
    housing=ann(252.55,257.05,25.)
    for u,v in feet:
        housing=fuse(housing,cyl(8.,4.5,u,v,254.8))
        housing=cut(housing,cyl(2.65,6.,u,v,254.8))
    housing=cut(housing,ann(252.,257.9,19.4))
    housing=cut(housing,ann(253.05,257.9,21.006))
    washer=ann(259.55,259.95,7.8,2.10)
    bolt=fuse(ann(254.95,259.95,1.98),ann(259.95,261.05,4.0))
    return {'D01':gearwheel,'W34':shaft,'LC3':washer,'LC4':bolt,'LC5':bearing,'LC6':housing}
def guide(w,diff):
    # All four axes are ±X longitudinal. G03 gets one obround bore (+/-0.10
    # in Y) so guide pitch errors need not fight one another. G04 has blind
    # end stops rather than adhesive retention of thin-wall tubes.
    for j,(e,o) in enumerate(w):
        k=e['id'];mat=e['mat']
        if k not in ('G03','G04','G06','G07'):continue
        s=e['side']
        if k=='G06':o=B.xform(ann(-92.75,92.75,5.,3.4),mat)
        else:
            dia,h,x={'G03':(5.050,12.,-10.),'G04':(5.024,6.,0.),'G07':(5.024,36.,0.)}[k]
            for y in (-10.,10.):
                o=fuse(o,B.xform(cyl(5.25,h,x,y),mat))
                if k=='G03' and y>0:
                    bore=box(dia,.20,h+1,x,y)
                    for pm in (-.1,.1):bore=fuse(bore,cyl(dia,h+1,x,y+pm))
                elif k=='G04':
                    # At X_rel = +/-91, the floor must face the inside. The
                    # bore spans 5 mm of the 6 mm plate, terminating at +/-93.
                    sign=1 if mat[3]>218*s else -1
                    bore=cyl(dia,6.,x,y,-sign*mat[2])
                else:bore=cyl(dia,h+1,x,y)
                o=cut(o,B.xform(bore,mat))
        w[j]=(e,o);diff.add(e['tag'])
def assemble2(detail):
    if journal:w,_,_,_=r6.prepare(detail);diff=set()
    else:w,diff,old=C.assemble(detail)
    more=[]
    for s in (-1,1):
        ref=next(e for e,o in w if e['id']=='W34'and e['side']==s)
        xmat=[0,0,s,0,0,1,0,Y,1,0,0,Z]
        def new(k,o,i=1,mt=None):
            mat=mt or xmat
            tag=k+('-L'if s==1 else '-R')+str(i)
            more.append((dict(ref,id=k,tag=tag,mat=mat),B.xform(o,mat)))
            diff.add(tag)
        # Bronze plain bushings are represented at mounted outside size; the
        # drawing for machining, actual press interference and bore drift are open.
        new('LJ1',ann(200.20,203.,7.,4.994))
        new('LJ2',ann(233.0,235.8,7.,4.994))
        if not journal:
            kit=shaftset(detail,s)
            for k in ('LC5','LC6'):new(k,kit[k])
        for n,(e,o)in enumerate(w):
            if e['side']!=s:continue
            k=e['id'];mt=list(e['mat'])
            if k=='W31':
                before=volume(o)
                o=cut(o,axle(7.,4.,mt[3],Y,Z))
                removed=before-volume(o);nom=pi*(7**2-5.1**2)*1.5/4
                assert abs(removed-nom)<1.e-4,(e['tag'],removed,nom)
            elif journal:continue
            elif k in kit:
                mt=xmat.copy();o=B.xform(kit[k],mt)
            elif k in ('D02','D03','D04','D09','D10'):
                tr=gp_Trsf();tr.SetTranslation(gp_Vec(4.10*s,0,0))
                mt[3]+=4.10*s;o=BRepBuilderAPI_Transform(o,tr,True).Shape()
            elif k in ('D05','D06'):
                if k=='D05':
                    o=B.xform(ann(234.50,252.55,5.,2.6),mt)
                    new('LC7',ann(257.05,263.35,5.,2.6),int(e['tag'][-1]),mt.copy())
                else:o=B.xform(fuse(ann(230.35,265.35,2.45),ann(265.35,267.85,4.5)),mt)
            else:continue
            diff.add(e['tag']);w[n]=(dict(e,mat=mt),o)
    if lite:guide(w,diff)
    w.extend(more)
    assert len(w)==(528 if journal else 544),len(w)
    return w,diff
def collision():
    w,diff=assemble2(False)
    pp=loom.pose;prior=brd.span
    try:
        loom.pose=orbit;brd.span=p.centre
        seq=cases()
        c,reject,v=B.checks(w,diff,seq)
    finally:loom.pose=pp;brd.span=prior
    assert not reject,reject[:2]
    old={q[0]:float(q[4])for q in B.rows('BR/damper/r6-wire')}
    for q in v:q[4]=min(q[4],old[q[0]])
    assert min(q[4]for q in v)>=1.
    cw('pose','序号,肩角,腕伸,手爪,偏航,俯仰,精查,交叠',c)
    cw('wires','线路,原下界,最近距离,邻接件,保守净空',v)
def inventory():
    w,diff=assemble2(True);hd,stock=None,None
    with (D/'r6-inventory.csv').open(encoding='utf-8-sig')as q:hd,*stock=csv.reader(q)
    library={r[0]:r for r in stock}
    parts={};view=[];values=[];instances=[]
    base=sum(float(q[2])for q in stock)
    for e,o in w:
        k=e['id'];s=e['side'];tag=e['tag']
        if s==1 and k.startswith(('D0','D1','LC','LJ','W3','W4')):view.append((e,o))
        if tag not in diff:continue
        v=volume(o);old_mass=float(library[tag][2]) if tag in library else 0.
        if k=='G06':g=.00790*v
        elif k in ('G03','G04'):g=old_mass*v/float(library[tag][9])
        elif k=='LC1':g=5.
        elif k=='LC5':g=3.5
        elif k in ('D01','D05','W31','LC6','LC7'):g=.00270*v
        elif k in ('LJ1','LJ2'):g=.0088*v
        elif k in ('D08','D06','W34','LC2','LC3','LC4'):g=.00785*v
        else:g=old_mass
        pr=GProp_GProps();BRepGProp.VolumeProperties_s(o,pr)
        pos=pr.CentreOfMass().Coord()
        b=bounds(o)
        values.append([tag,k,s,*fp([old_mass,g,g-old_mass,*pos,*b])])
        library[tag]=[tag,k,g,*pos,s,library[tag][7] if tag in library else 'stage0','质量假设'if k in ('LC1','LC5','D02','D03','G07')else'体积折重',v]
        key=(sub+tag)
        tr=gp_Trsf();tr.SetValues(*e['mat'])
        local=BRepBuilderAPI_Transform(o,tr.Inverted(),True).Shape()
        if k not in ('D02','D03','D04','D09','D10'):
            parts[key]=dict(mesh(local),color={'LJ1':'daa653','LJ2':'daa653','LC1':'d48738','LC2':'168a77','D01':'e4982e',
                           'LC5':'ace0dc','LC6':'116476','W31':'678496','G06':'b7d2db','G03':'168a77','G04':'607e82','G07':'eca844'}.get(k,'829fa9'))
            export(folderP/(key+'.step'),local,1)
            instances.append(dict(e,geo=key))
        else:instances.append(e)
    assert len(stock)+(4 if journal else 20)==len(library)
    assert min(x[-4]for x in values)>=258 and max(x[-1]for x in values)<=385
    assert max(max(abs(row[-6]),abs(row[-3]))for row in values)<313.
    cw('mount','实例,代号,侧,原重g,假设g,净差g,X,Y,Z,X低,Y低,Z低,X高,Y高,Z高',values)
    save('BR/damper/'+sub+'-inventory.csv',[hd,*library.values()])
    final=sum(float(row[2])for row in library.values())
    print('trial',name,base,final,final+150,len(values),len(view),flush=True)
    js('cad'+name,dict(parts=parts,instances=instances))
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
    cw('neutral','变更件,相邻,交叠mm3',records)
    export(folderP/(name+'-arm.step'),combined([o for e,o in view]),len(view))
    if lite:
        grip=[o for e,o in w if e['side']==1 and e['id'].startswith('G')]
        export(folderP/'P3-grip.step',combined(grip),len(grip))
    allp=[v for e,v in w]+[sheath(c,c['d'])for c in lines().values()]
    obj=combined(allp)
    chk=export(folderP/('XL650-24D-'+name+'.step'),obj,len(allp))
    assert abs(volume(chk)-volume(obj))<.05
    cw('envelope','候选,实体数,调整实例,基础g,试装g,含150g,最小X,最小Y,最小Z,最大X,最大Y,最大Z,整高',
          [[name,len(allp),len(values),*fp([base,final,final+150,*bounds(chk),bounds(chk)[4]-bounds(chk)[1]])]])
if __name__=='__main__':
    if '--check'in sys.argv:collision()
    else:inventory()
