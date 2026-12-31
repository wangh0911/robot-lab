"""Non-destructive BR12 assembly overlay on XL650-24L.
Recheck changed pairs at the original 437 poses. Model gear pitch bodies,
an assumed rotating insert and through-screw clearance at the 40LE interface.
"""
from brparts import *
from retainers import versions, keepers, stations
import sys
from math import radians
from OCP.TopoDS import TopoDS_Compound
def xform(s,mat):
    tr=gp_Trsf()
    tr.SetValues(*mat)
    return BRepBuilderAPI_Transform(s,tr,True).Shape()
def install():
    world=list(items())
    cover(world)
    spec=definitions()
    pieces=make(spec)
    plain=pieces['S04']
    versions(spec,pieces)
    housing,rotor,screw,centres=series()
    pieces['B02']=housing
    orig=read('spec.json')['parts']
    axis=catalog['B01']['holes'][2:5]
    for (x,y,v),(u,w) in zip(axis,centres):
        assert abs(x-u)<1e-6 and abs(y+13.8-w)<1e-6 and v==2.5
    changed=set()
    for j,(e,obj) in enumerate(world):
        k=e['id']
        if k not in pieces and k not in ('K01','K02','K03'):continue
        assert e['tag'].startswith(k+'-')
        mat=e['mat'].copy()
        neg=mat[3]<0
        if k in ('B07','K05'):mat[3]=(-1 if neg else 1)*98.85
        if k in ('P09','S02') and neg:mat[2]*=-1
        if k=='B02' and neg:
            for i in (0,2,4,6,8,10):mat[i]*=-1
        if k in ('K01','K02','K03'):
            # Same three keys. Radial floors and matching hub keyway tips both shifted one mm.
            mat[7]+=1
            local=pieces.get(k,catalog[k]['shape'])
        else:local=pieces[k]
        s=xform(local,mat)
        world[j]=(dict(e,mat=mat),s)
        changed.add(e['tag'])
    def extra(k,name,obj,sign,p):
        _,mat=move(obj,p,'x')
        if sign<0:
            for i in (0,2,4,6,8,10):mat[i]*=-1
        tag=k+'-'+('L'if sign==1 else 'R')+name
        world.append((dict(id=k,mat=mat,side=0,joint='fixed',tag=tag),xform(obj,mat)))
        changed.add(tag)
    for side in (-1,1):
        extra('BRV','',rotor,side,(side*98.85,349.2,0))
        for i,(u,v) in enumerate(centres):
            extra('BRM',str(i+1),screw,side,(side*93.75,349.2+v,side*u))
    assert len(world)==440 and len(set(e['tag'] for e,_ in world))==440
    counter=[]
    for sgn in (1,-1):
        shaft=xform(plain,next(e['mat'] for e,o in world if e['id']=='S04' and e['mat'][3]*sgn>0))
        old=next(o for e,o in world if e['id']=='S12' and e['mat'][3]*sgn>0)
        v=intersection(shaft,old)
        assert v>163
        counter.append([sgn,"旧 S12 保留",R(v),"实体干涉"])
    world=[(e,o) for e,o in world if e['id']!='S12']
    if '--preview' not in sys.argv:save('BR/counter.csv',[['侧','反例','公体积mm3','结论'],*counter])
    kit=keepers()
    for sign in (1,-1):
        for i,(code,x,Y,Z,dir) in enumerate(stations()):
            obj=kit[code]
            xyz=(sign*x,382+Y,Z)
            _,mat=move(obj,xyz,'x')
            mat[2]*=sign*dir
            tag=code+'-'+('L' if sign==1 else 'R')+str(i+1)
            world.append((dict(id=code,mat=mat,joint='fixed',side=0,tag=tag),xform(obj,mat)))
            changed.add(tag)
    assert len(world)==482 and len(set(e['tag'] for e,_ in world))==482
    # All components below are mounted in the former mass envelopes except the six hypothetical fasteners.
    bytag={r[0]:float(r[2])*1e3 for r in rows('weights')}
    density={'铝合金':.00270,'钢':.00785}
    masses=[['S12',0,12,0,-12,0,'取消旧轴环','']]
    for k in [*pieces,'BRV','BRM',*kit]:
        members=[(e,s) for e,s in world if e['id']==k]
        old=sum(bytag[e['tag']] for e,_ in members if e['tag']in bytag)
        vol=sum(volume(s) for _,s in members)
        if k in ('S03','B02','B06','BRV'):new=old;why='原重占位' if k!='BRV'else '含在 B02'
        elif k in ("BRM","RM2"):new=0;why="占 X01，另核螺纹和内六角"
        elif k in kit:
            new=vol*(.00793 if k=='RC1' else .00270)
            why='按占位实环上包络' if k=='RC1'else '按铝合金体积，硬度与压溃待核'

        else:
            den=.00785 if k=='B07'else density[orig[k]['material']]
            new=vol*den;why='假设钢轮毂' if k=='B07'else '按 STEP 净体积'
        masses.append([k,len(members),R(old),R(new),R(new-old),R(vol),why,R(vol*.00785) if k in ('BRM','RM2') else ''])
    delta=sum(v[4]for v in masses)
    print('delta mass',delta,'changed',len(changed),flush=True)
    return world,changed,masses
def rows(k):
    with (out/(k+'.csv')).open(encoding='utf-8-sig')as f:return list(csv.reader(f))[1:]
def fail(p,q):
    return any(min(p[i+3],q[i+3])-max(p[i],q[i])<1.e-5 for i in range(3))
