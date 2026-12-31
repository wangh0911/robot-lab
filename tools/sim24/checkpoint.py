"""Publish only finished order records. Never append a partial trial to a rerun."""
from pathlib import Path
from hashlib import sha256
import csv,sys,os,json
from balance import root,out
from droutes import SCENES
from p3routes import case_name
T=root/'tmp/sim24'
D=out/'BR/damper'
def write(file,header,rows):
    path=D/(file+'.csv')
    tmp=path.with_suffix('.tmp')
    with tmp.open('w',encoding='utf-8-sig',newline='')as f:
        csv.writer(f).writerows([header.split(','),*rows])
    os.replace(tmp,path)
def read(path):
    raw=path.read_bytes()
    if not raw.endswith(b'\n'):raw=raw[:raw.rfind(b'\n')+1]
    return list(csv.reader(raw.decode('utf-8-sig').splitlines()))[1:]
def archive(a,b):
    src=D/'p30-logs';src.mkdir(exist_ok=True)
    proof=[];cases=[]
    for spec in SCENES:
        key=case_name(spec)
        for field in ('orders','check','duty'):
            file=key+'-'+field+'.csv'
            val=(a/file).read_bytes()
            repeat=(b/file).is_file() and val==(b/file).read_bytes()
            assert repeat or spec[3],file
            (src/file).write_bytes(val)
            proof.append([file,len(read(src/file)),sha256(val).hexdigest(),'两次相同' if repeat else '仅一次完整'])
        r=read(src/(key+'-orders.csv'))[-1]
        cases.append([key,spec[1],r[0],r[1],r[3],r[8],r[10],r[13],r[15]])
    assert [x[2] for x in cases[:4]]==['8','12','12','12']
    write('p30-proof','文件,行数,SHA256,复查',proof)
    write('p30-cases','场景,期望单量,末单,口令,耗时s,成功落点mm,终态,释放事件,腕程mm',cases)
def checkpoint(dir,publish=True):
    jobs=[];poses=[];stats=[]
    for spec in SCENES:
        key=case_name(spec)
        a=dir/(key+'-orders.csv')
        if not a.exists():continue
        check=read(dir/(key+'-check.csv'))
        batch=read(a)
        for i,(r,s)in enumerate(zip(batch,check),1):
            assert r[:2]==s[:2] and i==int(r[0])<=spec[1] and len(r)==20 and len(s)==27
            assert abs(float(s[2])*.02-float(r[3]))<1e-4
            ok=r[10].startswith('配送完成') and r[8] and float(r[8])<=20 and float(s[14])>0 and int(r[7])==0 and r[13]=='4'
            state='通过' if ok else '停止'
            if spec[3]:state='如期拒抓' if spec[3]==21 and '已停止抓取' in r[10] else '偏角'+state
            jobs.append([key,i,r[1],r[3],r[4],r[5],r[6],r[7],r[8],s[14],state,r[10]])
        stats.append([key,spec[1],len(batch),spec[3]])
    assert jobs
    if publish:write('p31-snapshot','场景,序号,命令,耗时s,里程m,视觉帧,礼让,接触,落点mm,插值间距mm,判定,反馈',jobs)
    print(stats,flush=True)
    return jobs
def diagnostic(dir):
    q=read(dir/'oldbox2-orders.csv')
    key='beam48_2'
    orig=read(D/'p30-logs'/(key+'-orders.csv'))
    assert q==orig and len(q)==12
    path=dir/'oldbox2-grasp.csv'
    with path.open(encoding='utf-8-sig')as f:header=f.readline().strip()
    rows=[r for r in read(path)if r[0]=='12']
    assert float(rows[-1][23])>20
    write('p30-drop',header,rows)
    print([r[2:4]+r[17:24]for r in rows if r[2]!=r[3]][-8:])
if __name__=='__main__':
    if sys.argv[1]=='--watch':
        import time
        directory=Path(sys.argv[2])
        target=root/'web/sim24/progress31.mjs'
        manifest=directory/'sources.txt'
        token=sha256(manifest.read_bytes()).hexdigest()
        last=None
        # The observer exits on a completed batch or a stale producer.
        while True:
            files=list(directory.glob('*-orders.csv'))
            stamp=sum(f.stat().st_size for f in files)
            if last!=stamp:
                q=checkpoint(directory,False)
                assert sha256(manifest.read_bytes()).hexdigest()==token
                payload={'sources':token,'rows':q}
                tmp=target.with_suffix('.tmp')
                tmp.write_text('export default '+json.dumps(payload,ensure_ascii=False),encoding='utf8')
                os.replace(tmp,target)
                last=stamp
                if len(q)==99:break
            if time.time()-max(f.stat().st_mtime for f in files)>1800:break
            time.sleep(15)
    elif sys.argv[1]=='--old':archive(*[Path(v)for v in sys.argv[2:]])
    elif sys.argv[1]=='--drop':diagnostic(Path(sys.argv[2]))
    else:checkpoint(Path(sys.argv[1]))
