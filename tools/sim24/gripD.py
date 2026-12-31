"""Use retained rejects to design a revised passive shock before a fresh scan.
Use --damper. Full 17-binary-input search repeated separately."""
from cornerD import *
def replay(row):
    fields=list(Trial.__annotations__)
    return Trial(**{k:float(z)for k,z in zip(fields,row[5:5+len(fields)])}),float(row[3]),float(row[4])
def samplefailures(fn):
    fail=read('BR/damper/corner-fail')
    rows=[replay(r)for r in fail]
    p=simulate(fn,rows)
    print('rejects',len(rows),'peak',p[:,8].max(),'worst',rows[np.argmax(p[:,8])])
    print('frequency',[(nm,dict(Counter(getattr(c,nm)for c,T,F in rows)))for nm in Trial.__annotations__])
    targets=[]
    for stiffness,fluid,play in product([6000.,7000.,8000.,9000.,10000.,11000.],[8.,12.,18.,24.,32.],[None,.14,.06]):
        sim=[(replace(c,absorp=stiffness,fluid=fluid,take=c.take if play is None else min(play,c.take)),t,f)for c,t,f in rows]
        targets+=sim
    q=simulate(fn,targets)
    scores=[]
    for n in range(0,len(q),len(rows)):
        z=q[n:n+len(rows)]
        c=targets[n][0]
        bad=sum(criteria(v,t[0])!='瞬态条件内' for v,t in zip(z,targets[n:n+len(rows)]))
        scores.append([c.absorp,c.fluid,max(t[0].take for t in targets[n:n+len(rows)]),len(z),bad,*fp([max(z[:,j])for j in (1,3,5,6,7,8,9,17,22,25)])])
    write('damper/shock','弹性N每m,缓冲Ns每m,空程mm,样本,拒绝,退爪末位mm,入槽速度mm每秒,下落mm,锚端压缩mm,绳力N,单指N,座力N,能差mJ,离座mm,齿面力N',scores)
    for s in scores:
        if s[1]in(8.,18.,32.)and s[2] in (0.,.22):print(s[:5],s[8:11],s[13],flush=True)
    # Analyze the time of peak in worst at a smaller integration step.
    c,T,F=rows[int(np.argmax(p[:,8]))]
    _,q,trace=solve([c],dt=.00000625,duration=.12,trace={0:'原不利角点'},initial_bias=[(T,F)])
    print('peak 6.25us',q[0,8],max(trace,key=lambda r:r[10]))
if __name__=='__main__':samplefailures(build())
