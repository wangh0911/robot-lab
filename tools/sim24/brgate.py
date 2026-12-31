"""BR-12S alternative. N mm = mJ, mm, mrad and Nm. Conditional work envelopes only.
No brake, worm efficiency or assist energy credits. Named faults stay negative.
These numbers do not configure any hardware or change a SIM23/SIM24 controller.
"""
from itertools import product
import math as m
from dataclasses import dataclass,replace
import csv
import arrest as old
from balance import save,out

def read(n):
    with (out/(n+'.csv')).open(encoding='utf-8-sig') as f:return list(csv.reader(f))[1:]
def write(n,title,rows):save("BR/"+n+".csv",[title.split(','),*rows])
def r(x):return round(float(x),9) if m.isfinite(x) else ''
def fp(x):return [r(j) for j in x]

# Inclusive limits after measurement uncertainty, temperature, settling and wear.
# C includes all assemblies in the installed load path. F bounds the dual norm
# of the gravity + initial elastic imbalance after removing rigid rotation.
@dataclass(frozen=True)
class Case:
    enabled:bool=True   # stationary zero-shoulder pose, rest present
    v:float=0.
    u:float=53.
    gap:float=.060
    k:float=2450.
    high:float=3300.
    preload:float=70.
    a:float=10.8          # maximum relative down-acceleration before pickup
    delay:float=9.7
    payload:float=150.
    Cf:float=.080       # metric compliance >= largest eigenvalue of shifted FE
    Cmin:float=.70
    Cmax:float=1.30      # entire coupled transmission incl mounts
    F:float=11.
    Q:float=.50         # stored magnitude before trip
    adverse:float=.50   # of which opposing torque to unwind
    work:float=1.       # other releasable stored and residual work
    lash:float=.070
    drag:float=old.MIN_DRAG
    J:float=old.MAX_J
    slide:float=218.
    speed:float=16.756
    mu:float=.45
    pad:float=2.10
    loaded:float=.03818182
    split:bool=True
    root:bool=True
    drive:bool=False
    @property
    def mass(self):return .552+self.payload/1000
    @property
    def moment(self):
        return (.11 if self.drive else 0)+(3.27 if self.slide else 2.64)+(self.payload-150.)*.001*9.81*self.radius/1000
    @property
    def radius(self):return 535. if self.slide else 415.

HOME=Case()
MOVE=Case(enabled=False,v=.35,slide=0.,speed=0.,Cf=.042,Q=3.5)
def catch(c,samples=False):
    """W35-C worst *selected* tip after uncertainty. Phase test supplements, never
    relaxes, the continuous waiting-angle bound. No angular assist credited."""
    if not c.slide:return (.45,None,None,None,0)
    width=.466;mass=1.78;net=2.35
    slot=.0385-m.asin((width/2+c.loaded)/10.25)
    v,g,pitch=c.speed,1000*c.a,m.tau/48+.0008
    fit=m.sqrt(.84*mass/net/1e6)
    t=c.delay/1000+m.sqrt(1.1*mass/net/1e6)
    travel=v*t+.5*g*t*t
    last=travel+8.2*(pitch+2*(.0395-m.asin(.225/11)))
    spare=1000*(2*slot*7.8/m.sqrt(v*v+2*g*last)-fit)
    peak=c.a+1.45*((v*.001)**2+2*c.a*(last+.22)*.001)/(.002*c.pad)
    finger=.001*c.payload*peak/(2*c.mu)
    cord=c.mass*peak
    misses=0
    if samples:
        def at(s):return 2*s/(m.sqrt(v*v+2*g*s)+v)
        for radius in (7.8,8.2):
            for i in range(4096):
                for turn in range(2):
                    x=travel+radius*pitch*(turn+i/4096)
                    if at(x+radius*slot)-at(max(travel,x-radius*slot))>=fit:break
                else:misses+=1
    return last+2.62,spare,finger,cord,misses

