"""Load paths of J, P and P2. Elastic shaft/post check and independent fits.
Linear small-deflection screens; no preload, bearing drag or fatigue rating.
"""
from brplay import *
from brgate import read
from brgate import r
import math
from math import pi,cos,sin,radians,hypot
import collections
from decimal import Decimal
def shaft(a,b,d,e=200000,ri=0):
    # Compliance in mm/N at the tip of a simply supported shaft.
    # a is span, b is overhang. Use d across all elements as a soft bound.
    return (a+b)*b*b/(3*e*(pi/64)*(d**4-ri**4))
def pairload():
    info=[];v=[]
    for tag,x,base,od,diam,run,tol,post in [
      ('R6 原耳',238.5,233.75,5.10,4.99,.0025,.002,8.),
      ('J 轴套',238.5,234.4,4.994,4.99,.0025,.002,8.),
      ('J 研配目标',238.5,234.4,4.993,4.99,.0015,.001,8.),
      ('P 悬伸',255.25,233.75,5.10,4.99,.003,.002,24.75),
      ('P 加轴套假设',255.25,234.4,4.994,4.99,.003,.002,24.75),
      ('P2 支承',259.35,255.05,21.006,21.,.001,.002,6.30),
      ('P2 研配目标',259.35,255.05,21.002,21.,.0005,.001,6.30)]:
        offset=x-base
        gap=(od-diam)/2
        loose=gap*(1+2*offset/(base-(201.6 if base==234.4 else 202.25))) if not tag.startswith('P2')else gap
        angular=gear(centre)[0]
        # P2: efficiency of bearing + tilt is an extra independent input,
        # not derivable from the catalogue designation.
        radial=(.004 if tag=='P2 支承'else .0015)if tag.startswith('P2')else 0.
        # Unloaded selected setup allowance is in addition to the retained fits.
        for N in [0,6.,12.0601357,12.914862,13.4]:
            F=N*sin(radians(angular))
            # Worst orientation projection of the 2-journal span on the line of centres.
            c1=shaft(base-(201.6 if base==234.4 else 202.25),offset,diam)if not tag.startswith('P2')else shaft(0.,offset,9.8,69000,6.3)
            c2=shaft(0.,post,5.,69000,2.6)/2.
            # Gap and material-driven displacement are separate. Rigid plate, equal post sharing.
            bend=F*c1;stand=F*c2
            delta=loose+run+radial+tol+bend+stand
            low,high=centre-delta,centre+delta
            l=gear(low)[1]-.004;h=gear(high)[1]+.004
            verdict='角点内'if delta<=.007 and l>=.025 and h<=.050 else '需重新定位'
            info.append([tag,N,*fp([F,offset,1000*loose,1000*run,1000*radial,1000*tol,1000*bend,1000*stand,1000*delta,l,h]),verdict])
        # Elastic shift under a single-post load and oblique mesh. Does not
        # include W31 plate flex, tilt misalignment or screw slip.
        for rho,N in product((.5,1.),(12.0601357,13.4)):
            V=N*rho;M=V*post
            s=pi/64*(5**4-2.6**4)
            stress=M*2.5/s
            defl=V*shaft(0.,post,5.,69000,2.6)
            v.append([tag,rho,N,*fp([post,stress,defl*1000]),'弹性项，未计预紧、侧滑和立板挠曲'])
    csv('runout','配置,齿面力N,分离力N,悬伸mm,支承漂移微米,孔隙微米,轴承与倾角预留微米,安装微米,轴挠微米,双柱挠微米,叠加微米,侧隙下界mm,侧隙上界mm,判定',info)
    csv('posts','方案,单柱分担,齿面力N,跨距mm,柱根弯应力MPa,柱端全力挠度微米,限制',v)
    print('radial',[(r[0],r[10],r[-1])for r in info if r[1]==13.4])
    assert all(r[-1]=='需重新定位'for r in info if r[0]=='R6 原耳')
    assert all(r[-1]=='角点内'for r in info if '研配目标'in r[0])
