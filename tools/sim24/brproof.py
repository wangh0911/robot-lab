"""Independent analytic cross-checks and installation targets for the D deck."""
from brgate import *
from brdyn import window,nosetime,pitch
from math import pi,cos,sin,radians,hypot,sqrt,floor,ceil
import numpy as np
def bounds():
    # Reconstruct the available travel in the W35 reference without assuming its
    # 10.8 m/s² profile holds pointwise in the coupled system.
    q=replace(HOME,drive=True,F=11.35)
    E=evaluate(q)
    era=E['catch']-2.62-pitch*1000
    assert era>.75
    assert window/.20-nosetime>0
    summary=read('BR/damper/dynamic-summary')
    d=np.array([list(map(float,row))for row in summary])
    vals=[
      ('退爪末位','mm',era,.75,3,'在失电后 9.70 ms 加机械回位飞行结束时量位移'),
      ('候选窗口前速度','mm/s',sqrt(16.756**2+21600*(E['catch']-2.62)),200.,4,'只计锁止前，完整入槽时段单调'),
      ('指端竖向','mm',E['drop'],E['drop'],6,'落点不含抓空或滑脱后飞行'),
      ('锚端吸能','mm',2.4,2.1,7,'既要容得下动态行程，也要验证材料吸能'),
      ('总绳力','N',50.,20.205,8,'含单向阻尼，另验锁止冲击'),
      ('单指法向需求','N',5,5,9,'双指摩擦假设 0.45，载物不得滑移'),
      ('支承反力','N',650,650,10,'孔边与接触压强另验'),
      ('回弹离座','mm',.020,.020,15,'设计筛值，回落时二次冲击需实测'),
      ('齿面合力含倍率','N',13.4,13.4,18,'以目录允许径向载荷作筛值，另验冲击')]
    res=[]
    for item,unit,ref,gate,j,tip in vals:
        x=d[1:,j].max()
        assert x<=gate+1e-8
        res.append([item,unit,*fp([ref,gate,x,gate-x,d[0,j]]),tip])
    write('damper/screen','指标,单位,参照,上限,阻尼组最差,余量,失效对照,验收',res)
    data=[]
    for kind in ('rest','move'):
        c=q if kind=='rest'else replace(MOVE,drive=True,F=11.35)
        z=evaluate(c);M=c.moment
        for n in (256,2048,32768):
            if kind=='rest':
                f=M*1000/c.u;p=c.radius/c.u
                x=np.linspace(0,z['compression'],n+1)
                available=z['energy']+f*(c.gap+x)+.5*c.F**2*c.Cf-.5*c.k*x*x
                test=z['catch']+p*(c.gap+x)+c.F*c.Cf+np.sqrt(2*c.Cf*np.maximum(0,available))
                upper=test.max()
            else:
                b=c.lash*1000/24+m.radians(c.v)*6+.5*c.Cmax
                D=c.drag*60
                x=np.linspace(0,z['pool']/(D-M),n+1)
                diss=np.where(x<=D*c.Cmax,.5*x*x/c.Cmax,D*x-.5*c.Cmax*D*D)
                usable=z['energy']+M*(b+x)-diss+.5*c.F**2*c.Cf
                test=z['catch']+c.radius*(b+x)/1000+c.F*c.Cf+np.sqrt(2*c.Cf*np.maximum(0,usable))
                upper=test[usable>=-1.e-8].max()
            assert upper<=z['drop']+1e-7
            data.append([kind,n+1,*fp([upper,z['drop'],z['drop']-upper])])
    write('damper/quadrature','状态,扫描点,独立扫描mm,解析界mm,差mm',data)
