"""Extra BR-12S acceptance chains, installation uncertainty and ageing sensitivities.
A drawing nominal is never evidence of a feasible installed fit."""
from brgate import *
import numpy as np
from math import ceil,floor
def stack():
    a=[];b=[]
    rng=np.random.default_rng(241650)
    def line(label,name,mode,lower,upper,edges,func,items):
        corners=np.array(list(product(*edges)))
        x=func(*corners.T)
        sample=rng.uniform(*np.asarray(edges).T,size=(100000,len(edges)))
        y=func(*sample.T)
        lo,hi=x.min(),x.max()
        assert y.min()>=lo-1e-7 and y.max()<=hi+1e-7
        a.append([label,name,mode,lower,upper,len(x),r(lo),r(hi),*fp(np.percentile(y,[1,50,99])),
                  int(np.sum((y<lower)|(y>upper))),len(y),'条件内' if lo>=lower-1e-10 and hi<=upper+1e-10 else '超界'])
        for (x,y),s in zip(edges,items.split(',')):b.append([label,mode,s,x,y])
    for k,span,stack,desc in [('R1',9.8,8.6,'从动轮8及两片0.30'),('R2',35.2,34,'两只轴承、轮毂及RW2和RW3'),('R3',42.2,41,'两臂板、法兰和两片1.00')]:
        for fit in (False,True):
            dc=.01 if fit else .08
            width=(1.10,1.12) if fit else (1.10,1.24)
            thick=(.99,1.01) if fit else (.94,1.04)
            ds=.02 if fit else .14
            # Independent rings can sit at either axial groove flank.
            label='选配'if fit else'散装'
            edges=[(span-dc,span+dc),width,width,thick,thick,(stack-ds,stack+ds)]
            for suffix,why,fn in [('a','内推余隙',lambda c,w,h,s,t,l:c-(w+h)/2-l),
                                  ('b','外推余隙',lambda c,w,h,s,t,l:c+(w+h)/2-s-t-l)]:
                line(k+suffix,why+' · '+desc,label,.04,.38,edges,fn,'槽距,内槽宽,外槽宽,内圈厚,外圈厚,总占长含热差')
    for selected in (False,True):
        mode='选配' if selected else'散装'
        def chain(k,name,lower,upper,raw,fit,fn,items):
            line(k,name,mode,lower,upper,fit if selected else raw,fn,items)
        chain('R4','制动转子方口内可用单侧余量',.025,.29,[(14.4,14.6),(10,10.2),(4.05,4.15),(0,.12)],
              [(14.48,14.52),(10,10.2),(4.08,4.12),(0,.035)],lambda k,h,t,o:(k-h-t)/2-o,'K,H,轮毂有效厚,定位偏心绝对值')
        chain('R5','零位成组法向间隙',.010,.060,[(-.05,.13),(-.05,.05),(-.06,.06),(-.03,.05)],
              [(.034,.040),(-.003,.003),(-.007,.007),(-.004,.008)],lambda z,y,t,w:z+y+t+w,'装后实读含支承,读数误差,热变及回位重复性,垫层厚变与永久压缩')
        chain('R6','R24各传动处总折算',.024,.070,[(0,.012),(0,.012),(0,.02),(0,.06),(.005,.060)],
              [(.0018,.0022),(.0018,.0022),(.0035,.0045),(.020,.026),(.014,.016)],
              lambda a,b,c,d,f:(a+b)*24/5.995+c*24/19.495+d*24/3.995/60+f,'K02总隙,K03总隙,K08双侧合成,K06总隙,轮缘传动剩余量')
        chain('R7','S3装后总回差含漂移',.024,.070,[(.025,.085),(-.004,.004),(-.01,.022)],
              [(.036,.045),(-.002,.002),(-.01,.022)],lambda a,b,c:a+b+c,'装后读数,读数误差,温度和使用漂移')
        chain('R8','肩转支路扭柔度 mrad/Nm',.70,1.30,[(.30,1.8),(-.15,.15),(-.1,.1)],
              [(.82,1.18),(-.04,.04),(-.07,.07)],lambda a,b,c:a+b+c,'装后读数,读数误差,温度和使用漂移')
        chain('R9','垫座合成刚度 N/mm',2450,3300,[(1400,5500),(-200,200),(-400,400)],
              [(2700,3050),(-80,80),(-160,160)],lambda a,b,c:a+b+c,'装后力位移斜率,综合误差,老化温度与频率效应')
        chain('R10','托点相对挠曲 mm/N',0,.080,[(.020,.110),(-.008,.008),(0,.020)],
              [(.026,.073),(-.002,.002),(0,.004)],lambda a,b,c:a+b+c,'整支实读,读数误差,服役增量')
        chain('R11','肩动挠曲 mm/N',0,.042,[(.015,.095),(-.006,.006),(0,.020)],
              [(.022,.036),(-.0015,.0015),(0,.004)],lambda a,b,c:a+b+c,'整支实读,读数误差,服役增量')
        chain('R12','实际接触中心 mm',53,67,[(50,70),(-.5,.5),(-3,3)],
              [(55,65),(-.5,.5),(-1.5,1.5)],lambda a,b,c:a+b+c,'压痕合力中心,读数误差,载荷与热漂')
        chain('R13','K08匹配直径隙',.0005,.004,[(2.995,3.015),(2.990,3.010),(-.002,.002)],
              [(2.9998,3.0002),(2.9978,2.9982),(-.001,.001)],lambda a,b,c:a-b+c,'配钻孔径,选磨销径,温差和误差合并')
        chain('R14','挡圈槽末端最小肩长',.80,1.25,[(1.46,1.74),(1.1,1.24),(0,.08)],
              [(1.58,1.62),(1.1,1.12),(0,.04)],lambda a,b,c:a-b/2-c,'端距,槽宽,倒角及误差')
        chain('R15','K01至挡圈槽肉厚',.85,1.2,[(4.76,5.04),(6.65,6.77),(1.1,1.24),(0,.06)],
              [(4.88,4.92),(6.68,6.72),(1.1,1.12),(0,.04)],lambda a,b,c,d:a-b/2-c/2-d,'中心距,键槽长,环槽宽,误差')
    write('fit','序号,特性,分组,下限,上限,角点,最差小,最差大,P01,P50,P99,均匀情景越界,样本,结论',a)
    write('fit-input','序号,假设,参数,下界,上界',b)
    print('fit',len(a),sum(q[5] for q in a),'conditional',[(q[0],q[6:8])for q in a if q[2]=='选配' and q[-1]!='条件内'],
          'unscreened',sum(q[2]=='散装'and q[-1]!='条件内' for q in a))