def match():
    # Peak-to-peak translation of each running clearance at the rope.
    panels=[];corner=[];base=[]
    def lost(gear_j,w37,d11,hole,pin,tab,clutch,last,R):
        return [R*gear_j/(14.141*12/27),R*w37/5.10,2*R*d11/4.98,2*R*hole/5.96,
                R*pin/3.,R*tab/4.10,R*1.25*radians(clutch),last]
    for name,j,d,w,hole,pin,tab,angle,end,R in [
     ('平行销槽散装',.05,.004,.012,.001,.100,.100,.08,.012,8.2),
     ('弹簧销槽上差',.05,.004,.012,.001,.400,.100,.08,.012,8.2),
     ('P2 名义',gear(centre)[1],.003,.010,.001,.003,.004,.06,.010,8.),
     ('P2 各项取满',.05,.004,.012,.001,.003,.004,.08,.012,8.2),
     ('P2 二次选配',.044,.003,.010,.001,.003,.004,.06,.010,8.2),
     ('P2 磨后对照',.046,.005,.012,.002,.006,.006,.08,.012,8.2)]:
        route=lost(j,w,d,hole,pin,tab,angle,end,R)
        length=sum(route)
        panels.append([name,*fp([*route,length,.14-length]),'空程内'if length<=.14 else'超差'])
    csv('otl-play','配置,齿隙mm,W37等效mm,D11等效mm,轴孔mm,限制器内槽mm,外爪槽mm,单向接合mm,绳头与余量mm,总空程mm,剩余mm,状态',panels)
    print('rope',[(q[0],q[9])for q in panels])
    # Orientation-independent alignment screen. Shafts and tangential slots
    # must also have enough room to allow the measured offset to turn.
    for label,settings in [
     ('散配',[(.025,.06),(.006,.020),(.002,.02),(.001,.01),(.0,.2),(.0,.2),(.04,.25),(.005,.03),(7.8,8.2)]),
     ('收紧上差',[(.025,.044),(.006,.010),(.002,.003),(.0005,.001),(.002,.003),(.003,.004),(.04,.06),(.005,.010),(7.8,8.2)])]:
        for inputs in product(*settings):
            v=sum(lost(*inputs));hinge=min(inputs[4],inputs[5])/2
            corner.append([label,*fp([*inputs,v,.14-v,hinge]),'超差'if v>.14 else '空程内'])
    csv('otl-pairs','装配,齿隙,W37径隙和,D11径隙和,新轴孔差,销槽差,外爪槽差,单向空回度,端部余量,半径,合计mm,余量mm,各槽可容偏位mm,空程',corner)
    assert all(q[-1]=='空程内'for q in corner[512:])
    for u,v,e in product((.002,.003,.008,.020,.100),(.003,.004,.010,.030,.150),(.0005,.001,.002,.004,.008,.015,.03)):
        val=sum(lost(.044,.010,.003,.001,u,v,.06,.010,8.2))
        align=min(u,v)/2-e
        verdict='两项内'if align>=0 and val<=.14 else '空程'if align>=0 else '偏心与空程'if val>.14 else '偏心'
        base.append([u,v,e,r(align),r(val),verdict])
    csv('otl-align','内槽差mm,爪槽差mm,相对轴心偏差mm,单侧余量mm,总空程mm,状态',base)
    print('hybrid',collections.Counter(r[-1] for r in base),max(q[2]for q in base if q[-1]=='两项内'))
def torque():
    # 1 mNm allowance must include journal, seals and bracket drag at the input.
    out=[]
    for mu,load,bearing,temp in product((.01,.025,.05,.08),(.5,2.,6.,12.),(.05,.20,.5,1.),(-.03,0.,.03)):
        extra=mu*load*2.495+bearing
        lo=(44.1*(1+temp)-extra)/8.2
        hi=(53.9*(1+temp)+extra)/7.8
        out.append([mu,load,bearing,temp,*fp([extra,lo,hi]),'漂移预算内'if extra<=1 else '拒绝'])
    csv('otl-loss','轴套摩擦假设,合计反力N,轴承阻力mNm,附加温漂,附加矩mNm,等效下限N,等效上限N,筛选',out)
    print('loss',len(out),sum(q[-1]=='拒绝'for q in out))
    # Use the calculated CAD centres and reserves, same gravity basis as brmass.
    result=[];mods=[]
    for code,tag in [('R6','r6'),('J','journal'),('P','otl'),('P2','bridge'),('P3','tube')]:
        stock=read('BR/damper/'+tag+'-inventory')
        mass=sum(float(q[2])for q in stock)
        for side in ('1','-1'):
            a=[q for q in stock if q[6]==side]
            g=np.array([float(q[2])for q in a]);G=g.sum()
            Y,Z=np.average([list(map(float,q[4:6]))for q in a],weights=g,axis=0)
            effective=sum(float(q[2])*(int(q[7][-1])/3 if q[7].startswith('stage')else float(q[7].startswith('finger')or q[7]=='hand'))for q in a)
            for L in (0,218):
                mx=3.38 if L else 2.75
                N=9.81e-6*hypot(1.05*G*Z+150*384,1.05*(G*(382-Y)+L*effective)+150*(149+L))
                room=(mx-N)/(9.81e-6*1.05*.299e3)
                result.append([code,side,L,*fp([mass,G,effective,Y,Z,N,mx,mx-N,room]),'标称内'if N<=mx else '阻断'])
        # Keep all base items and add the family delta to the dynamic-mechanism group.
        base=12292.414386488
        names=[int(q[2])for q in read('BR/damper/r6-weigh')]
        alternative=math.ceil((float(read('BR/damper/r6-weigh')[-1][1])+mass-base)*1.004)
        target=sum(names[:-1])+alternative
        if tag=='tube':target=sum(int(q[2]) for q in read('BR/damper/tube-weigh'))
        for load in (0,150):
            mods.append([code,load,*fp([mass,12500-mass-load]),target,target+load,12500-target-load,
                         '实称复核'if target+load<=12500 else '需减量'])
    csv('otl-moment','配置,侧,伸腕mm,含电池g,单臂g,等效腕g,Y,Z,静矩加成Nm,上界Nm,余量Nm,299mm等效增重g,核验',result)
    csv('otl-mass','配置,载荷g,名义空重g,名义余量g,分组上限g,上限含载荷g,上限余量g,状态',mods)
if __name__=='__main__':
    import math
    pairload();match();torque()