def checks(world,changed,states):
    bodies,ids=atlas(states,world)
    different=[j for j,(e,o) in enumerate(world) if e['tag'] in changed]
    assert len(different)==len(changed)
    # Repeated joint angles share the same transform for these particular parts.
    seen={};reject=[];run=[]
    b=np.array([x[2] for x in bodies])
    for n,state in enumerate(states):
        after=ids[n]
        count=len(seen);miss=0
        bb=b[after]
        for i in different:
            A=after[i];u,os,p,_=bodies[A]
            live=np.all(np.minimum(bb[:,3:],bb[i,3:])-np.maximum(bb[:,:3],bb[i,:3])>=1.e-5,axis=1)
            for j in np.flatnonzero(live):
                if i==j:continue
                B=after[j]
                v,qs,q,_=bodies[B]
                key=(min(A,B),max(A,B))
                if key not in seen:
                    val=intersection(os,qs)
                    seen[key]=val
                    if val>1.e-4:
                        reject.append([n+1,*state,u,v,R(val)])
                        print('collision',reject[-1],flush=True)
                if seen[key]>1.e-4:miss+=1
        run.append([n+1,*state,len(seen)-count,miss])
    print('changed pairs',len(seen),'bad',len(reject),flush=True)
    # Wires use the identical routes as L20. The prior global minimum over ALL the
    # old bodies and these new bodies is conservative if an old nearest part is removed.
    wires=[];cables=lines()
    subset=[o for o in bodies if o[0] in changed]
    old={r[0]:r for r in rows("loom/L20-pass")}
    for code,c in cables.items():
        d,t=closest(c,subset)
        nearest=d[0]-c['d']/2
        ref=float(old[code][9])
        guard=min(ref,nearest-1.6)
        wires.append([code,ref,R(nearest),t[0],R(guard)])
    print('wires',min(wires,key=lambda r:r[4]),flush=True)
    return run,reject,wires
def rotate(world):
    pack={'B04','B05','B07','K04','K05','BRV'}
    bb=[bounds(o) for _,o in world]
    turns=[]
    for sign in (-1,1):
        use=[i for i,(e,o) in enumerate(world) if e['id']in pack and e['mat'][3]*sign>0]
        assert len(use)==6
        for angle in range(0,360,10):
            trials=0;peak=0.;name=''
            for ix in use:
                e,obj=world[ix]
                rot=spin(obj,(0,349.2,0),(1,0,0),angle)
                p=bounds(rot)
                for j,(f,t) in enumerate(world):
                    if j in use or fail(p,bb[j]):continue
                    trials+=1
                    amt=intersection(rot,t)
                    if amt>peak:peak=amt;name=e['tag']+'/'+f['tag']
            turns.append([sign,angle,trials,round(peak,9),name if peak>1e-4 else ''])
    print('brake spin',len(turns),max(t[3] for t in turns),flush=True)
    return turns
def combined(parts):
    compound=TopoDS_Compound();build=BRep_Builder();build.MakeCompound(compound)
    for s in parts:build.Add(compound,s)
    return compound
def writecad(world):
    allp=[o for _,o in world]+[sheath(c,c['d']) for c in lines().values()]
    assy=combined(allp)
    assert len(allp)==502
    g=export(br/'XL650-24R.step',assy,len(allp))
    assert abs(volume(g)-volume(assy))<.025 and abs(bounds(g)[4]-bounds(g)[1]-650)<.001
    subset="P09 S01 S02 S03 S04 S05 S06 S07 S10 S14 S15 S18 S19 S20 S21 S22 S23 S25 S26 S27 K01 K02 K03 K04 K05 K06 K08 B01 B02 B03 B04 B05 B06 B07 B08 B09 B10 BRV BRM A01 A02 F01 RB1 RB2 RM2 RC1 RW1 RW2 RW3 RW4".split()
    items=[(e,o) for e,o in world if e['id']in subset and e['mat'][3]>0]
    local=combined([o for _,o in items])
    export(br/'BR12.step',local,len(items))
    print('local',len(items),flush=True)
    # Local assembly for the existing CPU and WebGL viewers.
    geometry={}
    for e,o in items:
        name=e['id']
        if name in geometry:continue
        tr=gp_Trsf();tr.SetValues(*e['mat'])
        geometry[name]=mesh(BRepBuilderAPI_Transform(o,tr.Inverted(),True).Shape())
    js('br12',dict(parts=geometry,items=[dict(id=e['id'],tag=e['tag'],mat=e['mat']) for e,_ in items]))
def run(quick):
    world,changed,masses=install()
    poses=cases()
    if quick:poses=poses[:1]
    a,r,wires=checks(world,changed,poses)
    if r or min(x[4] for x in wires)<1.:
        print('FAILED',r[:8],sorted(wires,key=lambda r:r[4])[:5]);raise AssertionError('geometry')
    if quick:return
    spinset=rotate(world)
    assert max(t[3] for t in spinset)<1.e-4
    for k,h,t in [('changes','零件,数,原计g,新计g,净差g,体积mm3,方式,占用预留g',masses),
                ('sweep','序号,肩角,腕伸,开度,偏航,俯仰,新精查对,有交叠记录',a),
                ('spin','侧,角度,检查对,最高交叠mm3,部位',spinset),('wires','L20,原下界mm,距变更件mm,最近件,保守下界mm',wires)]:
        save('BR/'+k+'.csv',[h.split(','),*t])
    writecad(world)
if __name__=='__main__':run('--preview'in sys.argv)
