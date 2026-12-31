"""P3 engineering screens. Keep the room's 80 rpm, 2 mm lead and 1 mm
per-pad overclosure as references. No motor, polymer, stop, sensor or stock
has been qualified. Computed torque from the published POWER only.
"""
from tubeguide import *
import math
def fit():
    rows=[];summary=[]
    bend=max(float(q[7])for q in read('BR/damper/tube-3d-max'))
    assert .18<bend<.20
    for setup,D,g,gl,p,a,spread,jaw,slide,wear,dT in [
        ('管材未复磨',(4.96,5.04),(5.03,5.07),(5.,5.05),.035,.025,.15,8.,.020,.0,(-30,0,45)),
        ('配磨初装',(4.995,5.),(5.045,5.055),(5.017,5.031),.022,.012,.05,8.,.012,.0,(-30,0,45)),
        ('成对选择',(4.997,5.),(5.046,5.050),(5.019,5.027),.015,.008,.04,9.,.006,.0,(-10,0,25)),
        ('选择加磨耗',(4.997,5.),(5.046,5.050),(5.019,5.027),.015,.008,.04,9.,.006,.010,(-10,0,25)),
        ('选择超期',(4.997,5.),(5.046,5.050),(5.019,5.027),.015,.008,.04,9.,.006,.024,(-10,0,25))]:
        by=[]
        for tube,bore,seat,length,carrier,T,alpha,ac in product(D,g,gl,(-spread,spread),(-2*spread,2*spread),dT,(70,125),(18,45)):
            # Uniform reference temperature. Relative pitch error p and
            # skew allowance slide are independent and imposed unfavourably.
            run=bore*(1+alpha*1e-6*T)+wear-tube*(1+17.e-6*T)
            hold=seat*(1+ac*1e-6*T)-tube*(1+17.e-6*T)
            pitch=abs(20*(alpha-ac)*1.e-6*T)+p
            y=.10*(1+alpha*1e-6*T)+run/2-pitch
            margin=run/2-slide
            end=hold/2-a/2
            free=(186+carrier)*(1+ac*1e-6*T)-(185.5+length)*(1+17.e-6*T)
            room=5*(1+ac*1e-6*T)-free
            tip=bend+96*max(0,run)/jaw
            why=[]
            if min(margin,y,end)<.002:why.append('涩滞')
            if hold/2>.024:why.append('中座游隙')
            if free<.08 or room<4:why.append('盲孔限位')
            if tip>1:why.append('过闭量不足')
            row=[setup,T,alpha,ac,tube,bore,seat,length,carrier,wear,*fp([margin,y,end,hold/2,free,room,tip]),'/'.join(why)or'筛查内']
            rows.append(row);by.append(row)
        x=np.array([t[10:17]for t in by])
        M=sum(t[-1]!='筛查内'for t in by)
        summary.append([setup,len(by),M,jaw,wear,*fp([*x[:,:3].min(0),x[:,3].max(),x[:,4].min(),x[:,5].min(),x[:,6].max()]),min(dT)+20,max(dT)+20])
    fields='导孔侧余mm,长圆侧余mm,端孔侧余mm,座径隙mm,轴窜mm,最短插入mm,指偏叠加mm'
    sheet('blocks','组合,温差K,块膨胀ppm,框膨胀ppm,杆径,孔径,端座孔,管长差,总长差,磨耗直径增量,'+fields+',判定',rows)
    sheet('block-max','组合,角点,拒绝,有效接触跨mm,直径磨耗mm,'+fields+',低温,高温',summary)
    print('block',[(q[0],q[2],q[11])for q in summary])
def drive():
    motors=[(210,117,.45),(298,83,.45),(380,64,.44),(1000,24,.25)]
    lookup=[];worst=[]
    for ratio,n,watt in motors:
        nominal=1000*watt*60/(2*pi*n)
        for rpm in (80,60,20):
            for mode,gf,tf,nose,b,eff,scale in [
                ('散装',(.06,.12,.18,.25),(.06,.10,.14,.20),(36,66,96),(8.,9.,10.),(.75,.9),(.70,1.)),
                ('试配',(.06,.09),(.10,.12),(36,66,96),(9.,10.),(.88,.93),(.8,.9))]:
                lines=[]
                for glide,thread,L,B,k,e in product(gf,tf,nose,b,eff,scale):
                    # Two opposed Tr8 x 2 nuts; sum the two 3.5 mm pitch
                    # radii. Test maximum close while loaded. Treat collar
                    # and coupler losses as 2 mNm beyond efficiency k.
                    lead=atan(2/(pi*7))
                    phi=atan(thread/cos(pi/12))
                    F=5+glide*(2*(5*L+2.25*15)/B+2.75)
                    req=7*F*tan(lead+phi)/k+2
                    avail=nominal*e
                    why=[]
                    if rpm>n:why.append('转速')
                    if avail<req:why.append('扭矩')
                    if phi<=lead:why.append('可回驱')
                    z=[ratio,rpm,n,watt,mode,glide,thread,L,B,k,e,*fp([F,nominal,avail,req,avail-req,31*60/(2*rpm),math.degrees(phi-lead)]),'/'.join(why)or'试算内']
                    lines.append(z);lookup.append(z)
                worst.append([ratio,rpm,n,mode,len(lines),sum(q[-1]!='试算内'for q in lines),
                            *fp([nominal,min(q[13]for q in lines),max(q[14]for q in lines),min(q[15]for q in lines),lines[0][16],min(q[17]for q in lines)])])
    sheet('drive','减速比,指令rpm,额定rpm,功率W,组合,导向摩擦,螺纹摩擦,力臂mm,接触跨mm,联接效率,输出折减,单螺母N,功率反推mNm,留量后mNm,需求mNm,余量mNm,单程s,摩擦角差deg,结论',lookup)
    sheet('motor','减速比,指令rpm,额定rpm,组合,角点,超界,功率推得mNm,最小可用mNm,最坏需求mNm,最小余量mNm,单程s,摩擦角最小差deg',worst)
    print('drive',[(q[0],q[5],q[9])for q in worst if q[1]==80])
if __name__=='__main__':fit();drive()