def evaluate(c,phase=False):
    L,spare,finger,cord,misses=catch(c,phase)
    failures=[]
    def guard(ok,key):
        if not ok:failures.append(key)
    guard(c.payload<=150,'载荷')
    guard(c.split and not (c.slide and c.v),'双轴互锁')
    guard(c.root,'肩部承载链')
    if c.slide:
        guard(c.enabled,'零位托座')
        guard(c.a<=10.8 and c.speed<=16.756,'腕相对运动')
        guard(c.delay<=9.7 and c.loaded<=.03818182,'配组与响应')
        guard(spare>0 and misses==0,'入槽')
        guard(cord*2<=100,'安全绳')
        guard(finger<=5,'握持')
        guard(c.mu>=.45 and c.pad>=2.10,'接触条件')
    else:
        guard(c.v<=.35,'转肩超速')
        guard(c.drag>=old.MIN_DRAG,'常压片')
    guard(c.Cmin>=.70 and c.Cmax<=1.30,'实装扭柔度')
    guard(c.lash<=.070 and c.lash>=.024,'回差')
    guard(c.F<=(11.35 if c.drive else 11) and c.work<=1 and c.J<=235.28,'剩余能量')
    guard(c.Cf<=(.080 if c.slide else .042),'挠曲柔度')
    guard(c.Q<=(.50 if c.slide else 3.50) and c.adverse<=.50,'残余预扭')
    M=c.moment;R=c.radius;D=c.drag*60
    w=m.radians(c.v)
    # The full fall energy may feed other modes (a deliberately conservative coupling).
    E=c.work+500*c.mass*(c.speed*.001)**2+c.mass*9.81*L+.5*c.Cmax*c.Q**2+500*c.J*w*w
    U=.5*c.F**2*c.Cf
    b=c.lash*1000/24+w*6+c.Cmax*c.adverse
    rest=0.;compression=0.
    if c.enabled:
        guard(53<=c.u<=67 and .010<=c.gap<=.060,'托点与间隙')
        guard(2450<=c.k<=c.high<=3300 and c.preload<=70,'垫座特性')
        # x>=0 maximum support movement, y>=0 bounds any remaining bending
        # displacement by the norm sqrt(2 Cf Uflex). Even with the pad out of
        # contact, approach <= gap. Set E += releasable seat preload energy.
        E+=.5*c.preload*c.preload/c.k
        f=M*1000/c.u
        p=R/c.u
        A=E+f*c.gap+.5*f*f/c.k+U
        # Complete the squares and use the support function of the ellipse.
        drop=L+p*(c.gap+f/c.k)+c.F*c.Cf+m.sqrt(2*A*(p*p/c.k+c.Cf))
        compression=f/c.k+m.sqrt(2*A/c.k)
        # Upper force from Q^2/(2 Kmax) <= recoverable compression energy.
        rest=m.sqrt(2*c.high*(A+.5*f*f/c.k+f*m.sqrt(2*A/c.k)))
        torque=m.sqrt(2*A/c.Cmin)
        guard(rest<=650 and compression<=.25,'托座反力或行程')
    else:
        # x=s+Cq (mrad) after lash; friction slip s. For C<=Cmax:
        # D|s|+C q²/2 >= D x-Cmax D²/2. No simultaneous grip on two arms.
        Z=E+M*b+U
        A=Z+.5*c.Cmax*D**2
        n=D-M
        if n>0:
            p=R*.001
            x=max(0.,A/n-.5*c.Cf*n/p**2)
            drop=L+p*(b+x)+c.F*c.Cf+m.sqrt(2*c.Cf*max(0.,A-n*x))
            torque=M+m.sqrt(M*M+2*Z/c.Cmin)
        else:
            drop=torque=m.inf
            guard(False,'不能保持')
    # Keep the screening limit lower than the single-pin and key capacities.
    guard(torque<=12.5,'传动扭矩')
    guard(drop<=10,'指端行程')
    return dict(drop=drop,torque=torque,reaction=rest,compression=compression,
                energy=E,pool=A,catch=L,window=spare,finger=finger,cord=cord,misses=misses,
                keys='、'.join(failures) or '条件内')

