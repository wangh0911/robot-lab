"""Decision audit for the *virtual* T8. Forbid interpreting a monitor as an
energy-absorbing element. Numerical evidence is conditioned on surrogate
circuits, voltage/current error budgets and bounded filter response.
"""
from t8 import *
import math
def stats(job,d):
    kind,fail,k,V,A,add,step=job
    t=d[:,0]*1e3
    dt=np.diff(t)*1.e-3
    integral=lambda a:((a[1:]+a[:-1])*.5*dt).sum()
    star=d[:,1];drv=d[:,2]
    # KCL, star node, with the current probes on the feed conductors.
    err=integral(star*(d[:,3]+np.where(d[:,4]>.5,(V-star)/.025,0)-d[:,8]-d[:,19]-star/1950-(star-d[:,5])/.12-(star-drv)/.025-np.maximum(star-16.8,0)/.11))
    assert abs(err)<.00015,(name(job),err)
    allv=d[:,[1,2,6,17]].max(1)
    def first(mask):return float(t[mask][0])if mask.any()else math.inf
    def fmt(x):return round(float(x),8) if math.isfinite(x)else ''
    peak=allv.max()
    result=[name(job),kind,fail,names[fail],k,V,A,add,step,len(t),fmt(peak),fmt(first(allv>=14.8)),fmt(abs(err)*1000)]
    out=[];samples=[];trace=[t,star,allv]
    for n in range(2):
        ch='AB'[n]
        # native columns, after an independent ESD/current amplifier loading proxy
        g=d[:,7+11*n];amps=d[:,9+11*n];cross=d[:,10+11*n];vpg=d[:,12+11*n]
        supply=d[:,14+11*n];rx=d[:,11+11*n]
        sh,vi,vg,unclamped,vr=d[:,28+n*5:33+n*5].T
        i=(vi-1.65)/.0499
        gv=(vg-1.65)*13.08+1.65
        datum=integral((sh/.001)**2*.001)
        E=integral(vr**2/2.1)
        energy=integral((d[:,8+11*n]-amps)**2)
        trace.extend([amps,i,gv,g,cross,vpg])
        base=[name(job),ch,names[fail],k,V,A,add,step]
        low=(t>.2)&(t<.42)
        def mean(a,l,h):
            xx=np.linspace(l,h,21)
            return float(np.interp(xx,t,a).mean())
        if kind=='P':
            # Observe a deliberately flat segment of a 0.85 ms test request
            # and a separate rest segment. A diagnostic request is not a
            # firmware ability to command the XR board.
            t0=.5+1.60*n
            inc=lambda arr:mean(arr,t0+.56,t0+.76)-mean(arr,t0-.28,t0-.08)
            G,I=inc(gv),inc(i)
            I0=mean(i,.20,.42)
            G0=mean(gv,.20,.42)
            Uv=.018+.02*abs(G)
            Ui=.10+.03*abs(I)
            R=G/I if I>.5 else math.inf
            upper=(G+Uv)/(I-Ui) if I-Ui>.5 else math.inf
            lower=(G-Uv)/(I+Ui) if I+Ui>.5 else -math.inf
            target=2.27*I/V
            why=[]
            if abs(I0)>.30 or abs(G0)>.12:why.append('静态异常')
            if not (3.0<=I<=6.9):why.append('电流窗')
            if not (.90<=target<=1.10):why.append('激励不符')
            if min(vpg[low])<1.25 or min(supply[low])<5:why.append('电源诊断')
            if lower<-.004 or upper>.034:why.append('负线压降')
            if min(unclamped)<.05 or max(unclamped)>3.25:why.append('量程')
            if min(vi)<.05 or max(vi)>3.25:why.append('电流饱和')
            if max(abs(i[t>3.62]))>.30:why.append('未退出')
            sample=[*base,*[fmt(x)for x in [I0,G0,I,G,1e3*R,1e3*lower,1e3*upper,target,E*1e3,datum*1000,max(abs(cross)),1.e3*max(abs((rx-1.65)/1308000))]],
                    int(bool(why)),'/'.join(why) or '本次未报']
            samples.append(sample)
            out.append(bool(why))
        else:
            # 4 consecutive 20 us samples. Two channel-skew signs plus
            # simultaneous read, 4 phases. Evaluate both worst signal biases.
            fired=[];strong=[];false=[];firsts=[]
            for phase in (0.,.005,.010,.015):
                axis=np.arange(1.31+phase,7.0,.020)
                gy=np.interp(axis,t,gv)
                vi0=np.interp(axis,t,i)
                for skew in (-.002,0.,.002):
                    ix=np.interp(axis+skew,t,i)
                    for direction in [-1.,0.,1.]:
                        lowV=gy+direction*(.018+.02*abs(gy))
                        highI=ix-direction*(.10+.03*abs(ix))
                        trigger=(lowV>.045*np.maximum(0.,highI)+.055)|(lowV>1.0)
                        fired_at=np.where(np.convolve(trigger.astype(int),np.ones(4,int),'valid')==4)[0]+3
                        when=axis[fired_at[0]] if len(fired_at)else math.inf
                        if kind=='M'and when<3:false.append(when)
                        fired.append(when)
                        if direction==0:strong.append(when)
                        if direction==0 and skew==0 and phase==0:firsts=when
            sample=[*base,fmt(max(abs(amps))),fmt(max(abs(cross))),fmt(max(g)),fmt(max(gv)),
                fmt(min(vi)),fmt(max(vi)),fmt(min(unclamped)),fmt(max(unclamped)),fmt(E*1.e3),fmt(datum*1.e3),
                len(fired),sum(map(math.isfinite,fired)),sum(map(math.isfinite,strong)),len(false),fmt(firsts),fmt(min(fired)),fmt(max(fired))]
            samples.append(sample)
            out.append(fired)
    if kind=='P':
        detected=any(out);n=1;hits=int(detected);late=''
    else:
        firstpass=tuple(map(min,zip(*out)))
        hits=sum(map(math.isfinite,firstpass))
        n=len(firstpass)
        detected=hits==n
        late=fmt(max(firstpass))
    action='异常拦截'if detected else '部分漏检'if hits else '故障未报'if fail else '正常未报'
    if not fail and hits:action='正常误报'
    if fail and detected and kind=='M' and min(firstpass)<3:action='提前误报'
    result.extend([n,hits,late,action,'已越界'if peak>=14.8 else'未越界'])
    if kind=='P'and job[2:4]==(1,12.6)and fail in (0,1,3,6,8,10,14)and step==1 and add in (0,100) or kind!='P' and k==1 and A==11 and fail in (0,1,2,3)and step==1:
        # compact peak-preserving plot, all decisions above use full data.
        ids=set([0,len(t)-1])
        for i in np.array_split(np.arange(len(t)),220):
            for vector in trace:
                ids.update([int(i[vector[i].argmax()]),int(i[vector[i].argmin()])])
        put(name(job),'ms,星点V,总线峰V,A主负A,A采样A,A推得地V,A实际地V,A旁路A,A_PG,B主负A,B采样A,B推得地V,B实际地V,B旁路A,B_PG',
            [[fmt(a[j])for a in trace]for j in sorted(ids)])
    return result,samples
