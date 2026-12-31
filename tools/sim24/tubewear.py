"""P3 duty-based wear experiment. Project only the executed mission rows.
No reliability distribution. No assumption of maintenance-free operation.
"""
import math, numpy as np,sys
from brgate import read,write,r,fp
from life import modes,table
def put(key,h,a):write('damper/tube-'+key,h,a)
def travel(early=False):
    if early:
        return np.array([[float(q[10])*.5,float(q[9])] for q in read('spectrum')])
    log=[]
    for label,n,_ in modes:
        stats=table('BR/damper/p3-logs/'+label+'-duty')
        orders=table('BR/damper/p3-logs/'+label+'-orders')
        for i in range(1,n+1):
            # Both opposed fingers travel. gapMm is *total* opening change.
            group=[u for u in stats if int(u['order'])==i]
            x=.5*sum(float(u['gapMm'])for u in group)
            y=sum(float(u['wristMm'])for u in group)
            t=sum(float(u['dt'])for u in group)
            assert 0<x<=62.0001 and y<=872.001
            assert abs(y-float(orders[i-1]['腕程mm']))<.001
            log.append([label,i,orders[i-1]['授权'],*fp([x,y,t,y/(2*math.pi*7.8),x/2])])
    assert len(log)==96
    put('distance','序列,单,授权,一指行程mm,收放合计mm,时长秒,按小鼓转数,单螺母转数',log)
    return np.array([q[3:5]for q in log])
def run(early=False,sample=None,target=put):
    dist=travel(early) if sample is None else np.asarray(sample,dtype=float)
    assert dist.shape==((96 if sample is None else 44),2)
    n=200000
    x,w=np.tile(dist,(math.ceil(n/len(dist)),1))[:n].T
    # Per-contact band. Dimensionless Archard coefficient. Multiply depth
    # by two for diameter growth. Use 1 um as an uncertainty reserve.
    out=[];events=[];m=[]
    for label,k,stress,area,f0,f1,L in [
        ('低磨耗',2.e-7,55.,5*3.,1.,30,2.),
        ('中位',2.e-6,45.,5*3.,2.,45,2.),
        ('高磨耗',6.e-6,40.,5*2.,3.,60,2.),
        ('压偏拖带',6.e-6,40.,5*2.,3.,60,6.),
        ('卡涩全程',6.e-6,40.,5*2.,3.,60,62.)]:
        # Archard depth = k*normal_force*distance/(hardness*area)
        loaded=np.minimum(x,L)
        d=2e3*k*((x-loaded)*f0+loaded*f1)/(stress*area)
        damage=d.cumsum()
        for H in (1000,10000,50000,100000,200000):
            total=damage[H-1]
            out.append([label,H,k,stress,area,f0,f1,L,r(.001*x[:H].sum()),r(total),5,r(total/5),r(k*5/total),
                        '需更换' if total>=5 else '未达试算阈值'])
        first=int(damage.searchsorted(5))+1
        inspect=int(damage.searchsorted(2))+1
        change=int(damage.searchsorted(4))+1
        # Pre-task threshold check. A 1 um uncertainty was already removed.
        peak=0.;acc=0.;count=0;interval=0;minimum=n
        for i,v in enumerate(d,1):
            if acc+v>=4.:
                count+=1;minimum=min(minimum,interval)
                events.append([label,i,count,interval,r(acc),r(v),'停机复查，两滑块一同更换，重新核两导杆外圆与摩擦'])
                interval=0;acc=0.
            acc+=v;interval+=1;peak=max(peak,acc)
        label_at=lambda t:str(t) if t<=n else '>200000'
        m.append([label,label_at(inspect),label_at(change),label_at(first),count,minimum if count else '',r(peak),r(d.max()),
                  '卡涩须立即停机'if L==62. else '按实际磨耗与计次先到者停'])
        assert peak<=4.+1e-7
    duty=[]
    for H in (1000,10000,50000,100000,200000):
        for rad in (7.8,8.2):
            turns=w[:H].sum()/(2*math.pi*rad)
            # Travel for both directions, separate normal and loss-of-assist events.
            wrist=w[:H].sum()*.001
            slip=H*2*0.00075/(rad*.001)
            duty.append([H,rad,*fp([wrist,turns,turns*.8,.8*turns/2,slip/(2*math.pi),slip*.056517,
                                     1.e-3*x[:H].sum(),x[:H].sum()/2]),'假定每单两次各滑0.75 mm。仅故障摩擦功对照'])
    print('wear per',len(dist),dist.sum(0),'guide',m[:3],flush=True)
    if early:return
    target('wear','组合,任务,磨耗系数,硬度MPa,单区mm2,空行N,加载N,加载行程mm,总行程m,无维护直径增量微米,允许微米,消耗倍数,允许系数,结论',out)
    target('maint','组合,首检前单号,首次更换前,无维护越界单号,20万单更换数,最短间隔,换后峰值微米,最大每单微米,限制',m)
    target('events','组合,开始该单前,次数,已用单数,已磨微米,下一单增量微米,处置',events)
    target('revs','订单,半径mm,绳长m,小齿轮绝对转数,阻尼轴转数,目录等效循环,限矩器滑转数,相对功J,导杆行程m,螺母绝对转数,假设',duty)
if __name__=='__main__':run('--preview'in sys.argv)