def gearing():
    tab=[]
    for mm,ratio,rated,modifier in product((7.8,8,8.2),(.55,.8,1.),(21,30,39),(.65,1.,1.3)):
        # At 30 rpm only, using the ideal rolling ratio. The curve away from this test
        # point, clutch deadband and reverse drag are absent from the vendor rating.
        d=1.e3*rated*modifier*ratio**2/(pi*mm**2)
        tab.append([mm,ratio,rated,modifier,r(d),r(1000*pi*.001*mm/ratio),r(d*.016756),r(d*.016756**2),
                    '点值内'if 75<=d<=115 else '点值拒绝'])
    write('damper/rating','鼓半径mm,阻尼轴转速比,30转额定mNm,状态倍率,点值阻尼Ns每m,测点线速mm每s,工作力N,工作热W,判定',tab)
    z=[]
    for k,vel in [('额定腕速',16.756),('故障计算',max(float(q[4])for q in read('BR/damper/dynamic-summary')[1:])),('积分收口',200.)]:
        for radius,d,cap in product((7.8,8.2),(75,95,115),(6.6,7.4,999)):
            v=vel*.001;omega=vel/radius*.8
            F=min(d*v,cap)
            t=F*radius/.8
            P=1.2*t/(7.5*cos(radians(20)))
            z.append([k,vel,radius,d,cap if cap!=999 else '无饱和',
                      *fp([omega*30/pi,t,F,P,v*F]),'径向拒绝'if P>13.4 else '另核曲线与冲击'])
    write('damper/shaft','工况,放绳mm每s,半径mm,设定阻尼,力平台N,阻尼轴rpm,要求mNm,绳侧N,齿面含20%N,瞬时热W,判定',z)
    rpm=max(q[5]for q in z if q[0]=='故障计算')
    no_cap=max(q[8]for q in z if q[0]=='故障计算')
    assert rpm>100 and no_cap>13.4
    a=[]
    for k,d,L,D,tau in [('D08',1.49,2.,4.99,7.4*8.2*1.2),('D11',1.49,2.5,4.99,7.4*8.2*1.2)]:
        shear=tau/(D*.5)/(2*pi*d*d/4)
        bearing=tau/(D*.5)/(2*d*L)
        a.append([k,tau,r(shear),r(bearing),'两面传力，单面、销孔挤压与胶合需复核'])
    write('damper/pin','销,要求Nmm,假设双剪MPa,名义承压MPa,缺口',a)
    print('damper rpm',rpm,'uncapped N',no_cap)
def orderlife():
    spec=read('spectrum')
    mm=np.array([float(q[9])for q in spec])
    x=[]
    for use,mmorder in [('配送日志均程',mm.mean()),('最长单',mm.max())]:
        for R,share,decline in product([7.8,8.2],[.5,1.],[.5,1.]):
            # One full turn in EACH direction is one catalog cycle.
            turns=mmorder/(4*pi*R)*.8*share
            equiv=100000*decline/turns
            x.append([use,r(mmorder),R,share,decline,r(turns),floor(equiv),floor(.3*equiv),floor(.7*equiv),
                      ceil(100000*turns),ceil(200000*turns),'只是行程换算，速度、温度、污染及停留不同'])
    write('damper/life','工况,单程总和mm,半径mm,本臂占比,目录循环折减,等效每单,十万循环等效单,三成观察点,七成复查点,十万单所需,二十万单所需,限制',x)
    # Re-project the prior paths in the latched posture. These metrics are not a
    # fresh contact run with the altered inertia. Full assembly x extent is unchanged.
    g=read('BR/damper/envelope')[0]
    assert abs(float(g[8])-624)<.001
    # Surface gap + 70N preload + inboard plate compliance, plus a cut-off for the arm datum.
    theta=(.06+70/2450+.00024*70)/53
    table=[]
    fore=535*theta
    for q in spec:
        assert float(q[8])==0 and float(q[14])==0
        table.append([*q[:4],q[5],q[8],q[9],q[15],q[16],r(theta*180/pi),r(fore),
                      r(float(q[15])-fore),r(float(q[16])+fore),'仅零位支承坐标偏差投影'])
    write('damper/replay','序列,任务,编号,物品,米,转肩,腕程,原间距,原落点,坐入角deg,仅刚体附加mm,扣减间距,叠加落点,边界',table)
    print('offset',fore,'worst mm',max(q[12]for q in table),'cycles',x[-2][6:11])
if __name__=='__main__':bounds();gearing();orderlife()
