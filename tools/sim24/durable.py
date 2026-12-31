"""Independent checks of additional mechanical models, logs and sensing runs."""
from pathlib import Path
import hashlib
from decimal import Decimal
def durable_d(d,partial=False):
    from verify import table,folder,base,module
    b=folder/'BR'/'damper'
    def read(k):return table('BR/damper/'+k)
    def tot(k,i):return sum(Decimal(x[i]) for x in read(k))
    def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
    def close(a,b):assert abs(float(a)-float(b))<1e-6,(a,b)
    assert d['release'] or partial
    for name,num in [('XL650-24D-R6',544),('journal/XL650-24D-J',548),('bridge/XL650-24D-P2',564),('tube/XL650-24D-P3',564)]:
        data=(b/(name+'.step')).read_bytes()
        assert data.count(b'MANIFOLD_SOLID_BREP')==data.count(b'CLOSED_SHELL')==num,name
        assert data.rstrip().endswith(b'END-ISO-10303-21;')
    for key,pose,n,kg,limit,tests,over in [('r6','contact',530,12.292414386,12344,2214,5864),('tube','pose',550,12.282889813,12335,9811,4947)]:
        entries=read(key+'-inventory')
        assert len(set(x[0]for x in entries))==len(entries)==n
        close(tot(key+'-inventory',2)/1000,kg)
        close(tot(key+'-weigh',1)/1000,kg)
        assert tot(key+'-weigh',2)==limit and limit+150<=12500
        rows=read(key+'-mass')
        assert int(rows[0][8])==over
        close(rows[2][2],kg+.15)
        traces=read(key+'-'+pose)
        assert len(traces)==437 and all(x[-1]=='0'for x in traces)
        assert sum(int(x[6])for x in traces)==tests
    close(module('balanceP3')['total'][0],12.282889813)
    assert len(read('tube-wires'))==20 and min(float(u[4])for u in read('tube-wires'))>=1.099
    a=read('tube-compare')
    assert [int(r[7])for r in a]==[414,414,414,411,420]
    assert all(r[4:7]==['1048576','61824','0'] and r[8:10]==['231','0'] and float(r[13])<5 for r in a)
    close(a[3][13],4.597200874)
    assert [int(r[2])for r in read('tube-block-max')]==[372,96,0,16,160]
    assert [int(r[3])for r in read('tube-pad-max')]==[423,0,475,5]
    assert len(read('tube-3d'))==144 and 85<max(float(t[10])for t in read('tube-3d-max'))<86
    assert len(read('tube-guard'))==24 and tot('tube-guard',2)==22
    assert len(read('tube-budget'))==64
    for i,v in enumerate(['5652.24','8995.24','18170.84']):
        assert tot('tube-budget',i+5)==Decimal(v)==Decimal(read('tube-cost')[0][i+1])
    assert Decimal(read('tube-cost')[3][2])==Decimal('9524.92')
    assert len(read('p30-proof'))==21
    for file,count,code,status in read('p30-proof'):
        assert sha(b/'p30-logs'/file)==code and len(read('p30-logs/'+file[:-4]))==int(count)
        if file.startswith('beam'):assert status=='两次相同'
    assert [x[2] for x in read('p30-cases')[:2]]==['8','12']
    jobs44=read('probe-orders')
    assert len(jobs44)==44 and len(read('probe-files'))==28 and sum(int(x[5])for x in jobs44)==20
    assert all(x[6]=='0'and float(x[7])<=20 and float(x[8])>0 and x[9]=='4'for x in jobs44)
    for file,n,digest in read('probe-files'):
        assert sha(b/'probe-logs'/file)==digest and len(read('probe-logs/'+file[:-4]))==int(n)
    assert len(read('probe-range'))==27 and len(read('probe-wear'))==25
    assert sum(x[-1]=='需锁停'for x in read('probe-thermal24'))==6
    assert len(read('p30-drop'))>0 and float(read('p30-drop')[-1][23])>20
    rows=read('p31-snapshot')
    assert 0<len(rows)<=99 and len({tuple(r[:2])for r in rows})==len(rows)
    for x in rows:
        if x[10]=='通过':
            assert 0<=float(x[8])<=20 and float(x[9])>0 and x[7]=='0'
    if not partial:
        summary=read('p3-summary')[-1]
        assert summary[:4]==['合计','96','36','60']
        jobs=read('p3-orders')
        close(summary[10],sum(float(q[5]) for q in jobs))
        close(summary[13],max(float(q[9]) for q in jobs))
        close(summary[14],min(float(q[15]) for q in read('p3-path')))
        assert sum(int(q[7]) for q in jobs)==int(summary[11])==36
        assert sum(float(q[4])>260 for q in jobs)==int(summary[8])==14
        assert sum(r[-1]=='需锁停' for r in read('p3-thermal24'))==6
        assert sum(r[-1]=='锁停' for r in read('p3-coil'))==103
        assert read('tube-maint')[1][1:5]==['2077','4146','5185','48']
        assert sum(x[10]=='通过' for x in rows)==96
        assert float(read('p30-drop')[-1][23])>20
        for file,n,digest in read('probe-files'):
            payload=(b/'probe-logs'/file).read_text('utf-8-sig')
            assert (b/'p3-logs'/file).read_text('utf-8-sig').startswith(payload),file
        for k,n in [('r6',21),('p3',28)]:
            assert len(read(k+'-files'))==n
            for file,count,code,status in read(k+'-files'):
                assert status=='逐字节相同'and sha(b/(k+'-logs')/file)==code and len(read(k+'-logs/'+file[:-4]))==int(count)
            for path,digest in read(k+'-sources'):assert sha(base/path)==digest,path
            jobs=read(k+'-orders')
            assert len(jobs)==len(read(k+'-path'))==96
            assert all(r[8]=='0' and float(r[9])<=20 and r[14]=='4'for r in jobs)
            assert len(read(k+'-energy'))==15 and len(read(k+'-time'))==96 and len(read(k+'-range'))==27
            assert read(k+'-usage')[-1][0]=='200000'
    print('Checked P3 structures, tolerance, grip, weigh-in, budget and archived counterexamples.')
    if not partial or (folder/'loom/t8/blind.csv').exists():audit_t8(d)
