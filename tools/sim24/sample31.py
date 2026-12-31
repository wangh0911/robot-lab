"""Independent fixed 44-order acceptance slice of P3.1, never padding to 96."""
from checkpoint import T,D,read,write,SCENES,case_name
from energy import endurance,temperatures
from life import values
from balance import save
import csv,sys,math,hashlib
from pathlib import Path
import tubewear
prefix='BR/damper/probe-'
def compare():
    stages=[('close','合爪'),('lift','提起'),('carry','运输'),('park','停准'),('down','放下'),('open','松爪')]
    def take(q):
        a=read(D/q)
        d={r[2]:r for r in a if r[0]=='12' and r[2]!=r[3]}
        assert d['back'][23]==d['back'][17]
        return d
    before=take('p30-drop.csv')
    after=take('probe-logs/beam48_2-grasp.csv')
    data=[]
    for key,label in stages:
        a,b=before[key],after[key]
        data.append([label,*[r[i]for i in (1,19,20,17,18,22)for r in [a,b]]])
    write('probe-slip','动作末,旧秒,新秒,旧沿指mm,新沿指mm,旧横向mm,新横向mm,旧距收货点mm,新距收货点mm,旧指中距收货点mm,新指中距收货点mm,旧定位差mm,新定位差mm',data)
def gather(where):
    archive=D/'probe-logs';archive.mkdir(exist_ok=True)
    logs=[];stroke=[];summary=[];hashes=[]
    for spec,n in zip(SCENES,[8,12,12,12,1,1,1]):
        key=case_name(spec)
        cols={}
        for tail in ('orders','duty','check','grasp'):
            file=key+'-'+tail+'.csv'
            path=where/file
            with path.open(encoding='utf-8-sig')as f:
                header=next(csv.reader(f))
            index=1 if tail=='duty'else 0
            cols[tail]=[r for r in read(path)if int(r[index])<=n]
            assert all(len(q)==len(header)for q in cols[tail])
            if archive!=where:save(prefix+'logs/'+file,[header,*cols[tail]])
            digest=hashlib.sha256((archive/file).read_bytes()).hexdigest()
            hashes.append([file,len(cols[tail]),digest])
        jobs,checks=cols['orders'],cols['check']
        assert len(jobs)==len(checks)==n,(key,n,len(jobs))
        byorder=[]
        for i,(r,c) in enumerate(zip(jobs,checks),1):
            assert r[:2]==c[:2]and int(r[0])==i and r[7]=='0' and float(c[14])>0
            assert r[10].startswith('配送完成')==(spec[3]!=21)
            if spec[3]:continue
            assert r[8] and float(r[8])<=20 and r[13]=='4' and c[25:27]==['0','0']
            bins=[list(map(float,a[2:10]+a[13:19]+a[23:26]))for a in cols['duty']if int(a[1])==i]
            # dt,m,rad,armDeg,wristMm,gapMm,holdingSec,yieldSec,left,right,loss,release,peak,speed,up,down,events
            assert abs(sum(x[0]for x in bins)-float(r[3]))<1e-5
            for x in bins:
                assert x[14]/6+x[15]/16.7551608<=x[0]+2e-6
                logs.append((key,i,*x[:3],*x[4:7],*x[8:]))
            x=.5*sum(x[5]for x in bins);w=sum(x[4]for x in bins)
            assert 0<x<=62.0001 and abs(w-float(r[15]))<.001
            stroke.append([x,w])
            summary.append([key,i,r[1],r[3],r[4],r[6],r[7],r[8],c[14],r[13],x,w,r[19],round(260+float(r[19])-float(r[3]),7)])
    assert len(summary)==44 and min(q[-1] for q in summary)>=-.02 and sum(r[-1]for r in logs)==176
    write('probe-files','文件,记录数,SHA256',hashes)
    write('probe-orders','路线,序号,口令,耗时s,行程m,礼让,接触,落点mm,插值净空mm,释放,单指行程mm,总腕程mm,补时s,余时s',summary)
    compare()
    opts=endurance(logs,prefix,mass_kg=12.5)
    assert abs(sum(x[16]for x in opts[1])-.24*44)<1.e-6
    temperatures(opts,prefix)
    tubewear.run(sample=stroke,target=lambda k,h,a:save(prefix+k+'.csv',[h.split(','),*a]))
if __name__=='__main__':gather(Path(sys.argv[1])if len(sys.argv)>1 else D/'probe-logs')