def formproof():
    a=[]
    ver=read('BR/rest/arms/versions')
    for code,label,_,g,w,_ in [['arm','原长孔',None,'0','0',None],*ver]:
        rows=read('BR/rest/'+('arms/'+code if code!='arm' else 'arm'))
        for h in (3,2,1.25,.85):
            z=[q for q in rows if float(q[0])==h]
            cf=max(float(q[12])for q in z)
            ct=max(float(q[7])for q in z if q[5]=='0')
            peak=max(float(q[14])for q in z)*650
            upper=.01+m.ceil(cf*1000)/1000
            vals=evaluate(replace(HOME,Cf=upper))
            a.append([code,label,float(w),h,len(z),*fp([ct,cf,peak,upper,vals['drop']]),
                      '保留双窗' if code=='bridged'else '静态过界' if peak>150 else '备选'])
    write('windows','编号,第一孔,增重g,单元尺寸mm,工况,转肩柔度,换算托点柔度,650N局部峰MPa,计入0.010余量,指端mm,处理',a)
    assert min(q[2]for q in a if q[3]==.85 and q[9]<=10 and q[7]<=150)==float(ver[0][4])
    a=[]
    for k,label in [('torsion','原轴'),('torsion12','12空心'),('torsion-G','12空心带槽')]:
        for q in read('BR/'+k):
            if float(q[4])!=1.1 or q[5]!='2':continue
            U=float(q[13])
            a.append([label,q[0],q[3],q[7],*fp([U,U*old.bound(150,218,0)[0],U*HOME.moment,
                      float(q[17])*12.5,float(q[18])*12.5]),'仅位移灵敏度，尖角接触未定'])
    write('twist','轴型,施力截面,跨度mm,自由度,柔度mrad每Nm,原3.222Nm扭角mrad,新3.27Nm扭角mrad,12.5Nm单元P95MPa,12.5Nm峰MPa,边界',a)

def drive():
    # Minimum effective bearing height assumed after deburring and radii.
    a=[]
    for k,Q,z,l,w,h,cap in [
        ('K01',4.12,5.995,6.40,2.994,1.12,210),
        ('K02',12.50,5.995,11.60,2.9995,1.72,130),
        ('K02轴侧',12.50,5.995,11.60,2.9995,1.54,210),
        ('K03',12.50,5.995,23.80,2.9995,1.12,130),
        ('K04',1.30,3.995,7.8,1.994,.75,210),
        ('K05',1.30,3.995,3.90,1.994,.75,210),
        ('K06',.255,3.995,2.90,1.994,.75,210),
        ('K08旧销',12.50,19.495,11.6,2.498,1.15,100),
        ('K08',12.50,19.495,11.60,2.998,1.38,100)]:
        for factor in (1.,1.1,1.2,1.3,1.5):
            load=factor*Q*1000/z
            shear=m.pi*w*w/4 if k.startswith('K08')else w*l
            q=load/(l*h);tau=load/shear
            a.append([k,Q,factor,z,l,w,h,*fp([load,shear,tau,q]),135,cap,
                      r(min(135*shear,cap*l*h)*.001*z),'名义筛入'if tau<=135 and q<=cap else '过界'])
    assert all(q[-1]=='名义筛入'for q in a if q[2]==1.)
    assert any(q[0]=='K08旧销'and q[2]==1.1 and q[-1]=='过界' for q in a)
    assert all(q[-1]=='名义筛入'for q in a if q[0]!='K08旧销' and q[2]<=1.2)
    write('drive','件,力矩Nm,集中倍率,半径mm,工作长mm,宽径mm,有效承高mm,切向N,剪切面积mm2,剪应力MPa,承压MPa,剪限假设,承压假设,名义容量Nm,评价',a)
    # Compare real shaft spline load transfer issues, no optimistic pin load sharing.
    v=[]
    for k,seat,z,g in [('K02',.002,5.995,1),('K03',.002,5.995,1),
                       ('K08',.004,19.495,1),('K06',.024,3.995,60),('齿侧折算',.015,24.,1)]:
        v.append([k,seat,z,g,r(24*seat/(z*g))])
    write('lash','传力段,名义总游隙mm,半径mm,后级减速,折为轮缘mm',v)
    assert .024<sum(q[-1]for q in v)<.045

