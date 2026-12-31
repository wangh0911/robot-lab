"""Roll up the 24RS assembly rather than translating the old aggregate.
Spatial coordinates in mm. Independent one-armed duty and capped mass sensitivity."""
from brgate import *
from collections import defaultdict
import numpy as np
import sys
tube='--p3'in sys.argv
r6=tube or '--r6'in sys.argv
damped=r6 or '--damper'in sys.argv
items=read('BR/damper/tube-inventory'if tube else 'BR/damper/r6-inventory'if r6 else 'BR/damper/inventory'if damped else 'BR/rest/inventory')
def excel(k,h,d):write(('damper/tube-'if tube else 'damper/r6-'if r6 else 'damper/'if damped else '')+k,h,d)
def sweep():
    tot=sum(float(q[2])for q in items)
    caps=[]
    accepted=set()
    for group,index in zip(read('weigh-in'),range(7)):
        selected=[q for q in items if q[0] not in accepted and (index==6 or q[1] in group[-1].split())]
        accepted.update(q[0]for q in selected)
        mass=sum(float(q[2])for q in selected)
        cap=m.ceil(mass*1.004)
        caps.append([group[0],r(mass),cap,r(cap-mass),' '.join(sorted(set(q[1]for q in selected)))])
    assert len(accepted)==(550 if tube else 530 if damped else 495) and abs(sum(q[1] for q in caps)-tot)<1.e-5 and sum(q[2]for q in caps)<=12500
    excel('weigh','分组,名义g,软上限g,剩余g,包含',caps)
    # Portion scales mirror the baseline for comparable families. Extra fasteners
    # and pad estimates are correlated within the new family, not with old steel.
    groups=defaultdict(list)
    prior={q[0]:q for q in read('mass-groups')}
    catalog=old.read('spec.json')['parts']
    names={q[0].split('-')[0]:q[-1]for q in read('weights')}
    for q in items:
        k=q[1]
        if k.startswith('W35C/'):name='W35'
        elif damped and (k.startswith(('D','LC','LJ')) or k in ('HL1','HL2')):name='阻尼与头部附件'
        elif k in ('BRM','BRV','RM2','L-G1'):continue
        elif k in ('S14','B03'):name='688'
        elif k in ('T07','S08'):name='FIT'
        elif k[:2]in ('RC','RW','RB'):name='限位与压盖'
        elif k in ('RS2','RS3','RS4'):name='托垫和螺母'
        elif k=='RS1':name='CAD-铝合金'
        elif tube and k=='G06':name='精管-304'
        elif names.get(k)=='净体积':name='CAD-'+catalog[k]['material']
        else:name=k
        if name not in prior:assert name in ('精管-304','限位与压盖','托垫和螺母','阻尼与头部附件')
        groups[name].append(float(q[2]))
    rng=np.random.default_rng(241528)
    N=100000
    base=np.zeros(N);tight=np.zeros(N);data=[]
    for k,g in sorted(groups.items()):
        mass=sum(g)
        if k in prior:
            ref,neg,pos=map(float,prior[k][2:5])
            dn,up=(mass*neg/ref,mass*pos/ref) if ref else (0.,0.)
            if k in ('S03','688'):dn,up=mass*.10,mass*.20
            if k=='S04':dn,up=mass*.03,mass*.04
        elif k=='精管-304':dn,up=mass*.12,mass*.12
        else:dn,up=mass*.25,mass*.25
        value=mass+(rng.triangular(-dn,0.,up,N) if up else 0)
        base+=value
        tight+=mass+(rng.triangular(-min(dn,.025*mass),0.,min(up,.025*mass),N) if up else 0)
        data.append([k,len(g),*fp([mass,dn,up,mass-dn,mass+up])])
    assert abs(sum(q[2]for q in data)-tot)<1.e-5
    excel('families','质量族,件,名义g,负偏,正偏,低,高',sorted(data,key=lambda q:-q[4]))
    a=[]
    for name,x,L,H,cargo in [('含电池空载',base,sum(q[-2]for q in data),sum(q[-1]for q in data),0),
                             ('收紧各组至±2.5%',tight,.975*tot,1.025*tot,0),
                             ('单手带150克',base,sum(q[-2]for q in data),sum(q[-1]for q in data),150)]:
        w=x+cargo
        a.append([name,N,*fp([v/1000 for v in [tot+cargo,L+cargo,H+cargo,*np.percentile(w,[5,50,95])]]),
                  int((w>12500).sum()),int((w>14000).sum()),r(12500-tot-cargo)])
    excel('mass','情景,样本,名义kg,极低kg,极高kg,P05kg,P50kg,P95kg,超12.5,超14,名义余g',a)
    print('mass',a,'caps',sum(q[2]for q in caps))