def pad():
    a=[]
    for q in read('BR/rest/seat'):
        if q[1]!='1.2':continue
        k=float(q[9])
        for foot,E,base in product([8,14,20],[60,90,110,130,150,180,220,300,400],[10000,50000,1.e9]):
            area=3*foot
            kp=E*area/2
            effective=1/(1/kp+1/k+1/base)
            z=evaluate(replace(HOME,k=effective,high=effective))
            a.append([q[0],q[5],r(k),foot,E,base,area,r(kp),r(effective),r(650/area),r(650/kp/2*100),
                     r(z['drop']),r(z['reaction']),'读数目标' if 2700<=effective<=3050 else '计算窗口' if 2450<=effective<=3300 else '超界'])
    write('pad','支承,位置mm,座体N每mm,受力长mm,压缩模量假设MPa,安装面刚度,面积mm2,垫N每mm,合成刚度,平均压强MPa,垫应变百分比,指端界mm,反力界N,结论',a)
    b=[]
    # 8 µm allowed permanent set under the gap condition after other uncertainties.
    for dwell,rate,perhit,incident,orders in product([.1,.5,1.],[.5,2.,10.],[.1,.5,1.],[100000,10000,1000],[10000,100000,200000]):
        h=dwell*orders/60
        # Reference creep rate in µm per 1000 loaded hours. No claim of applicability to PU.
        creep=rate*h/1000
        hits=orders//incident
        total=creep+perhit*hits
        low,high=0,200001
        while high-low>1:
            j=(low+high)//2
            if j*dwell/60000*rate+(j//incident)*perhit>=8:high=j
            else:low=j
        first=high if high<=200000 else None
        b.append([orders,dwell,rate,perhit,incident,r(h),hits,r(creep),r(total),first or '>200000',
                  '重选' if total>=8 else '仍须复测'])
    write('set','单数,每单受压分钟,千小时蠕变微米,每次压痕微米,异常间隔单数,受压小时,异常次数,蠕变微米,合计微米,到8微米单数,结论',b)
    print('pad',len(a),sum(q[-1]=='读数目标' for q in a),len(b),sum(q[-1]=='重选' for q in b))

def service():
    # Miner test spectrum extension for new parts. Duty of the actual logs has
    # no 65 degree cycles. Keep movement and stress envelopes distinct.
    olddata=read("spectrum")
    assert len(olddata)==96 and all(float(q[8])==0 for q in olddata)
    t=read('BR/twist');seat=read('BR/rest/seat');arm=read('BR/rest/arms/bridged')
    shaft_peak=max(float(q[8]) for q in t if q[0]=='12空心带槽')/12.5
    rs=max(float(q[12])for q in seat if q[1]=='1.2')/650
    ar=max(float(q[14])for q in arm if q[0]=='0.85')
    assert abs(shaft_peak-13.428275245)<.001
    fatigue=[]
    # Dimensionless reference amplitude at one million cycles, not a material curve.
    for n,incident,dyn,interval in product([10000,100000,200000],[100000,1000,10,1],[1.,1.5,2.],[1,10,100,0]):
        changes=0 if interval==0 else n//interval
        arrest=n//incident
        for name,low,high,ref,beta,routine in [
            ('RS1孔边',rs*70,rs*650,55.,4,2*n+changes),
            ('A01托点局部',ar*70,ar*650,55.,4,2*n+changes),
            ('S04-G键槽',shaft_peak*3.38,shaft_peak*12.5,140.,5,changes*2+n),
            ('K08单销',3.38*1000/19.495/(m.pi*2.998**2/4),12.5*1000/19.495/(m.pi*2.998**2/4),85.,5,changes*2+n)]:
            # One-sided cycling, with an additional 1.6 local multiplier on amplitudes.
            L=.5*1.6*low*dyn;H=.5*1.6*high*dyn
            d=routine*(L/ref)**beta/1e6;dh=arrest*(H/ref)**beta/1e6
            fatigue.append([name,n,incident,dyn,interval,routine,arrest,r(L),r(H),ref,beta,r(d),r(dh),r(d+dh),
                            '复核疲劳' if d+dh>=.5 else '假设下未到限'])
    write('fatigue','部位,单数,异常间隔,幅值倍率,肩摆间隔或零,常规次数,异常次数,常规幅MPa,异常幅MPa,百万次假设MPa,指数,常规损伤,异常损伤,合计,判定',fatigue)
    duty=[]
    for k in ['S06','S18']:
        limit=int(next(q[3]for q in read('maintenance')if q[0]==k and q[2]=='1'))
        for interval,f in product([0,1,10,100],[1.,3.,10.]):
            n=limit*interval/100/f
            duty.append([k,interval,f,m.floor(n)if interval else '',m.floor(n*.3)if interval else '',m.floor(n*.7)if interval else '',
                        '96单肩角程零，静态劣化另核' if not interval else '按130°往复折算，不计日历老化'])
    write('swings','部件,每隔单数或零,加速磨耗,估算到限单,建议首检单,换件预约单,说明',duty)
    print('fatigue',len(fatigue),sum(q[-1]=='复核疲劳'for q in fatigue))
if __name__=='__main__':stack();pad();service()

