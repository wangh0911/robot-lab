"""Run and compare the independent 24D delivery cases. No physical inputs."""
import os,sys,subprocess,csv,tempfile,shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from recheck import BASE,SCENES,sha
from balance import save
DST=BASE/'docs/SIM24/BR/damper/routes'
script=Path(__file__).with_name('soak.mjs').resolve()
def run():
    (BASE/'tmp/sim24').mkdir(exist_ok=True,parents=True)
    folder=Path(tempfile.mkdtemp(dir=BASE/'tmp/sim24',prefix='droutes-'))
    print(folder,flush=True)
    sub=folder/DST.relative_to(BASE)
    sub.mkdir(parents=True,exist_ok=True)
    dst=DST
    dst.mkdir(exist_ok=True,parents=True)
    deps=[script,*[BASE/'web'/q for q in ('profileD24.mjs','sim24/balanceD.mjs','interlock24.mjs','courier24.mjs','physics.mjs','sim.mjs')]]
    observer=script.with_name('monitorD.mjs')
    if '--record'not in sys.argv:deps+=[observer]
    sig=list(map(sha,deps))
    def execute(item):
        mode,count,key,angle=item
        tag='d'+key
        suffix=tag+str(count)+'_'+str(mode)
        cmd=['node',str(script),str(mode),str(count),tag,str(angle)]
        monitor=folder/('clear-'+suffix+'.csv')
        if '--record' not in sys.argv:cmd[1:1]=['--import',observer.as_uri()]
        with (folder/(suffix+'.log')).open('wb')as f:
            subprocess.run(cmd,env={**os.environ,'SIM24_DAMPER':'1','SIM24_MONITOR':str(monitor)},cwd=folder,stdout=f,stderr=f,check=True,
                    creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        info=[]
        for prefix in ('run','telemetry'):
            name=prefix+suffix+'.csv'
            new=sub/name
            old=dst/name
            length=len(new.read_bytes().splitlines())-1
            if prefix=='run'and length!=count:
                print(suffix,'short',length,new.read_text('utf-8-sig').splitlines()[-1],flush=True)
                raise ValueError(suffix)
            if '--record'in sys.argv:shutil.copyfile(new,old)
            elif not old.is_file()or sha(new)!=sha(old):raise ValueError('different '+name)
            info.append([name,length,sha(new),sig[1],sig[2],'生成' if '--record'in sys.argv else '逐字节相同'])
        print('done',suffix,flush=True)
        return info
    with ThreadPoolExecutor(max_workers=4)as pool:files=[r for part in pool.map(execute,SCENES)for r in part]
    assert sig==list(map(sha,deps))
    save('BR/damper/recheck.csv',[['文件','行','校验SHA256','联锁与质量SHA256','质量模型SHA256','检查'],*files])
    data=[];tests=[]
    for mode,count,key,angle in SCENES:
        tail='d'+key+str(count)+'_'+str(mode)+'.csv'
        def lines(p):return list(csv.reader((dst/(p+tail)).open(encoding='utf-8-sig')))[1:]
        a=lines('run');t=lines('telemetry')
        assert len(a)==count
        for j in a:
            good='配送完成' in j[10]
            assert good==(angle!=21),j
            if angle:
                tests.append([tail,angle,j[10],j[7],j[8],j[9]])
                continue
            z=[q for q in t if q[1]==j[0]]
            assert int(j[7])==0 and float(j[9])>0 and float(j[8])<=20
            stats=[sum(float(q[k])for q in z)for k in (5,6,7,8,9,15,16)]
            data.append([tail,j[0],j[1],*j[3:10],*[round(v,8)for v in stats]])
    assert len(data)==96 and len(tests)==3
    save('BR/damper/nav.csv',[['序列','单号','授权','用时s','行程m','图像帧','礼让','接触','落点mm','间距mm',
                               '肩角程','腕程','爪程','持物秒','礼让秒','动能损耗J','退爪秒'],*data])
    save('BR/damper/yaw.csv',[['序列','偏角','结果','接触','落点','间距'],*tests])
    if '--record'not in sys.argv:
        compile_monitor(folder)
    print('drops',max(float(r[8])for r in data),'clear',min(float(r[9])for r in data),flush=True)
def compile_monitor(folder):
    raw=[]
    head=[]
    for mode,count,key,angle in SCENES:
        name='d'+key+str(count)+'_'+str(mode)+'.csv'
        f=folder/('clear-'+name)
        header,*points=csv.reader(f.open(encoding='utf-8-sig'))
        head=['场景','偏转',*header]
        assert len(points)==count,(name,len(points))
        for i,row in enumerate(points,1):
            assert len(row)==len(header)and int(row[0])==i
            raw.append([name,angle,*row])
    save('BR/damper/path.csv',[head,*raw])
    print('frames',sum(int(r[4])for r in raw),'min signed bound',min(float(r[16])for r in raw))
if __name__=='__main__':run()
