"""Full BR-12D overlay entry point. Assembly reference frames are in mm."""
from brskin import *
import csv
def collisions():
    world=base()
    skinset,_=face(world)
    dampers,_=build_d(world)
    run,w=inspect(world,dampers|skinset,cases())
    assert min(q[4] for q in w)>=1.
    save('BR/damper/routes.csv',[['线','原下界mm','距变更件mm','最近体','累积保守下界mm'],*w])
    save('BR/damper/contact.csv',[['序号','肩角','腕伸','开度','偏航','俯仰','新精查对','有交叠记录'],*run])
    # Stored faults are recomputed at the original and revised seat coordinates.
    counter=[]
    for e,o in world:
        if e['id'] not in ('D06','D07')or not e['tag'].endswith('2'):continue
        for f,t in world:
            if f['side']!=e['side'] or f['id']not in ('W01','W02','W21'):continue
            for mode,part in [('原孔',move(o,(0,-3.5,3.7))[0]),('移孔',o)]:
                d=BRepExtrema_DistShapeShape(part,t);assert d.IsDone()
                val=intersection(part,t)
                counter.append([mode,e['tag'],f['tag'],round(val,8),round(d.Value(),7)])
    assert any(q[0]=='原孔'and q[3]>10 for q in counter)and all(q[3]<1e-6 and q[4]>1 for q in counter if q[0]=='移孔')
    save('BR/damper/counter.csv',[['位置','新件','相邻','相交体积mm3','间隔mm'],*counter])
if __name__=='__main__'and '--clearance'in sys.argv:collisions()

def other(world,selector,name,label,writejs=True):
    selected=[(e,o) for e,o in world if selector(e)]
    obj=combined([o for e,o in selected])
    check=export(D/(name+'.step'),obj,len(selected))
    assert abs(volume(obj)-volume(check))<.05
    if not writejs:return
    web={};data=[]
    for e,o in selected:
        tag=e['tag'];key=e['id']
        if key=='W35':key=tag.split('/')[1][:-2]
        # Use the exact global B-rep. Pose, section and explode transforms in browser are isolated.
        data.append(dict(id=key,tag=tag,mat=[1,0,0,0,0,1,0,0,0,0,1,0]))
        web[tag]=mesh(o)
    js(label,dict(parts=web,items=data,byTag=True))
def exports():
    world=base();skinset,h=face(world);dampers,d=build_d(world,True)
    # Full solids at neutral pose. Includes the same 20 wire corridors as BR-12S.
    changed=mass(world,dampers)+skin_mass(world,skinset)
    save('BR/damper/loads.csv',[['实例','图号','侧','改前g','改后g','净差g','X','Y','Z','实体mm3'],
                               *[[round(x,9)if isinstance(x,float)else x for x in s] for s in changed]])
    old={q[0]:q for q in B.rows('BR/rest/inventory')}
    for tag,k,side,pre,g,delta,x,y,z,v in changed:
        group=old[tag][7]if tag in old else ('head'if k.startswith('H')else 'stage0')
        old[tag]=[tag,k,g,x,y,z,side,group,'估重' if k in ('D02','D03','HL2')else '实体折重',v]
    assert len(old)==530
    save('BR/damper/inventory.csv',[['实例','图号','g','X','Y','Z','侧','组','依据','几何占位mm3'],*old.values()])
    print('24D total',sum(float(q[2])for q in old.values()),'counts',len(world),len(dampers),len(skinset),flush=True)
    for k,o in {**h,**d}.items():
        back=export(D/(k+'.step'),o,1)
        assert abs(volume(o)-volume(back))<.002
    # Replacement drawings for both modified shafts / carriers. Different D11 stations by hand.
    for e,o in world:
        if e['tag']in dampers and e['id'] in ('W31','W34','W41'):
            export(D/(e['tag']+'.step'),o,1)
    for s in (-1,1):
        parts={e['id']:o for e,o in world if e['id']in ('D01','D02') and e['side']==s}
        assert intersection(*parts.values())<1.e-5
    other(world,lambda e:e['side']==1 and (e['id'].startswith('D')or e['id'].startswith(('W3','W4'))),
          'D-Drive','brd')
    other(world,lambda e:e['id'].startswith('H') and e['id'] not in ('H01','H09','H10','H11','H12','H13','H14'),
          'D-Face','brface')
    allp=[o for _,o in world]+[sheath(c,c['d'])for c in lines().values()]
    obj=combined(allp)
    assert len(allp)==544 and len(set(e['tag']for e,_ in world))==524
    chk=export(D/'XL650-24D.step',obj,len(allp))
    assert abs(volume(obj)-volume(chk))<.05
    b=bounds(chk)
    assert abs((b[4]-b[1])-650)<.001
    print('D full bounds',b,flush=True)
    save('BR/damper/envelope.csv',[['版本','实体','minX','minY','minZ','maxX','maxY','maxZ','宽','高','深'],
                                 ['24D',len(allp),*b,*[b[j+3]-b[j]for j in range(3)]]])
if __name__=='__main__'and '--export'in sys.argv:exports()


def webmodel():
    import json
    src=read('spec.json')
    world,ch,prior=B.install()
    kit=hardware()
    for k,q in paired().items():kit[k]=axial(k,q)
    attach(world,ch,kit)
    d,_=build_d(world,True)
    h,_=face(world)
    ch|=d|h|{'C02-1','L-G1'}
    parts={};instances=[];proof=[]
    ref={e['tag']:e for e in src['instances']}
    shades=dict(RS1='2a968e',RS2='ed9d24',RS3='b9c0c0',RS4='708991',RC1='4f7684',K08='f88731',
                A01='277782',K02='ffa54b',K03='ffa54b',D01='e57928',D02='fdb04e',D03='18606c',D04='61bfb0',
                D05='7fc2b8',D08='bf4838',D11='bf4838',HL1='2b8783',H05='e9d7ab',H06='335868')
    for e,o in world:
        tag=e['tag']
        if tag.startswith('W35C/'):continue
        entry=deepcopy(e)
        k=entry['id']
        if tag in ch:
            tr=gp_Trsf();tr.SetValues(*entry['mat'])
            local=BRepBuilderAPI_Transform(o,tr.Inverted(),True).Shape()
            name='v'+(tag if k in ('W31','W34','W41','C02')else k)
            if tag=='L-G1':
                name='vG1';entry['id']='LG1'
            # Deduplicate by local mesh only when the shape and clocking agree.
            ck=np.array([*bounds(local),volume(local)])
            if name in parts and max(abs(np.array(parts[name]['box'])-ck))>.001:name+='-'+tag
            if name not in parts:
                parts[name]=dict(mesh(local),box=list(ck),
                    color=shades.get(k,src['parts'].get(k,{}).get('color','9faeb0')))
            assert max(abs(np.array(parts[name]['box'])-ck))<.001
            entry['geo']=name
            proof.append([tag,k,name,len(parts[name]['idx'])//3,*[round(x,6)for x in bounds(o)]])
        else:assert tag in ref
        instances.append(entry)
    # Keep the existing moving cartridge visuals. CAD changed its internal geometry separately.
    instances.extend(e for e in ref.values() if e['id'] in ('W35','W38'))
    assert len(instances)==500 and len(set(e['tag']for e in instances))==len(instances)
    js('cadD',dict(parts=parts,instances=instances))
    save('BR/damper/visual.csv',[['实例','图号','网格','三角面','xmin','ymin','zmin','xmax','ymax','zmax'],*proof])
    print('24D web parts',len(instances),len(parts),len(proof),flush=True)
if __name__=='__main__'and '--web'in sys.argv:webmodel()

