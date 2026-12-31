"""Separate the space claims from weighed/budgeted assemblies.
This overlay consumes STEP-based masses and groups the same physical items once."""
from balance import out,save
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
import math
from collections import Counter

def inventory(world,changed,main,extra,rows):
    base={r[0]:r for r in rows('weights')}
    updated={q[0]:q for q in [*main,*extra]}
    cnt=Counter(e['id']for e,o in world)
    counts=Counter(e['tag']for e,o in world)
    assert max(counts.values())==1
    change=sum(float(q[4]) for q in [*main,*extra])
    w={q[0]:float(q[4])for q in rows('W35-C/components')}
    assert len(w)==15
    lines=[]
    for e,o in world:
        tag=e['tag'];k=e['id']
        p=GProp_GProps()
        BRepGProp.VolumeProperties_s(o,p)
        v=p.Mass()
        xyz=p.CentreOfMass().Coord()
        side=e.get('side',0)
        group=e['joint']
        if tag.startswith('W35C/'):
            q=tag.split('/')[1][:-2]
            k='W35C/'+q
            grams=w[q];why='分解模块'
        elif tag=='L-G1':
            k=tag;grams=0;why='含在X01'
        elif tag=='C02-1':
            grams=v*.00105;why='后盖减孔'
        elif k in updated:
            q=updated[k];assert q[1]==cnt[k]
            grams=q[3]/cnt[k];why=q[5 if len(q)==6 else 6]
        else:
            q=base[tag];grams=float(q[2])*1000;why=q[-1]
            xyz=list(map(float,q[3:6]))
        lines.append([tag,k,grams,*xyz,side,group,why,v])
    for tag,b in base.items():
        if tag.startswith('X0'):
            lines.append([tag,tag.split('-')[0],float(b[2])*1000,*map(float,b[3:6]),int(b[6]),b[7],b[8],0])
        elif tag.startswith('W35-'):
            lines.append(['W35C/C13-'+tag[-1],'W35C/C13',w['C13'],*map(float,b[3:6]),int(b[6]),b[7],'绝缘预留',0])
    assert len(lines)==495 and len(set(q[0]for q in lines))==495
    target=sum(float(q[2])*1000 for q in base.values())+change-64*math.pi*.00105+2*sum(w.values())-sum(
            float(q[2])*1000 for q in base.values() if q[0].startswith(('W35-','W38-')))
    assert abs(sum(q[2]for q in lines)-target)<.001,(sum(q[2]for q in lines),target)
    print('RS total g',target,flush=True)
    save('BR/rest/inventory.csv',[['实例','图号','g','X','Y','Z','侧','组','依据','几何占位mm3'],
         *[[round(x,10)if isinstance(x,float)else x for x in row] for row in lines]])
