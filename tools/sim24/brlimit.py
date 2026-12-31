"""24D torque window and reverse checks. No unmeasured part is qualified.
Map rope-side requests to an intermediate friction limit. No friction coefficient
or off-catalog torque curve here is measured. --damper required for transient model.
"""
from brdyn import *
from math import cos,radians
from collections import Counter
def field():
    peak=max([max(float(v[4])for v in read('BR/damper/dynamic-summary')[1:]),
              max(float(v[7])for v in read('BR/damper/bias-grid')),
              max(float(v[5])for v in read('BR/damper/explore'))])
    te=[]
    # Intervals from the full set of corner conditions. Efficiency eta describes
    # power transmitted from the small gear to the damper in forward payout.
    for low,hi,r1,r2 in [(6.6,7.4,7.8,8.2),(6.6,7.4,7.95,8.05),(5.0,7.4,7.8,8.2)]:
        for loc,e1,e2 in [('小轮前',1.,1.),('阻尼轴',1.,1.),('阻尼轴',.94,.98),('阻尼轴',.90,.98),('阻尼轴',.85,1.)]:
            ratio=1. if loc=='小轮前'else .8
            # F = tau_i * gain / (R * eta). Test the pair of opposite corners.
            tmin=low*r2*e2/ratio;tmax=hi*r1*e1/ratio
            mid=.5*(tmax+tmin)
            te.append([loc,low,hi,r1,r2,e1,e2,*fp([tmin,tmax,mid,100*(tmax-tmin)/(tmax+tmin)]),
                '交集为空' if tmin>tmax else '仅试验降限'if low<6.6 else'须全程实测'])
    write('damper/clamp','限力位置,目标低N,目标高N,半径低mm,半径高mm,效率低,效率高,需达mNm,不得超mNm,中位mNm,对称允许偏差百分比,状态',te)
    opts=[]
    for name,speed in [('正常',16.756),('零偏组',108.101191386),('带预载',peak),('退爪限速',200.)]:
        for radius,eta,rat in product([7.8,8.,8.2],[.90,.94,.98,1.],[.8]):
            omega=rat*speed/radius
            low=min(75.*speed/1000,6.6);high=min(115.*speed/1000,7.4)
            force=115.*speed/1000
            tmp=[omega*30/pi,low,high,low*radius*eta/rat,high*radius*eta/rat,high*speed*.001,
                 1.2*high*radius/(6*cos(radians(20))),1.2*force*radius/(6*cos(radians(20)))]
            opts.append([name,speed,radius,eta,*fp(tmp),'曲线缺失'if speed!=16.756 else'反拖另核'])
    write('damper/speed-table','档位,线速mm每秒,半径mm,传递效率,阻尼轴rpm,绳力低N,绳力高N,阻尼矩低mNm,阻尼矩高mNm,限力功率W,齿面法向含20%N,未限力外推N,结论',opts)
    # Matched set with extra uncertainty in calibrating the plateau. Valid for
    # a torque fuse on the input of the pinion, NOT the pawl's primary shaft.
    scenario=[]
    for R,readout,err,drift in product([.2,.10,.05],[54.,55.,55.92,56.,57.,58.],[.1,.5,1.],[.01,.02,.03,.05,.10,.20]):
        lo=(readout-err)*(1.-drift)/(8+R);hi=(readout+err)*(1.+drift)/(8-R)
        scenario.append([R,readout,err,100*drift,*fp([lo,hi]),'仅静态力窗内'if lo>=6.6 and hi<=7.4 else'拒绝'])
    write('damper/clamp-pair','半径浮动mm,读数mNm,指示误差mNm,温漂磨损百分比,最低N,最高N,判定',scenario)
    print('peak speed',peak,peak*.8/7.8*30/pi,'candidates',len(scenario),sum(q[-1]!='拒绝'for q in scenario),flush=True)
def stress():
    assert damped
    # A lower cap, shaft viscosity, or no cap are deliberate counterexamples.
    # Do not relax the 24D guard using this reduced test matrix.
    jobs=[]
    for cap in [2.,3.,4.,5.,5.5,6.,6.6,7.,7.4,8.5,999.]:
        for d in [55.,75.,95.,115.,135.]:
            for i,c in enumerate(basis()):
                for L,v,h in product([0.,218.],[-16.756,16.756],[-1.,1.]):
                    for e in (-1.,1.):
                        jobs.append((replace(c,cap=cap,damping=d,speed=v,extension=L,take=.22,phase=1.),h*.5,e*1.3,i))
    print('scope',len(jobs),flush=True)
    labels,q,_=solve([j[0]for j in jobs],dt=.000025,duration=.12,initial_bias=[j[1:3]for j in jobs])
    rows=[];groups=[]
    for n,((c,b,h,i),r0)in enumerate(zip(jobs,q)):
        rows.append([n+1,i+1,c.cap,c.damping,c.speed,c.extension,b,h,check(r0,c),*fp(r0)])
    write('damper/cap-details',','.join(['编号','结构组','力平台N','阻尼Ns每m','初速','伸腕','卸除力矩','卸除弯曲力','结论',*labels]),rows)
    for i in range(0,len(rows),128):
        x=rows[i:i+128];D=q[i:i+128]
        assert len(set(tuple(r0[2:4])for r0 in x))==1
        failures=sum(r0[8]!='瞬态条件内'for r0 in x)
        bad=Counter(y for row in x for y in row[8].split('、') if y!='瞬态条件内')
        a=[D[:,j].max()for j in [1,3,5,6,7,8,9,17,22,25]]
        groups.append([*x[0][2:4],len(x),failures,*fp(a),' / '.join(sorted(bad))if bad else '局部筛内'])
    write('damper/cap-test','限力N,阻尼Ns每m,样本,拒绝,退爪末位mm,入槽速度mm每秒,下落mm,锚端压缩mm,绳力N,单指N,座力N,能差mJ,离座mm,齿面含20%N,失败原因或提示',groups)
    print('screen',Counter(row[-1]for row in groups),flush=True)
if __name__=='__main__':
    field();stress()