def cg():
    xyz=np.array([list(map(float,q[3:6]))for q in items])
    g=np.array([float(q[2])for q in items])
    side=np.array([int(q[6])for q in items])
    def frac(j):return int(j[-1])/3 if j.startswith('stage')else int(j.startswith('finger')or j=='hand')
    w=np.array([frac(q[7])for q in items])
    out=[]
    for i in (1,-1):
        sel=side==i
        mass=g[sel].sum()
        target=(g[sel,None]*xyz[sel]).sum(0)/mass
        slide=g[sel]@w[sel]
        assert slide*.001<.402 and mass<(805 if damped else 774)
        for extension in (0,109,218):
            # Pre-factored full CAD arms + conservative carried payload reach.
            gravity=9.81e-6*m.hypot(mass*target[2]*1.05+150*384,
                                1.05*(mass*(382-target[1])+extension*slide)+150*(149+extension))
            limit=replace(HOME if extension else MOVE,drive=damped).moment
            assert gravity<limit
            out.append([i,extension,*fp([mass,*target,slide,gravity,limit,limit-gravity])])
    excel('moments','侧,行程mm,臂重g,X,Y,Z,等效腕g,静矩加成Nm,计算限值,差Nm',out)
    # Two idler stations, drive sprocket, belt-centre rectangle is only a screening support polygon.
    tab=[]
    for i,gload,t,d in product((-1,1),(0,75,90,150),(0,15,30,45,65),(0,109,218)):
        a=m.radians(t);p=xyz.copy()
        mask=side==i
        p[mask,1]-=d*w[mask]
        def turn(item):
            o=np.array([0,382.,0])
            rot=np.array([[1,0,0],[0,m.cos(a),m.sin(a)],[0,-m.sin(a),m.cos(a)]])
            return (item-o)@rot.T+o
        p[mask]=turn(p[mask])
        pay=turn(np.array([218*i,233-d,384]))
        G=g.sum()+gload
        X,Y,Z=(g@p+gload*pay)/G
        fore=105-Z;aft=Z+165;sideway=177-abs(X)
        minarm=min(fore,aft,sideway)
        tab.append([i,gload,t,d,*fp([G,X,Y,Z,fore,aft,sideway,m.degrees(m.atan(minarm/Y)),9.81*minarm/Y]),
                   '禁止耦合'if t and d else'静态姿态'])
    excel('cg','侧,载荷g,角,伸腕,总重g,X,Y,Z,前支距,后支距,侧支距,等效角度,等效加速度,状态',tab)
    print('moment',out[-1],'min static arm',min(min(q[8:11])for q in tab))
def profile():
    from balance import js
    def lump(a):
        g=sum(float(q[2])for q in a)
        return [g*.001,*[sum(float(q[2])*float(q[j])for q in a)/g for j in [3,4,5]]]
    data=dict(total=lump(items),fixed=lump([q for q in items if q[6]=='0']),arm=lump([q for q in items if q[6]=='1']),
              wrist=float(read('BR/damper/tube-moments'if tube else'BR/damper/moments')[0][6])/1000)
    assert abs(data['fixed'][0]+2*data['arm'][0]-data['total'][0])<1.e-8
    js('balanceP3'if tube else'balanceD',data)
if __name__=='__main__':
    sweep();cg()
    if tube or damped and not r6:profile()
