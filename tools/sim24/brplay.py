"""24D-R6 lost travel at the rope, not just the two gears. Lengths in mm.
This is a measurement contract, not the capability of an unknown supplier.
The bracket holes stay at 14.19. D02/03 are displaced -0.042 at assembly.
"""
import numpy as np
import math as m
from itertools import product
import brpinion as g
from brgate import fp,write
centre=14.148
shift=centre-g.span
def csv(k,h,a):write('damper/'+k,h,a)
def gear(a):
    b=13.5*m.cos(g.alpha)
    w=m.acos(b/a)
    j=2*a*(g.invol(w)-g.invol(g.alpha)-2*.7*m.tan(g.alpha)/27)
    ratio=(sum(m.sqrt(g.props(n)[2]**2-g.props(n)[1]**2)for n in (12,15))-a*m.sin(w))/(m.pi*m.cos(g.alpha))
    return m.degrees(w),j,ratio
def chain(a,j,R,d4,w2,phi,e):
    # Peak-to-peak relative motion. Four cross-hole interfaces at minimum
    # span 4.98 mm and two tangential gaps on the positive W37 connection.
    vals=[R*j/(a*12/27),2*R*d4/4.98,R*w2/5.10,R*15/12*m.radians(phi),e]
    return [*vals,sum(vals),.14-sum(vals)]
def play():
    gears=[]
    for a in (14.13,centre-.007,centre,centre+.007,g.span,14.22):
        w,j,c=gear(a)
        signed,overlap=g.mesh(np.linspace(0,m.pi/6,361),a,d=96)
        gears.append([*fp([a,w,j,j-.004,j+.004,c,a-13.95,signed]),361,overlap,
            '成组候选'if j-.004>=.025 and j+.004<=.050 and c>=1.20 and not overlap else '保留对照'])
    csv('r6-gears','运转中心距mm,压力角度,理想侧隙mm,扣差下界mm,加差上界mm,重合度,径向间隔mm,符号距离指标,相位,穿入,筛选',gears)
    assert sum(q[-1]=='成组候选'for q in gears)==3
    hist=[];nodes=[]
    def case(label,a,j,R,d,w,c,e):
        paths=chain(a,j,R,d,w,c,e)
        ok=.025<=j<=.060 and paths[-1]>=0
        return [label,*fp([a,j,R,d,w,c,e,*paths]),'条件内'if ok else '拒绝']
    for values in [
      ('原销与原轴距',14.19,gear(14.19)[1],8.2,.04,.02,.08,.012),
      ('只校齿距',centre,gear(centre)[1],8.2,.04,.02,.08,.012),
      ('R6 配组名义',centre,gear(centre)[1],8,.006,.010,.06,.01),
      ('R6 分项上界',centre-.007,.05,8.2,.008,.012,.08,.012),
      ('齿隙0.060其余取满',centre-.007,.060,8.2,.008,.012,.08,.012),
      ('单向接合0.25度',centre-.007,.05,8.2,.008,.012,.25,.012),
      ('锚端松弛0.030',centre-.007,.05,8.2,.008,.012,.08,.030)]:
        hist.append(case(*values))
    title='装配,工作中心距,实测齿隙,绳半径,横销四处径隙和mm,W37两处径隙和mm,离合空回度,绳与读数余量mm,齿对mm,横销mm,W37传递mm,单向接合mm,末端mm,总空程mm,余量mm,结果'
    csv('r6-lost',title,hist)
    assert hist[3][-1]=='条件内' and hist[4][-1]=='拒绝'
    # Total backlash with runout in service is the required actual dimension.
    for name,settings in [
       ('原规格',[(14.16,14.22),(-.004,.004),(7.8,8.2),(.02,.04),(.01,.02),(.04,.25),(.005,.030)]),
       ('R6 选配',[(centre-.007,centre+.007),(-.004,.004),(7.8,8.2),(.004,.008),(.006,.012),(.04,.08),(.005,.012)])]:
        for a,j,*v in product(*settings):nodes.append(case(name,a,gear(a)[1]+j,*v))
    csv('r6-chain',title,nodes)
    assert all(v[-1]=='条件内'for v in nodes[128:]) and any(v[-1]=='拒绝'for v in nodes[:128])
    print('R6 play',hist[3][13:15],sum(v[-1]=='拒绝'for v in nodes),flush=True)
def thermal():
    # Comparative material expansion assumptions only. Not GB tolerances.
    # Al vs steel, POM vs steel, and unknown gear material sensitivity.
    a=[]
    for part,alpha,t0,slotted in [('W32 原孔',100,1.995,False),('W32 长圆',100,1.995,True),
                                    ('W41 原孔',23,1.995,False),('W41 长圆',23,1.995,True)]:
        for T,u in product((-30,-20,-10,-5,0,5,10,20,30,45),(0,.001)):
            gap=2*(1+alpha*1e-6*T)-t0*(1+12e-6*T)
            offset=abs(5.12*(alpha-12)*T*1e-6)+u
            avail=gap/2+(.06 if slotted else 0)-offset
            # Downstream W41 treated separately. If transverse gap exceeds
            # .012 combined, even a surviving slot does not clear the chain.
            pair=gap+.005+(23*2-12*t0)*1e-6*T
            why='卡滞风险' if min(gap,avail)<0 else ('空程需重测'if pair>.012 else '几何内')
            a.append([part,T,u,*fp([gap,offset,avail,pair]),why])
    csv('r6-slot','接口,相对20度温差K,叠加偏心mm,切向直径差mm,孔距偏位mm,径向净余mm,两孔径隙和mm,初筛',a)
    assert any(q[-1]=='卡滞风险'for q in a if q[0]=='W32 原孔')
    assert any(q[-1]=='空程需重测'for q in a if q[0]=='W32 长圆')
    b=[]
    for material,k in [('类钢',12),('类铝',23),('高膨胀对照',100)]:
        for T,da,de in product((-30,-20,-10,-5,0,5,10,20,30,45),(-.004,.004),(-.004,.004)):
            # Approximate equivalent axis distance: aluminium plate + pinion;
            # comparison gear 15T may have another radial expansion.
            a0=centre+da
            shiftT=a0*15/27*(23-k)*1e-6*T
            eff=a0+shiftT
            j=gear(eff)[1]+de
            status='齿隙待复核' if not .025<=j<=.05 else '初筛内'
            b.append([material,k,T,da,de,*fp([shiftT,eff,j]),status])
    csv('r6-heat','假设,膨胀系数ppmK,相对20度温差K,装调偏差,齿形偏差,等效轴距变化mm,等效中心距mm,侧隙mm,初筛',b)
    assert any(row[-1]!='初筛内'for row in b)
    print('thermal',len(a),len(b),flush=True)
if __name__=='__main__':play();thermal()
