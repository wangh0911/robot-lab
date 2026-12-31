"""Internal diaphragm alternative. Does not modify the mass or routes of 24D.
Compare two effects: a smaller panel bay and flexure of its support.
Uses an assumed simply supported beam under the full local load; edge elasticity
and bond retention remain explicit exclusions. Positive movement is into the box.
"""
from brpanels import navier
from brskin import *
from brgate import read as rows24,r,fp,write
from brd import D as dst
from itertools import product
import numpy as np
def form(h):
    return [(52.1,43.1),(-52.1,43.1),(-52.1,-43.1),(52.1,-43.1),
            (52.1,h-43.1),(h-52.1,h-43.1),(h-52.1,43.1-h),(52.1,43.1-h)]
def study():
    a=[]
    for n,h in product((4,6,8,10,12),(10,12,14,16,17,18,20)):
        step=246.4/(n+1)
        t=.8
        V=(2*104.2+86.2-2*h)*h*t
        g=V*.00105*n
        for F,E in product((.5,2.,10.),(1900.,1330.)):
            for span in (104.4,86.4):
                w=navier(step,span,.8,E,.36,1.05,1.5,F,20,81)[0]
                P=F+1.05e-6*1.5*9.81*(step*span*.8+V)
                J=t*h**3/12
                u=P*span**3/(48*E*J)
                a.append([n,h,round(step,6),span,F,E,*fp([w,u,w+u,P*span*h/(8*J),g,g+2.5]),
                          '保留' if w+u<=.36 else '无余量' if w+u<=.4 else '超界'])
    write('damper/ribs','片数,肋深mm,节距mm,跨度mm,按压N,假设模量MPa,蒙皮mm,肋条mm,叠加mm,梁应力MPa,肋片g,加连接预留g,筛查',a)
    q=min((v for v in a if v[4]==2 and v[5]==1330 and v[3]==104.4 and v[12]=='保留'),key=lambda v:v[11])
    assert q[:2]==[8,18]
    return q
def generate():
    q=study()
    kit=skin()
    assert q[0]==8 and q[1]==18
    body=section(form(q[1]),.8)
    assert abs(volume(body)*.00105*8-q[10])<.0001
    m=export(dst/'HL3.step',body,1)
    doc=ezdxf.new('R2010');doc.units=4;d=doc.modelspace()
    d.add_lwpolyline(form(18),close=True)
    doc.layers.add('NOTES',color=2)
    for j,s in enumerate(['24D + HL3    SHEET 0.80    QTY 8    MM    REVIEW ONLY',
        '104.20 x 86.20   WEB 18   ADHESIVE 0.10 NOMINAL',
        'CORNERS EDGES INSERTS AND BOND TEST OPEN']):
        d.add_text(s,dxfattribs={'layer':'NOTES','height':2.1}).set_placement((-52,56-4*j))
    doc.saveas(dst/'HL3.dxf')
    assert not ezdxf.readfile(dst/'HL3.dxf').audit().has_errors
    allp=[kit['H05'],move(kit['H06'],(0,0,57.4))[0]]
    for sign in (1,-1):
        _,p=move(kit['HL1'],(123.6*sign,0,0),'x');p[2]*=sign
        allp.append(B.xform(kit['HL1'],p))
    cases=[]
    X=[]
    for i in range(1,9):
        x=-123.2+i*246.4/9
        obj=move(body,(x,0,0),'x')[0]
        dist=BRepExtrema_DistShapeShape(obj,allp[0]);assert dist.IsDone()
        overlap=sum(intersection(obj,v) for v in allp)
        assert abs(dist.Value()-.1)<.0001 and overlap<1.e-6
        cases.append([i,r(x),len(allp),r(overlap),r(dist.Value()),r(volume(body)*.00105)])
        X.append(x);allp.append(obj)
    write('damper/diaphragms','肋片,中心Xmm,前序检查件数,相交mm3,胶隙mm,每片g',cases)
    export(dst/'D-Face-HL3.step',combined(allp),len(allp))
    js('hl3',dict(xs=X,part=mesh(body)))
    nominal=float(rows24('BR/damper/mass')[0][2])
    print('HL3',q,'loaded',nominal+.15+q[11]*.001,flush=True)
if __name__=='__main__':generate()
