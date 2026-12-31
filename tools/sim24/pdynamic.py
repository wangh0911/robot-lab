"""Check matched R6, J and P2 mass tables independently. Offline.
P2 uses a hypothetical ±3% additional clutch drift plus a further ±1 mNm,
and does not establish a temperature rating for any component.
"""
import brdyn
import cornerD
import huntD
from restoreD import *
import sys
def assess(handle,tag):
    data=read('BR/damper/'+tag+'-inventory')
    w=np.array([[float(q[2])*.001,float(q[5])*.001,(382-float(q[4]))*.001,brdyn.fraction(q[7])]for q in data if q[6]=='1'])
    brdyn.w=w
    brdyn.system.cache_clear()
    cornerD.constant.cache_clear()
    print('side kg',tag,sum(w[:,0]),flush=True)
    assert .785<sum(w[:,0])<.819
    lo,hi=(41.777/8.2,56.517/7.8)if tag in ('bridge','tube')else (6.6,7.4)
    def groups():
        for label,cases in duty():
            rows=[(replace(c,cap=lo if c.cap<7 else hi),t,f)for c,t,f in cases]
            yield label,rows
    summarize(handle,tag+'-force',tag,groups())
    old=huntD.bounds
    def limits(code):
        a=old(code)
        a[16]=(lo,hi)
        return a
    try:
        huntD.bounds=limits
        huntD.search(handle,'r6',tag+'-hunt')
    finally:huntD.bounds=old
if __name__=='__main__':
    assert damped
    handle=build()
    for tag in sys.argv[1:]:
        if tag in ('bridge','r6','journal','tube'):assess(handle,tag)
