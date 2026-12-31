"""XR24 T7. Three identical strings, three equal capacitors per string.

No common-mode PCB failures, floating-node coupling, thermal damage or operator
safety claims. Equivalent classes are valid only in this lumped element model.
"""
import csv, hashlib, json, sys
from collections import Counter,defaultdict
from itertools import combinations,product
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path
import numpy as np
from balance import out,save
import regen,stability
from damping import classify

# A fault in one of four disjoint filters at one particular capacitor.
# Only permutations within one series string and between identical strings
# of the SAME filter are equivalent (no intermediate-node load or coupling).
def signature(faults):
    groups=[[[]for i in range(3)]for g in range(4)]
    for no,s in faults:
        groups[(no-9)//9][((no-9)//3)%3].append(s)
    return '|'.join(''.join([str(g),':',','.join(sorted(''.join(sorted(v))for v in lanes if v))])
                    for g,lanes in enumerate(groups) if any(lanes))

@lru_cache(None)
def classes():
    buckets=defaultdict(list)
    for depth in [1,2]:
        for ids in combinations(range(9,45),depth):
            for states in product('OS',repeat=depth):
                fault=tuple(zip(ids,states))
                buckets[signature(fault)].append(fault)
    assert len(buckets)==56 and sum(map(len,buckets.values()))==2592
    return buckets

def cases():
    # Known regression controls before stress at any two parts.
    for g in range(4):
        for num in [2,3]:
            for s in 'OS':
                fault=tuple((9+9*g+j*(1 if s=='S'else 3),s)for j in range(num))
                key=f'match{g}{s}'if num==2 else f'triple{g}{s}'
                q=((key,11,4,1,'OK',12.6,1),82,1,1,0,0,0,'both')
                yield q,fault,0,'双故障复演'if num==2 else '三级失效反例',1
    for j,(sig,items)in enumerate(classes().items()):
        fault=items[0]
        for amp in (4,11):
            q=((f'group{j}_{amp}',amp,5,1,'OK',12.6,1),82,1,1,0,0,0,'both')
            yield q,fault,0,'单故障'if len(fault)==1 else '双故障',len(items)
    for q,bad,fs,z in stability.plans():
        if bad or z<0:
            continue
        key=q[0][0]
        cat=('寄生耦合'if key.startswith('par')else '独立偏差'if key.startswith('edge')else
             '元件漂移'if key.startswith('drift')else '功率管对照'if key.startswith('fet')else '基线重放')
        yield q,(),z,cat,1
    # Repeat all representatives at an independent corner. Simultaneous tolerance
    # endpoints and 8 pF input-to-feedback coupling. No inferred failure rates.
    for j,(sig,items) in enumerate(classes().items()):
        q=((f'worst{j}',11,5,-1,'OK',9.6,1),82,-1,1,-1,-1,0,'both')
        yield q,items[0],8,'叠加偏差故障',len(items)

def build(t):
    q,faults,z,cat,weight=t
    c,p,cfg=stability.build((q,'',(),z))
    vals=[cfg['matrix'][g*4][0]for g in range(4)]
    name='T7_'+c[0][3:]
    f=dict(faults)
    cfg['matrix']=[(vals[i//9],f.get(i+9,'N')) for i in range(36)]
    cfg['square']=3
    return (name,*c[1:]),p,cfg

def fields(f):
    return ' '.join('C'+str(n)for n,s in f),' '.join('短路'if s=='S' else '开路' for n,s in f)

def execute(t):
    q,faults,z,cat,weight=t
    c,p,cfg=build(t)
    name=c[0]
    cache=regen.tmp/'triple'
    cache.mkdir(exist_ok=True,parents=True)
    net=regen.circuit(c,p,cfg)
    path=out/'triple'/(name+'.cir')
    key=hashlib.sha256(net.encode()+(Path(regen.__file__).read_bytes())).hexdigest()
    record=cache/(key+'.json')
    trace=name in ('T7_match0S','T7_match3S','T7_triple0S','T7_drift48','T7_overload','T7_both_82_4')
    if ('--resume' in sys.argv and record.exists()and path.exists()and path.read_text('ascii')==net
        and(not trace or path.with_suffix('.csv').exists())):
        row=json.loads(record.read_text('utf8'))
    else:
        row=regen.run(c,p,study='triple',metrics=True,device=cfg,trace=trace)
        record.write_text(json.dumps(row,ensure_ascii=False),'utf8')
    answer=classify(q,row,cfg)
    decision='发现故障须停用' if faults else '仅本工况内'if answer[58]=='仅本工况内' else '停止复核'
    return [*answer,cat,*fields(faults),z,weight,decision,signature(faults)]

def summarize(data):
    with (out/'stable/test.csv').open(encoding='utf-8-sig')as f:
        head=next(csv.reader(f))
        six={r[0]:r for r in csv.reader(f)}
    head[63]='等效组合数'
    head.append('等效类')
    assert all(len(r)==len(head) for r in data)and max(float(r[20])for r in data)<.1
    save('triple/test.csv',[head,*data])
    summary=[['试验组','实际仿真数','代表组合数','全局峰V','达锁停线','输入超窗','窄脉冲工况','波形无告警','无故障且无告警']]
    for cat in dict.fromkeys(r[59]for r in data):
        g=[r for r in data if r[59]==cat]
        res=[cat,len(g),sum(int(r[63]) for r in g),max(float(r[11]) for r in g),
             sum(float(r[11])>=14.8 for r in g),sum('输入超' in r[58]for r in g),sum(int(r[46])>0 for r in g),
             sum(r[58]=='仅本工况内' for r in g),sum(r[64]=='仅本工况内' for r in g)]
        print(res,Counter(r[58]for r in g),flush=True)
        summary.append(res)
    save('triple/summary.csv',summary)
    pairs=[['位置','故障','T6 位号','T7 位号','T6 峰V','T7 峰V','峰值下降V','T6 波形','T7 波形','处置']]
    for j,label in enumerate(('A 对地','A 反馈','B 对地','B 反馈')):
        for kind in 'SO':
            a=six[f'T6_pair{9+4*j}{kind}']
            b=next(r for r in data if r[0]==f'T7_match{j}{kind}')
            assert list(map(float,a[1:4]))==list(map(float,b[1:4]))==[11,4,1]
            pairs.append([label,'同串双短路'if kind=='S'else'两串各一处开路',a[60],b[60],a[11],b[11],
                          round(float(a[11])-float(b[11]),6),a[58],b[58],b[64]])
    save('triple/pairs.csv',pairs)

def main():
    (out/'triple').mkdir(exist_ok=True)
    jobs=list(cases())
    assert len({build(j)[0][0] for j in jobs})==len(jobs)==380
    equiv=[['等效类','代表编号','代表位置','代表故障','具体位置','具体故障','类内组合数']]
    for j,(signature_,items) in enumerate(classes().items()):
        for f in items:
            equiv.append([signature_,f'group{j}',*fields(items[0]),*fields(f),len(items)])
    save('triple/equivalence.csv',equiv)
    print(len(jobs),'T7 cases',flush=True)
    with ThreadPoolExecutor(max_workers=3)as pool:
        result=list(pool.map(execute,jobs))
    summarize(result)

if __name__=='__main__':
    main()