def audit_t8(d):
    from verify import table,folder
    name='loom/t8/'
    def rows(k):
        vals=table(name+k)
        assert vals==d[name+k][1:],k
        return vals
    trial={q[0]:q for q in rows('test')}
    assert len(trial)==len(rows('sha'))==262
    assert len(rows('ready'))==314 and len(rows('active'))==210
    for file,digest,n in rows('sha'):
        assert hashlib.sha256((folder/name/(file+'.cir')).read_bytes()).hexdigest()==digest
        assert trial[file][9]==n and 0<=float(trial[file][12])<.15
    for q in trial.values():
        assert (float(q[10])>=14.8)==(q[11]!='')==(q[-1]=='已越界')
        assert int(q[13])==(1 if q[1]=='P' else 36) and 0<=int(q[14])<=int(q[13])
    w=rows('witness')
    assert len(w)==150 and len(rows('blind'))==480
    for row in w:
        a,b,c,e=map(float,row[5:9])
        assert row[9]==trial[row[0]][14]
        assert (abs(a)>150 or abs(b)>6)==(row[10]!='无')
        assert (abs(c)>150 or abs(e)>6)==(row[11]!='无')
    for r in rows('gain'):
        sub=[q for q in w if q[1]==r[0]and q[4]==r[1]]
        assert len(sub)==int(r[2])==6 and sum(int(q[12])for q in sub)==int(r[5])
        assert sum(q[12]=='16' for q in sub)==int(r[4])
    assert len(rows('steps'))==16
    trial9=d['loom/t9/results'][1:]
    assert trial9==table('loom/t9/results') and len(trial9)==16
    for r in trial9:
        assert trial[r[1]][10]==r[9]
        assert hashlib.sha256((folder/'loom/t9'/(r[0]+'.cir')).read_bytes()).hexdigest()==r[-1]
        assert float(r[20])<.001 and (float(r[10])>=14.8)==(r[2]in 'LOW')
        if r[2]=='Q':
            prior=next(y for y in trial9 if y[1]==r[1] and y[2]=='H')
            assert abs(float(prior[10])-float(r[10]))<.0002
    print('Checked T8 input hashes, voltage events and T8B channel diagnostics.')
