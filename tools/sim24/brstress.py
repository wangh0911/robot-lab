"""Stress the damper window with independently permuted input strata.
Run with --damper after brdyn.py --damper. Includes lifting as well as lowering."""
from brdyn import *
from collections import Counter
def pressure():
    assert damped
    series=[]
    rand=np.random.default_rng(242465)
    n=6144
    def block(low,high):return low+(high-low)*((rand.permutation(n)+rand.random(n))/n)
    for j,(ex,g,p,h,e,a,b,u,z,d,k,f,ms,v,ph,sl,cap) in enumerate(zip(
        block(0,218),block(0,150),block(1,2.5),block(.02,.08),block(.008,.03),block(.017,.036),
        block(2450,3300),block(53,67),block(.025,.06),block(75,115),block(8000,11000),
        block(8,18),block(6,9.7),block(-16.756,16.756),block(.005,1.),block(0,.22),block(6.6,7.4))):
        if j%3:g=150
        if j%5==0:v=-16.756
        if j%5==1:v=16.756
        if j%7==0:sl=.22
        if j%7==1:ms=9.7
        if j%13==0:ex=218
        series.append(Trial(ex,g,p,h,e,a,b,u,z,d,k,f,ms,v,.45,ph,sl,cap))
    return series
def search(cases):
    cols,p,_=solve(cases,dt=.000025,duration=.120)
    rows=record(cols,p,cases,'explore')
    print('search',len(cases),Counter(q[1]for q in rows),flush=True)
    a=[]
    for key in [1,3,4,5,6,7,8,9,11,17,20,22,23,25]:
        i=np.argmax(p[:,key])if key!=4 else np.argmin(p[:,key])
        a.append([int(i+1),cols[key],r(p[i,key]),rows[i][1]])
    write('damper/extremes','样本,项目,极端,状态',a)
    print(a,flush=True)
if __name__=='__main__':search(pressure())
