"""24D-P3 full delivery, corridor and power evidence. Offline and deterministic.
--record runs four regular and three skewed scenes. Default repeats all scenes
in scratch and checks every byte. Neither mode reads real cameras or any device."""
from droutes import BASE,DST,SCENES,sha
from balance import save
from pathlib import Path
import tempfile,csv,os,sys,subprocess,shutil
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
home=Path(__file__).resolve().parent
store=DST.parent/'p3-logs'
prefix='BR/damper/'
def lines(p):
    with p.open(encoding='utf-8-sig')as file:
        head,*values=csv.reader(file)
    assert all(len(row)==len(head)for row in values)
    return head,values
def case_name(t):
    mode,count,key,angle=t
    return key+str(count)+'_'+str(mode)
def details():
    orders=[];pose=[];yaw=[]
    for spec in SCENES:
        mode,count,key,angle=spec
        s=case_name(spec)
        h,a=lines(store/(s+'-orders.csv'));hd,b=lines(store/(s+'-check.csv'));_,tele=lines(store/(s+'-duty.csv'))
        _,prior=lines(DST/('rund'+s+'.csv'))
        assert [x[1]for x in a]==[x[1]for x in prior],s
        assert len(a)==len(b)==count,(s,len(a),len(b),count)
        for i,(r,p) in enumerate(zip(a,b),1):
            assert r[0]==p[0]==str(i)and r[1]==p[1]
            assert int(r[7])==0 and float(r[9])>0 and float(p[14])>0 and float(p[12])>0
            assert abs(float(p[19])-float(r[4]))<1e-5
            assert int(p[25])==int(p[26])==0
            assert abs(float(r[3])-.02*int(p[2]))<.0001
            bins=[u for u in tele if u[1]==r[0]]
            assert abs(sum(float(x[2])for x in bins)-float(r[3]))<.0001
            assert abs(sum(float(x[6])for x in bins)-float(r[15]))<.0005
            assert r[10].startswith('配送完成')==(angle!=21)
            if angle:
                yaw.append([s,angle,*r,float(p[14])])
                continue
            assert float(r[8])<=20 and float(r[11])==6 and 16.74<float(r[12])<=16.756
            assert int(r[13])==sum(int(x[25])for x in bins)==4
            assert abs(float(r[16])-float(r[17]))<1e-5
            assert float(r[14])<40 and float(r[3])<=260+float(r[19])+.02<307.02
            assert 0<=float(r[19])<=float(r[16])*(1/6-1/16.75517)+1e-5
            assert float(p[5])==0
            orders.append([s,*r]);pose.append([s,*p])
    assert len(orders)==96 and len(yaw)==3 and len(pose)==96
    save(prefix+'p3-orders.csv',[['场景',*h],*orders])
    save(prefix+'p3-yaw.csv',[['场景','偏角',*h,'插值下界mm'],*yaw])
    save(prefix+'p3-path.csv',[['场景',*hd],*pose])
    print('96+3',min(float(r[15])for r in pose),max(float(r[9])for r in orders),sum(float(r[5])for r in orders),flush=True)
def run():
    scratch=BASE/'tmp/sim24'
    scratch.mkdir(parents=True,exist_ok=True)
    work=Path(tempfile.mkdtemp(dir=scratch,prefix='p3routes-'))
    print(work,flush=True)
    source=[home/'p3check.mjs',home/'monitorD.mjs',home/'boxwatch.mjs',*[BASE/'web'/path for path in (
            'pickupP3.mjs','saferPlus24.mjs','sim24/balanceP3.mjs','safer24.mjs','proofD24.mjs','courier24.mjs','interlock24.mjs','sim24/balanceD.mjs','profileD24.mjs',
            'profile24.mjs','delivery.mjs','courier14.mjs','physics.mjs','sim.mjs','design15.mjs','example13.mjs')]]
    source.extend([home/'window31.mjs',BASE/'web/motion12.mjs'])
    hashes=[sha(q)for q in source]
    (work/'sources.txt').write_text('\n'.join(hashes),encoding='ascii')
    record='--record'in sys.argv
    store.mkdir(exist_ok=True)
    def run_one(spec):
        mode,count,key,angle=spec
        name=case_name(spec)
        with (work/(name+'.log')).open('wb')as f:
            env={**os.environ,'SIM24_NEGATIVE':'','SIM24_DAMPER':'1','SIM24_MONITOR':str(work/(name+'-check.csv')),'SIM24_R6':str(work/name)}
            subprocess.run(['node','--import',source[-2].as_uri(),'--import',source[1].as_uri(),str(source[0]),str(mode),str(count),str(angle)],
              cwd=work,check=True,env=env,stdout=f,stderr=subprocess.STDOUT,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        result=[]
        for tail in ['orders','check','duty','grasp']:
            file=name+'-'+tail+'.csv'
            p=work/file
            size=len(lines(p)[1])
            assert (size>=count or (angle==21 and tail=='grasp')) if tail in ('duty','grasp') else size==count
            result.append([file,size,sha(p),'生成'if record else'逐字节相同'])
        print('done',name,flush=True)
        return result
    with ThreadPoolExecutor(max_workers=int(os.getenv('SIM24_WORKERS','4')))as pool:
        order=sorted(SCENES,key=lambda v:-v[1])
        results={case_name(s):pool.submit(run_one,s)for s in order}
        evidence=[v for s in SCENES for v in results[case_name(s)].result()]
    assert hashes==[sha(q)for q in source]
    if '--scratch' in sys.argv:return
    if record:
        for file,*_ in evidence:shutil.copyfile(work/file,store/file)
    else:
        for file,size,digest,status in evidence:
            assert sha(store/file)==digest,('replay mismatch',file,work)
    details()
    save(prefix+'p3-sources.csv',[['依赖','SHA256'],*[[f.relative_to(BASE).as_posix(),digest]for f,digest in zip(source,hashes)]])
    save(prefix+'p3-files.csv',[['文件名','行数','SHA256','状态'],*evidence])
if __name__=='__main__':run()
