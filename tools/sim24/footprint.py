"""Measure 24D projection groups at fully open hand and neutral shoulder.
Used by the independent corridor monitor. Locked shoulders only.
"""
from brskin import *
from collections import defaultdict
import math
def check():
    world=base()
    face(world)
    build_d(world,True)
    out=[]
    groups=defaultdict(list)
    def add(tag,g,s):
        b=bounds(s)
        groups[g].append(b)
        # Projection at the fully open position. A closed finger travels toward
        # the centre of its own hand, wrist motion is vertical when seated.
        if g=='hand':
            assert min(abs(b[0]),abs(b[3]))>.123*1000 and b[0]*b[3]>0
            assert max(abs(b[0]),abs(b[3]))<313 and b[2]>258 and b[5]<385
        else:
            assert max(abs(b[0]),abs(b[3]))<258 and b[2]>-231 and b[5]<319
            if g=='head':
                rad=math.sqrt(sum(k*k for k in (max(abs(b[0]),abs(b[3])),max(abs(b[1]-535),abs(b[4]-535)),max(abs(b[2]),abs(b[5])))))
                assert rad<230
        out.append([tag,g,*[round(v,8) for v in b]])
    for e,s in world:
        k=e['id']
        g='head' if e['joint']in ('head','yaw') else 'hand'if k.startswith('G')or k=='F03'else'arm'if k.startswith(('W','D','A'))else 'base'
        if e['tag'].startswith('W35C/'):g='arm'
        add(e['tag'],g,s)
    for j,c in enumerate(lines().values(),1):add('J%02d'%j,'line',sheath(c,c['d']))
    assert len(out)==544
    for k,boxes in groups.items():
        limits=[(min if i<3 else max)(q[i]for q in boxes)for i in range(6)]
        print(k,len(boxes),[round(v,3)for v in limits],flush=True)
    save('BR/damper/footprint.csv',[['实例','分组','xmin','ymin','zmin','xmax','ymax','zmax'],*out])
if __name__=='__main__':check()
