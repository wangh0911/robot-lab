"""Virtual differential measurements, using the T8 waveforms. No PCB changes.
A witness reads the high end of each Rtap. Net naming is resolved BEFORE
classification. No access to the fault code in the decision function.
"""
import t8
from t8 import np,put,name,base,Counter
from itertools import product
import csv,sys
def compare(p,g):
    if not np.isfinite([p,g]).all():return '信号无效'
    return '+'.join(x for cond,x in ((abs(p)>.15,'正线'),(abs(g)>.006,'诊断地')) if cond)
def signals(j,z,n):
    ch='ab'[n]
    tap=next(s.split()[1] for s in (base/(name(j)+'.cir')).read_text('ascii').splitlines() if s.startswith('Rtap'+ch+' '))
    v={'rx'+ch:z[:,11+11*n],'0':np.zeros_like(z[:,0])}[tap]
    t=z[:,0]*1000-.5-1.60*n
    def diff(x):
        q=np.linspace(.56,.76,21)
        return (np.interp(q,t,x)-np.interp(q-.84,t,x)).mean()
    ground=z[:,7+n*11]
    return diff(z[:,1]-z[:,6+n*11]-ground),diff(ground-v)
def run():
    assert '--resume'in sys.argv
    with (base/'test.csv').open(encoding='utf-8-sig')as f:tests={r[0]:r for r in list(csv.reader(f))[1:]}
    details=[];bad=[];summary=[]
    for j in t8.jobs():
        if j[0]!='P' or j[-1]!=1:continue
        row=tests[name(j)]
        z=t8.spice(j)
        a,b=[signals(j,z,n)for n in range(2)]
        count=0
        for corners in product([-1,1],repeat=4):
            m=[(p+corners[i*2]*(.018+.02*abs(p)),g+.003*corners[i*2+1]) for i,(p,g) in enumerate((a,b))]
            count+=int(int(row[14])or any(compare(*v)for v in m))
        details.append([row[0],row[3],row[4],row[5],row[7],*[round(1000*x,6)for x in (*a,*b)],row[14],compare(*a)or'无',compare(*b)or'无',count,16])
        # Secondary channel faults after conversion, masked failures retained.
        if j[1] in (0,6,7,10,13):
            for k,kind in product(range(4),['断线无值','短接归零','冻结常数','正饱和']):
                u=list((*a,*b))
                u[k]={'断线无值':np.nan,'正饱和':2.0}.get(kind,0.)
                why=compare(*u[:2]) or compare(*u[2:])
                bad.append([row[0],row[3],['A正','A地','B正','B地'][k],kind,why or '未发现',int(bool(why)or int(row[14]))])
    for f in t8.names:
        for r in sorted(set(int(x[4])for x in details if x[1]==f)):
            case=[x for x in details if x[1]==f and int(x[4])==r]
            summary.append([f,r,len(case),sum(int(x[9])for x in case),sum(x[-2]==16 for x in case),sum(x[-2]for x in case),16*len(case)])
    assert len(details)==150 and len(bad)==480
    put('witness','网表,条件,线组,电池V,附加mΩ,A正mV,A地mV,B正mV,B地mV,原拦截,A新增,B新增,联合报出,偏差组合',details)
    put('gain','条件,附加mΩ,网表,原拦截,联合全报,报出组合,偏差组合',summary)
    put('blind','网表,一次条件,通道,测量故障,附加判定,联合报出',bad)
    print(summary,Counter((x[1],x[-1])for x in bad))
if __name__=='__main__':run()