def scenarios():
    return [
      ('零位托座',HOME),('收腕转肩',MOVE),('静重力',replace(HOME,a=9.81)),
      ('托座拆除',replace(HOME,enabled=False,Q=3.5)),
      ('原长孔',replace(HOME,Cf=.129)),('托点滑移',replace(HOME,u=49)),
      ('永久压缩',replace(HOME,gap=.20)),('柔软垫',replace(HOME,k=1200)),
      ('硬化垫',replace(HOME,k=3500,high=4200)),('剩余预扭',replace(HOME,Q=3.5)),
      ('预载过大',replace(HOME,preload=170)),('响应滞后',replace(HOME,delay=12)),
      ('加速度超界',replace(HOME,a=12)),('入槽时窗耗尽',replace(HOME,a=14)),
      ('握持不足',replace(HOME,mu=.35)),('缓冲过薄',replace(HOME,pad=1.8)),
      ('重物250克',replace(HOME,payload=250)),('两轴同时',replace(HOME,enabled=False,v=.35,Q=3.5)),
      ('原转肩1度每秒',replace(MOVE,v=1.)),('两倍转速',replace(MOVE,v=.7)),
      ('常压片丧失',replace(MOVE,drag=0)),('过软轴系',replace(MOVE,Cmax=2.)),
      ('过硬轴系',replace(MOVE,Cmin=.4)),('额外储能',replace(MOVE,work=8)),
      ('齿隙增大',replace(MOVE,lash=.12)),('转子惯量增大',replace(MOVE,J=352)),
      ('承载路径断裂',replace(HOME,root=False))]
def cases(drive=False):
    def config(c):
        if not drive:return c
        return replace(c,drive=True,F=(11.35 if c.F==11 else c.F))
    pre='damper/' if drive else ''
    names=dict(enabled='有托座',v='转速',u='力臂',gap='间隙',k='刚度下界',high='刚度上界',preload='预压',
               a='相对加速度',delay='响应',payload='克',Cf='挠曲柔度',Cmin='扭柔度下界',Cmax='扭柔度上界',F='不平衡力',
               Q='初始扭矩',adverse='不利扭矩',work='剩余功',lash='回差',drag='常压片',J='惯量',slide='伸腕',
               speed='腕速',mu='摩擦',pad='缓冲',loaded='偏置',split='单动',root='承载连续',drive='装阻尼')
    keys=['drop','torque','reaction','compression','energy','pool','catch','window','finger','cord']
    header='情景,指端界mm,传动Nm,反力N,座压缩mm,初能mJ,能量项mJ,腕界mm,时窗余ms,单指N,绳N,失捕相位,结论,'
    a=[]
    for label,c in scenarios():
        c=config(c)
        z=evaluate(c,True)
        numbers=[r(z[k]) if z[k]!=None else '' for k in keys]
        if not c.root:numbers=['']*len(keys)
        a.append([label,*numbers,z['misses'] if c.slide and c.root else '',z['keys'],*c.__dict__.values()])
    assert [z[0]for z in a if z[12]=='条件内']==['零位托座','收腕转肩','静重力']
    write(pre+'cases',header+','.join(names.values()),a)
    b=[]
    for c,levels in [(HOME,dict(u=(53,60,67),gap=(.01,.04,.06),k=(2450,2800,3300),a=(9.81,10.8),payload=(0,75,150),
                                delay=(8,9.7),Cf=(.07,.08),preload=(0,70),Q=(0,.5),F=(9,11))),
                     (MOVE,dict(v=(0,.2,.35),lash=(.024,.045,.07),payload=(0,75,150),Cf=(.035,.042),Q=(.5,3.5),
                                 J=(60.32,235.28),Cmin=(.7,1.),Cmax=(1.,1.3),F=(9,11)))]:
        c=config(c)
        group='零位托座' if c.slide else '收腕转肩'
        data=[]
        for pt in product(*levels.values()):
            val=config(replace(c,**dict(zip(levels,pt))))
            if val.Q==0:val=replace(val,adverse=0.)
            w=evaluate(val)
            assert w['keys']=='条件内' and w['drop']<=evaluate(c)['drop']+1e-7
            data.append([group,*fp([w[k]for k in keys[:4]]),*val.__dict__.values()])
        b.extend(data)
        z=evaluate(c)
        print(group,len(data),*fp([z[k]for k in keys[:4]]),flush=True)
    write(pre+'corners','模式,指端界mm,传动Nm,反力N,座压缩mm,'+','.join(names.values()),b)

if __name__=='__main__':
    formproof();drive();cases();cases(True)

