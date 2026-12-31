"""Moulded transverse tread cuts indexed to every other 5 mm pitch.
Retains one bonded backing. A purchased cartridge includes core AND tread.
"""
from solid import circuit,section,cut
from itertools import accumulate
from math import dist
import bisect
def grooves(d,depth):
 w=d['profile'];dep=d['depth'];p=d['size'][2]
 paths=[circuit(w,k)for k in (0,depth,6.113)]
 for a in paths:a.append(a[0])
 L=[0]+list(accumulate(dist(a,b) for a,b in zip(paths[2],paths[2][1:])))
 pitch=L[-1]/105
 def point(off,j):
  i=min(len(L)-2,bisect.bisect_right(L,off)-1)
  q=(off-L[i])/(L[i+1]-L[i])
  return tuple((1-q)*a+q*b for a,b in zip(paths[j][i],paths[j][i+1]))
 profile=[]
 # Variable depth, 4.8 opening and 3.3 base at pitch line. Positions follow polygon turns.
 for i in range(105):
  mid=pitch*(i+.5)
  for lo,hi,j in [(mid-.5*pitch,mid-2.4,0),(mid-1.65,mid+1.65,1),(mid+2.4,mid+.5*pitch,0)]:
   for t in [lo]+[v for v in L if lo+.001<v<hi-.001]+[hi]:
    a=point(t,j)
    if not profile or dist(profile[-1],a)>.001:profile.append(a)
 if dist(profile[0],profile[-1])<.001:profile.pop()
 d['grooves']=[105,4.8,3.3,depth]
 return cut(section(profile,p),section(circuit(w,dep),p+2))
