"""T9 engineering bounds only. Local chopper behaves independently of both
long returns. No reference to the T8 alarm or MCU. Never drives hardware."""
from t8 import np,regen,out,base,save,jobs,name,hashlib,re,sys,subprocess,TemporaryDirectory,ThreadPoolExecutor
import csv
from pathlib import Path
home=out/'loom/t9'
home.mkdir(exist_ok=True)
def matrix():
    with (base/'test.csv').open(encoding='utf-8-sig')as f:cases=list(csv.reader(f))[1:]
    for r in cases:
        if r[1]=='P'or float(r[8])!=1:continue
        if r[3]=='双断' or r[0].startswith('T8_M_11_') and r[6]=='11' or r[2]=='0' and r[4]=='1':
            yield (r[0],float(r[10]),'H',13.75,1.06,3,.35,1)
        if r[3]=='双断'and r[6]=='11'and r[4]=='1':
            for label,th,r0,delay,L,dt in [('F',13.35,.88,1,.15,1),('Q',13.75,1.06,3,.35,.25),('L',13.75,1.06,30,.35,1),('O',13.75,1.e7,3,.35,1),('W',13.75,1.55,3,.35,1)]:
                yield (r[0],float(r[10]),label,th,r0,delay,L,dt)
def simulate(job):
    key,prev,tag,th,R,tau,L,dt=job
    raw=(base/(key+'.cir')).read_text('ascii')
    item='T9_'+tag+'_'+key[3:]
    core=raw.split('.control')[0].replace(raw.splitlines()[0],'T9 virtual '+item)
    # Finite current rise, return flywheel and 25 mOhm switch envelope.
    # The control voltage is an unloaded buffered image of star voltage.
    net=core+f"""Esen ns 0 star 0 1
Rfil ns filt 1k
Cfil filt 0 {tau}n
.model Q9 SW(Ron=1 Roff=1e8 Vt={th-.16} Vh=.16)
Rlocal star mid9 {R}
Llocal mid9 sw9 {L}u
Dfw9 sw9 star DN
Voh9 high9 0 1
S9 high9 cmd9 filt 0 Q9
R9d cmd9 0 1k
R9t cmd9 g9 1k
C9t g9 0 330p
B9 sw9 tail9 I=v(sw9)*(.00000001+40*max(0,min(1,(v(g9)-.1)/.8))**2)
V9 tail9 0 0
.control
set wr_singlescale
set wr_vecnames
tran {dt}u 8m 0 {dt}u
wrdata wave.dat v(star) v(drv) v(ba,gnda) v(bb,gndb) i(Llocal) v(sw9) v(filt) i(vamp) i(Lwirea) i(Lwireb) v(c0) i(v9)
quit
.endc
.end
"""
    path=home/(item+'.cir');result=home/(item+'.csv')
    if '--resume'in sys.argv and result.exists()and path.exists()and path.read_text('ascii')==net:
        with result.open(encoding='utf-8-sig')as f:return next(csv.reader(f))
    path.write_text(net,'ascii')
    with TemporaryDirectory(dir=regen.tmp)as wd:
        proc=subprocess.run([regen.exe,'-b',str(path)],cwd=wd,capture_output=True,text=True,errors='replace',timeout=240)
        assert not proc.returncode and 'aborted'not in proc.stderr,(item,proc.stderr[-340:])
        arr=np.loadtxt(Path(wd)/'wave.dat',skiprows=1)
    assert np.isfinite(arr).all()and arr[-1,0]>=.007999
    t,s,drv,a,b,i,sw,f,source,ia,ib,c0,current=arr.T
    peak=arr[:,1:5].max()
    def integral(x):return float(np.dot((x[1:]+x[:-1])*.5,np.diff(t)))
    # Energy balance of the bus node during the commanded dump only.
    # Dfw9 is included by using the switch current to measure net sink current.

    balance=source+(12.6-s)/1.e8-ia-ib-s/1950-(s-c0)/.12-(s-drv)/.025-np.maximum(s-16.8,0)/.11-current
    err=abs(integral(np.where(t>.0012,s*balance,0)))*1000
    assert err<2,(item,err)
    vals=[item,key,tag,th,R,tau,L,dt,len(t),prev,peak,peak-prev,max(i),max(current),max(sw),max(i*i*R),integral(i*i*R),integral(sw*current),integral(s*source),int(((sw[1:]<1)&(sw[:-1]>=1)).sum()),err,'越界'if peak>=14.8 else '本项内',hashlib.sha256(path.read_bytes()).hexdigest()]
    vals=[round(float(x),8)if isinstance(x,(float,np.floating))else x for x in vals]
    if key.startswith('T8_R_05_1_126_11'):
        take=set()
        for index in np.array_split(np.arange(len(t)),340):
            for ch in [s,sw,i,f]:
                take.update([index[ch[index].argmin()],index[ch[index].argmax()]])
        save('loom/t9/'+item+'-trace.csv',[['ms','母线V','电感A','开关V','检测V'],*[[round(v[j]*k,7)for v,k in zip([t,s,i,sw,f],[1000,1,1,1,1])]for j in sorted(take)]])
    save('loom/t9/'+item+'.csv',[vals])
    return vals
if __name__=='__main__':
    rows=list(matrix())
    if '--smoke'in sys.argv:rows=[j for j in rows if j[0].startswith('T8_R_05_1_126_11')][:1]
    def compute(row):
        try:return simulate(row)
        except Exception as ex:print(row,repr(ex),flush=True);raise
    with ThreadPoolExecutor(2)as pool:
        audit=[]
        for v in pool.map(compute,rows):
            audit.append(v); print(len(audit),v[0],v[10],v[20],flush=True)
    if '--smoke'in sys.argv:sys.exit()
    assert len(audit)==16
    save('loom/t9/results.csv',[['网表','原网表','试验','导通V','负载Ω','滤波µs','电感µH','步长µs','样本','原峰V','新峰V','变化V','电感峰A','开关峰A','开关峰V','电阻峰W','电阻J','开关J','注入J','开通数','残差mJ','电压判据','SHA256'],*audit])