def main():
    exposure=[];trial=[];running=[];hashes=[]
    import time
    jobs24=list(jobs())
    for l,j in enumerate(jobs24):
        if '--sample'in sys.argv and l>14:break
        raw=spice(j);x,y=stats(j,raw)
        exposure.append(x)
        if j[0]=='P':trial.extend(y)
        else:running.extend(y)
        if '--sample'in sys.argv:print(x[3],x[-2],y[0][10:16],y[0][-1],flush=True)
        hashes.append([x[0],hashlib.sha256((base/(x[0]+'.cir')).read_bytes()).hexdigest(),len(raw)])
        if l%40==39:print('checked',l+1,flush=True)
    if '--sample'in sys.argv:return
    assert len(hashes)==262==len(set(y[0]for y in hashes))
    put('test','网表,阶段,故障号,输入,线组,电池V,回灌档,附加mΩ,步长us,采样点,全局峰V,首过14.8ms,星点残差mJ,接收组合,报出,最晚触发ms,结果,电压',exposure)
    put('sha','文件,SHA256,点数',hashes)
    header='网表,侧,输入,线组,电池V,回灌档,附加mΩ,步长us,'
    put('ready',header+'静流A,静压V,差流A,差压V,估计mΩ,下界mΩ,上界mΩ,激励比,电阻能量mJ,分流能量mJ,旁路峰A,分压电流mA,拦截,判定',trial)
    put('active',header+'主负峰A,旁路峰A,实际偏移V,采样偏移V,电流最小V,电流最大V,分压最小V,分压最大V,电阻能量mJ,分流能量mJ,相位误差组,报警组,名义报警组,提前误判,零相位ms,最早ms,最晚ms',running)
    sums=[];steps=[]
    for kind,phase in [('P','静止自检'),('R','故障已存在'),('M','途中增阻')]:
        for fail,d in sorted(set((q[2],q[7])for q in exposure if q[1]==kind)):
            subset=[q for q in exposure if q[1]==kind and q[2]==fail and q[7]==d and q[8]==1]
            a=Counter(q[-2]for q in subset)
            total=sum(q[13]for q in subset);hits=sum(q[14]for q in subset)
            peak=max(q[10]for q in subset)
            sums.append([phase,fail,names[fail],d,len(subset),total,hits,*[a[t]for t in ('异常拦截','部分漏检','故障未报','正常未报','正常误报','提前误报')],
              peak,sum(q[10]>=14.8 for q in subset),sum(q[10]>=14.8 and q[15]!=''and q[15]<q[11]for q in subset)])
        for row in [q for q in exposure if q[1]==kind and q[8]==.25]:
            match=next(q for q in exposure if q[1:8]==row[1:8] and q[8]==1)
            steps.append([row[0],match[0],match[10],row[10],round(1e3*abs(match[10]-row[10]),6),match[14],row[14],match[16],row[16],int(match[-2:]==row[-2:])])
    put('summary','阶段,故障号,输入,附加mΩ,网表,观测组合,报出组合,全报,部分漏报,漏报,正常,误报,提前误报,电压峰V,越14.8网表,晚界早于越限',sums)
    put('steps','细步,原步,原峰,细步峰,差mV,原报警,细步报警,原判,细判,分类相同',steps)
    print('sums',len(sums),len(steps),sum(x[-1]for x in steps))
    print(Counter(q[-2]for q in exposure))
if __name__=='__main__':main()
